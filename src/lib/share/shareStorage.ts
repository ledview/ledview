import type { MediaAsset, LedScreenConfig } from "@/types/editor";
import type { BuildSheet } from "@/lib/hardware/build";
import { stripCostFields } from "@/lib/hardware/distribution";
import { formatArea, formatDimensionsPair, loadUserSettings } from "@/config/units";
import { loadDealerProfile } from "@/lib/export/dealerProfile";
import { renderSceneFrame } from "@/lib/export/exportEngine";
import { getGeometryShapeType } from "@/lib/perspective";

export interface ShareApprovalRecord {
  decision: "approved" | "changes";
  name: string;
  comment: string;
  submittedAt: string;
}

export interface SharePayload {
  id: string;
  createdAt: string;
  expiresAt?: string;
  revoked: boolean;
  title: string;
  scaleBadge?: string;
  dealerBranding?: {
    companyName: string;
    contactLine: string;
    primaryColorHex: string;
    logoDataUrl?: string;
    quoteNumber?: string;
    validityDate?: string;
  };
  beforeDataUrl: string;
  afterDayDataUrl: string;
  afterNightDataUrl: string;
  approval?: ShareApprovalRecord;
  specs: {
    productName: string;
    buildableSize: string;
    cabinets: string;
    areaM2: string;
    resolution: string;
    power: string;
    weight: string;
    dataPorts: string;
    viewingDistance: string;
    isTypical: boolean;
  };
}

const SHARE_STORAGE_KEY = "ledview_shares_v1";

function renderVariantToDataUrl(
  background: MediaAsset,
  screens: LedScreenConfig[],
  mode: "before" | "day" | "night"
): string {
  const maxDim = 1400;
  const scale = Math.min(1, maxDim / Math.max(background.width, background.height));
  const w = Math.max(1, Math.round(background.width * scale));
  const h = Math.max(1, Math.round(background.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  if (mode === "before") {
    ctx.drawImage(background.element, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", 0.86);
  }

  ctx.save();
  ctx.scale(scale, scale);

  if (mode === "night") {
    // Draw dimmed architectural photo for night view, then punchy LED screens
    ctx.save();
    ctx.filter = "brightness(48%) contrast(108%)";
    ctx.drawImage(background.element, 0, 0, background.width, background.height);
    ctx.restore();

    const nightScreens = screens.map((s) => ({
      ...s,
      lightingEnv: "indoor_dark" as const,
      brightness: 105,
    }));
    // Render only screens over our dimmed background
    renderScreensOnly(ctx, background, nightScreens);
  } else {
    const dayScreens = screens.map((s) => ({
      ...s,
      lightingEnv: s.lightingEnv ?? ("indoor_windows" as const),
    }));
    renderSceneFrame(ctx, background, dayScreens, background.width, background.height);
  }

  ctx.restore();
  return canvas.toDataURL("image/jpeg", 0.86);
}

function renderScreensOnly(
  ctx: CanvasRenderingContext2D,
  background: MediaAsset,
  screens: LedScreenConfig[]
) {
  // Reuse renderSceneFrame on a temp canvas with transparent/no-bg? No, renderSceneFrame draws bg first.
  // So draw dimmed bg via temporary canvas or draw full frame then composite dimmed bg?
  // Easiest: renderSceneFrame with a 1x1? No, renderSceneFrame expects background.
  // Let's create a dimmed offscreen background canvas element!
  const bgCanvas = document.createElement("canvas");
  bgCanvas.width = background.width;
  bgCanvas.height = background.height;
  const bctx = bgCanvas.getContext("2d");
  if (!bctx) return;
  bctx.filter = "brightness(48%) contrast(108%)";
  bctx.drawImage(background.element, 0, 0, background.width, background.height);

  const dimmedAsset: MediaAsset = {
    ...background,
    element: bgCanvas as unknown as HTMLImageElement,
  };
  renderSceneFrame(ctx, dimmedAsset, screens, background.width, background.height);
}

export function loadAllShares(): Record<string, SharePayload> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(SHARE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SharePayload>) : {};
  } catch {
    return {};
  }
}

function generateSecureShareId(): string {
  if (typeof globalThis !== "undefined" && globalThis.crypto?.getRandomValues) {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return `lv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function createShareLink(
  background: MediaAsset | null,
  screens: LedScreenConfig[],
  buildSheet: BuildSheet,
  title: string,
  scaleBadge?: string
): SharePayload {
  const id = generateSecureShareId();
  const settings = loadUserSettings();
  const dealer = loadDealerProfile();
  const createdMs = Date.now();
  const expiresAt = new Date(createdMs + 30 * 24 * 60 * 60 * 1000).toISOString();
  const shape = screens[0]?.geometry ? getGeometryShapeType(screens[0].geometry) : "flat";
  const planToken = `plan:${buildSheet.product.id}:${Math.round(buildSheet.size.buildableWidthMm)}:${Math.round(
    buildSheet.size.buildableHeightMm
  )}:${shape}`;
  const beforeDataUrl = background ? renderVariantToDataUrl(background, screens, "before") : planToken;
  const afterDayDataUrl = background ? renderVariantToDataUrl(background, screens, "day") : planToken;
  const afterNightDataUrl = background ? renderVariantToDataUrl(background, screens, "night") : planToken;

  const rawPayload: SharePayload = {
    id,
    createdAt: new Date(createdMs).toISOString(),
    expiresAt,
    revoked: false,
    title,
    scaleBadge,
    dealerBranding: {
      companyName: dealer.companyName,
      contactLine: dealer.contactLine,
      primaryColorHex: dealer.primaryColorHex,
      logoDataUrl: dealer.logoDataUrl,
      quoteNumber: dealer.quoteNumber,
      validityDate: dealer.validityDate,
    },
    beforeDataUrl,
    afterDayDataUrl,
    afterNightDataUrl,
    specs: {
      productName: `${buildSheet.product.name} (P${buildSheet.product.pitchMm.toFixed(2)}, ${buildSheet.product.nits.toLocaleString()} nits)`,
      buildableSize: formatDimensionsPair(
        buildSheet.size.buildableWidthMm,
        buildSheet.size.buildableHeightMm,
        settings.lengthUnit,
        settings.numberFormat
      ),
      cabinets: `${buildSheet.size.cols} × ${buildSheet.size.rows} (${buildSheet.size.cabinetCount} cabinets + ${buildSheet.bom.spareCabinets} spare)`,
      areaM2: formatArea(buildSheet.size.areaM2, settings.areaUnit, settings.numberFormat),
      resolution: `${buildSheet.pixels.resolutionW.toLocaleString()} × ${buildSheet.pixels.resolutionH.toLocaleString()} px (${buildSheet.pixels.megapixels} MP)`,
      power: `Max ${buildSheet.power.maxKw.toFixed(2)} kW / Typical ${buildSheet.power.typicalKw.toFixed(2)} kW (${buildSheet.powerMap.physicalCircuitsCount} circuits)`,
      weight: `${buildSheet.weight.totalKg.toFixed(1)} kg (incl. +${buildSheet.weight.structureAllowancePct}% structure)`,
      dataPorts: `${buildSheet.dataMap.physicalPortCount} ports · ${buildSheet.data.controllersCount} × ${buildSheet.data.controller.name}`,
      viewingDistance: `${buildSheet.viewingDistance.minMeters} m min · ${buildSheet.viewingDistance.comfortableMinMeters}–${buildSheet.viewingDistance.comfortableMaxMeters} m comfortable`,
      isTypical: Boolean(buildSheet.product.isTypical),
    },
  };

  const payload = stripCostFields(rawPayload);

  const all = loadAllShares();
  all[id] = payload;
  // Keep up to 10 most recent shares in localStorage to stay within quota
  const keys = Object.keys(all);
  if (keys.length > 10) {
    keys.slice(0, keys.length - 10).forEach((k) => delete all[k]);
  }
  window.localStorage.setItem(SHARE_STORAGE_KEY, JSON.stringify(all));
  return payload;
}

export function getShareById(id: string): SharePayload | null {
  const all = loadAllShares();
  return all[id] ?? null;
}

export function revokeShareLink(id: string): void {
  if (typeof window === "undefined") return;
  const all = loadAllShares();
  if (all[id]) {
    all[id].revoked = true;
    window.localStorage.setItem(SHARE_STORAGE_KEY, JSON.stringify(all));
  }
}

export function recordLocalShareDecision(
  id: string,
  approval: ShareApprovalRecord
): void {
  if (typeof window === "undefined") return;
  const all = loadAllShares();
  if (all[id]) {
    all[id].approval = approval;
    window.localStorage.setItem(SHARE_STORAGE_KEY, JSON.stringify(all));
  }
}

export async function syncShareToServer(
  payload: SharePayload,
  dealerEmail?: string
): Promise<{ id: string; url: string } | null> {
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch("/api/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: payload.id,
        dealerEmail,
        payload: stripCostFields(payload),
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; id?: string; url?: string };
    if (data.ok && data.id) {
      return {
        id: data.id,
        url: data.url || `${window.location.origin}/share/${data.id}`,
      };
    }
  } catch {
    // Offline fallback stays local
  }
  return null;
}

export async function fetchShareById(id: string): Promise<{
  status: "found" | "not_found" | "revoked" | "expired";
  share: SharePayload | null;
}> {
  try {
    const res = await fetch(`/api/share/${encodeURIComponent(id)}`, {
      cache: "no-store",
    });
    if (res.status === 410) {
      const body = (await res.json()) as { reason?: string };
      return {
        status: body.reason === "revoked" ? "revoked" : "expired",
        share: null,
      };
    }
    if (res.ok) {
      const body = (await res.json()) as { ok?: boolean; share?: SharePayload };
      if (body.ok && body.share) {
        return { status: "found", share: body.share };
      }
    }
  } catch {
    // Fall back to local storage share
  }
  const local = getShareById(id);
  if (!local) return { status: "not_found", share: null };
  if (local.revoked) return { status: "revoked", share: local };
  if (local.expiresAt && new Date(local.expiresAt).getTime() < Date.now()) {
    return { status: "expired", share: local };
  }
  return { status: "found", share: local };
}
