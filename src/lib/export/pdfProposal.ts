import { jsPDF } from "jspdf";
import type { MediaAsset, LedScreenConfig } from "@/types/editor";
import type { BuildSheet } from "@/lib/hardware/build";
import { computeArcSpec } from "@/lib/geometry/arcMath";
import { computeReliabilitySummary } from "@/lib/geometry/guards";
import {
  formatCurrencyAmount,
  formatLength,
  loadUserSettings,
  mmToFtIn,
  mmToMeters,
  type CurrencyCode,
  type UserSettings,
} from "@/config/units";
import type { PlanTierId } from "@/config/plans";
import { canUseCustomLogo, shouldWatermarkExport } from "@/lib/billing/gating";
import {
  loadDealerProfile,
  saveDealerProfile,
  hexToRgb,
  type DealerProfile,
} from "./dealerProfile";
import {
  drawElevationBoxOnPdf,
  drawElevationVectorOnPdf,
  type ElevationCurveParams,
} from "./cadElevation";
import { drawDataMapPageOnPdf, drawPowerMapPageOnPdf } from "./powerDataMap";
import { renderSceneFrame, generateExportFileName, downloadBlob } from "./exportEngine";

export type DealerBranding = DealerProfile;
export const loadDealerBranding = loadDealerProfile;
export const saveDealerBranding = saveDealerProfile;

export type PdfTemplateMode = "summary" | "detailed" | "technical";

export interface ProposalOptionEntry {
  tierLabel: "Good" | "Better" | "Best";
  sheet: BuildSheet;
}

export interface PdfProposalOptions {
  template?: PdfTemplateMode;
  background?: MediaAsset;
  screens?: LedScreenConfig[];
  buildSheet: BuildSheet;
  screenName: string;
  scaleBadge?: string;
  accuracyLabel?: string;
  isIndicative?: boolean;
  includePricingPage?: boolean;
  dealerBranding?: DealerProfile;
  userSettings?: UserSettings;
  comparisonOptions?: ProposalOptionEntry[];
  curveParams?: ElevationCurveParams;
  planTier?: PlanTierId;
  dayImageDataUrl?: string;
  nightImageDataUrl?: string;
  fixedDate?: Date;
}

const FIXED_DATE = new Date("2026-01-01T00:00:00.000Z");
const FIXED_FILE_ID = "4c4544564945572d5044462d312e3030";

function renderMockupVariantDataUrl(
  background: MediaAsset,
  screens: LedScreenConfig[],
  variant: "day" | "night"
): { dataUrl: string; width: number; height: number } {
  const maxDim = 1400;
  const scale = Math.min(1, maxDim / Math.max(background.width, background.height));
  const w = Math.max(1, Math.round(background.width * scale));
  const h = Math.max(1, Math.round(background.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize canvas for PDF mockup render.");
  }
  ctx.scale(scale, scale);
  const adjustedScreens = screens.map((s) =>
    variant === "night"
      ? {
          ...s,
          lightingEnv: "indoor_dark" as const,
          brightness: Math.max(70, Math.round((s.brightness ?? 100) * 0.9)),
          blackLevel: Math.max(0, Math.min(20, (s.blackLevel ?? 20) * 0.4)),
        }
      : s
  );
  renderSceneFrame(ctx, background, adjustedScreens, background.width, background.height);
  return { dataUrl: canvas.toDataURL("image/jpeg", 0.9), width: w, height: h };
}

function describeResolutionPlainWords(buildSheet: BuildSheet): string {
  const { resolutionW, resolutionH, nearestStandard } = buildSheet.pixels;
  if (resolutionW >= 3840 && resolutionH >= 2160) {
    return `4K Ultra-HD class crispness (${resolutionW} x ${resolutionH} pixels) suitable for close reading and camera shoots.`;
  }
  if (resolutionW >= 1920 && resolutionH >= 1080) {
    return `Full-HD class clarity (${resolutionW} x ${resolutionH} pixels, ${nearestStandard.name}) ideal for sharp video, branding and signage text.`;
  }
  if (resolutionW >= 1280 && resolutionH >= 720) {
    return `HD class clarity (${resolutionW} x ${resolutionH} pixels) well suited for architectural motion graphics and promotional headlines.`;
  }
  return `Custom native wall resolution (${resolutionW} x ${resolutionH} pixels) matched to your viewing distance.`;
}

function describeBrightnessSuitability(buildSheet: BuildSheet): string {
  const nits = buildSheet.product.nits;
  if (nits >= 5000) {
    return `${nits} nits high-brightness outdoor grade — stays vivid in daytime sunlight.`;
  }
  if (nits >= 2000) {
    return `${nits} nits bright semi-outdoor / window grade — cuts cleanly through lobby glare.`;
  }
  return `${nits} nits controlled indoor grade — comfortable contrast indoors without harsh eye strain.`;
}

/**
 * Pure PDF byte builder: generates deterministic `Uint8Array` bytes for Summary,
 * Detailed, or Technical pack templates (identical bytes for identical inputs + `fixedDate`).
 */
export function buildPdfProposalBytes(options: PdfProposalOptions): Uint8Array {
  const {
    template = "detailed",
    background,
    screens = [],
    buildSheet,
    screenName,
    scaleBadge,
    accuracyLabel: explicitAccuracyLabel,
    isIndicative: explicitIndicative,
    includePricingPage = false,
    dealerBranding = loadDealerProfile(),
    userSettings = loadUserSettings(),
    comparisonOptions,
    curveParams: explicitCurveParams,
    planTier = "free",
    dayImageDataUrl: preDayUrl,
    nightImageDataUrl: preNightUrl,
    fixedDate,
  } = options;

  let accuracyLabel = explicitAccuracyLabel || scaleBadge || "Photo scale: Set real size";
  let isIndicative = explicitIndicative ?? false;

  if (!explicitAccuracyLabel && background && screens.length > 0) {
    const rel = computeReliabilitySummary(screens[0], background.width, background.height);
    isIndicative = rel.showIndicativeBanner;
    accuracyLabel =
      rel.scaleSource === "none"
        ? "Photo accuracy: Indicative (real size not set)"
        : rel.cameraConfidence === "high"
        ? `Photo accuracy: Good (${rel.scaleLabel})`
        : `Photo accuracy: Check corners (${rel.scaleLabel})`;
  }

  let dayDataUrl = preDayUrl;
  let nightDataUrl = preNightUrl;
  let imgAspect = 16 / 9;

  if (!dayDataUrl && background && typeof document !== "undefined") {
    const renderedDay = renderMockupVariantDataUrl(background, screens, "day");
    dayDataUrl = renderedDay.dataUrl;
    imgAspect = renderedDay.width / Math.max(1, renderedDay.height);
  }
  if (!nightDataUrl && template !== "summary" && background && typeof document !== "undefined") {
    nightDataUrl = renderMockupVariantDataUrl(background, screens, "night").dataUrl;
  }

  let curveParams = explicitCurveParams;
  if (!curveParams && screens[0]?.geometry.type === "curved") {
    const g = screens[0].geometry;
    const arc = computeArcSpec({
      arcLengthMm: buildSheet.size.buildableWidthMm,
      rows: buildSheet.size.rows,
      cabW: buildSheet.product.cabinetMm.w,
      cabH: buildSheet.product.cabinetMm.h,
      radiusMm: g.radiusMm ?? 6000,
      direction: g.arcDirection ?? "concave",
    });
    curveParams = {
      direction: arc.direction,
      radiusMm: arc.radiusMm,
      sagittaMm: arc.sagittaMm,
      centralAngleDeg: arc.centralAngleDeg,
      anglePerCabinetDeg: arc.anglePerCabinetDeg,
    };
  }

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const stampDate = fixedDate ?? new Date();
  doc.setCreationDate(stampDate);
  doc.setFileId(FIXED_FILE_ID);

  const pageW = 210;
  const margin = 14;
  const contentW = pageW - margin * 2;
  const [accentR, accentG, accentB] = hexToRgb(dealerBranding.primaryColorHex || "#B85028");
  const watermarkEnabled = shouldWatermarkExport(planTier);
  const customLogoAllowed = canUseCustomLogo(planTier);
  const dateLabel = stampDate.toISOString().slice(0, 10);

  const addPageFooter = (pageLabel: string) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(95, 100, 108);
    const typStr = buildSheet.product.isTypical
      ? "Typical industry defaults — verify datasheet | "
      : "";
    const watermarkStr = watermarkEnabled ? "Prepared with LedView Beta | " : "";
    doc.text(
      `${typStr}${accuracyLabel} | ${watermarkStr}${dealerBranding.quoteNumber || "LV"} · ${pageLabel}`,
      margin,
      288
    );
  };

  // =========================================================================
  // PAGE 1: COVER VISUAL + CORE SUMMARY
  // =========================================================================
  doc.setFillColor(22, 23, 26);
  doc.rect(0, 0, pageW, 26, "F");
  doc.setFillColor(accentR, accentG, accentB);
  doc.rect(0, 25, pageW, 1.4, "F");

  if (customLogoAllowed && dealerBranding.logoDataUrl && dealerBranding.logoDataUrl.startsWith("data:image/")) {
    try {
      doc.addImage(dealerBranding.logoDataUrl, "PNG", margin, 4, 16, 16);
    } catch {
      // skip invalid logo image silently
    }
  }

  const textLeftX = dealerBranding.logoDataUrl ? margin + 20 : margin;
  doc.setTextColor(245, 242, 236);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(dealerBranding.companyName || "LEDVIEW PROPOSAL", textLeftX, 11);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(190, 195, 200);
  doc.text(
    `${dealerBranding.contactLine || ""}  |  Quote ${dealerBranding.quoteNumber}  |  Date ${dateLabel}  |  Valid ${dealerBranding.validityDate}`,
    textLeftX,
    18
  );

  let y = 34;
  doc.setTextColor(22, 23, 26);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(
    `Prepared for ${dealerBranding.customerName || "Client"} — ${screenName}`,
    margin,
    y
  );
  y += 5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(accentR, accentG, accentB);
  doc.text(
    isIndicative ? `${accuracyLabel} — Indicative estimate` : accuracyLabel,
    margin,
    y
  );
  y += 4;

  // Render Day & Night dual visuals (Detailed/Technical) or Single visual (Summary)
  if (dayDataUrl && nightDataUrl && template !== "summary") {
    const gap = 4;
    const eachW = (contentW - gap) / 2;
    const eachH = Math.min(70, eachW / imgAspect);
    doc.setDrawColor(215, 210, 200);
    doc.rect(margin, y, eachW, eachH);
    doc.addImage(dayDataUrl, "JPEG", margin, y, eachW, eachH);
    doc.rect(margin + eachW + gap, y, eachW, eachH);
    doc.addImage(nightDataUrl, "JPEG", margin + eachW + gap, y, eachW, eachH);

    doc.setFontSize(7.5);
    doc.setTextColor(74, 78, 85);
    doc.text("Daylight simulation", margin, y + eachH + 4);
    doc.text("Evening / low-ambient view", margin + eachW + gap, y + eachH + 4);
    y += eachH + 10;
  } else if (dayDataUrl) {
    const maxH = 85;
    let drawW = contentW;
    let drawH = drawW / imgAspect;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * imgAspect;
    }
    const ix = margin + (contentW - drawW) / 2;
    doc.setDrawColor(215, 210, 200);
    doc.rect(ix, y, drawW, drawH);
    doc.addImage(dayDataUrl, "JPEG", ix, y, drawW, drawH);
    y += drawH + 8;
  } else {
    // Plan mode / no-photo fallback: draw scaled architectural elevation vector schematic cleanly on Page 1
    const boxH = 68;
    doc.setFillColor(250, 248, 244);
    doc.setDrawColor(215, 210, 200);
    doc.rect(margin, y, contentW, boxH, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(95, 100, 108);
    doc.text("Plan elevation drawing (no site photo)", margin + 3, y + 5);
    drawElevationBoxOnPdf(
      doc,
      { buildSheet, screenName, accuracyLabel, curveParams },
      margin + 4,
      y + 6,
      contentW - 8,
      boxH - 8
    );
    y += boxH + 7;
  }

  // What you are getting (Customer-friendly summary)
  const wM = mmToMeters(buildSheet.size.buildableWidthMm).toFixed(2);
  const hM = mmToMeters(buildSheet.size.buildableHeightMm).toFixed(2);
  const wFtIn = mmToFtIn(buildSheet.size.buildableWidthMm);
  const hFtIn = mmToFtIn(buildSheet.size.buildableHeightMm);
  const wFtStr = `${wFtIn.feet}' ${Math.round(wFtIn.inches)}"`;
  const hFtStr = `${hFtIn.feet}' ${Math.round(hFtIn.inches)}"`;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(accentR, accentG, accentB);
  doc.text("WHAT YOU ARE GETTING", margin, y);
  y += 5;

  const customerRows: [string, string][] = [
    ["Screen Size", `${wM} x ${hM} m (${wFtStr} x ${hFtStr}) — ${buildSheet.size.cols} x ${buildSheet.size.rows} modular cabinets`],
    ["Visual Sharpness", describeResolutionPlainWords(buildSheet)],
    ["Viewing Distance", `Best viewing from ${buildSheet.viewingDistance.comfortableMinMeters} m to ${buildSheet.viewingDistance.comfortableMaxMeters} m (minimum ${buildSheet.viewingDistance.minMeters} m).`],
    ["Brightness Match", describeBrightnessSuitability(buildSheet)],
    ["Electrical Requirement", `Typical draw ${buildSheet.power.typicalKw.toFixed(2)} kW (${buildSheet.power.maxKw.toFixed(2)} kW peak) across ${buildSheet.powerMap.physicalCircuitsCount} dedicated circuits.`],
    ["Structural Load & Data", `${buildSheet.weight.totalKg.toFixed(1)} kg estimated total weight · ${buildSheet.data.controllersCount} x ${buildSheet.data.controller.name}`],
  ];

  doc.setFontSize(8.5);
  customerRows.forEach(([lbl, val], idx) => {
    const wrapped = doc.splitTextToSize(val, contentW - 44);
    const rowH = Math.max(8, wrapped.length * 4.2 + 3);
    if (idx % 2 === 0) {
      doc.setFillColor(245, 242, 236);
      doc.rect(margin, y, contentW, rowH, "F");
    }
    doc.setFont("helvetica", "bold");
    doc.setTextColor(22, 23, 26);
    doc.text(lbl, margin + 2.5, y + 5.2);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(60, 64, 70);
    doc.text(wrapped, margin + 42, y + 5.2);
    y += rowH + 1;
  });

  if (template === "summary") {
    addPageFooter("Page 1");
    return new Uint8Array(doc.output("arraybuffer"));
  }
  addPageFooter("Cover & Summary");

  // =========================================================================
  // PAGE 2 (Technical Pack / Detailed): TO-SCALE CABINET ELEVATION VECTOR
  // =========================================================================
  if (template === "technical") {
    doc.addPage();
    drawElevationVectorOnPdf(
      doc,
      { buildSheet, screenName, accuracyLabel, curveParams },
      margin
    );
    addPageFooter("Cabinet Elevation");
  }

  // =========================================================================
  // POWER & DATA MAPS (Detailed & Technical)
  // =========================================================================
  doc.addPage();
  drawPowerMapPageOnPdf(doc, buildSheet, screenName, margin);
  addPageFooter("Power Map");

  doc.addPage();
  drawDataMapPageOnPdf(doc, buildSheet, screenName, margin);
  addPageFooter("Data Routing");

  // =========================================================================
  // OPTIONS COMPARISON (Good / Better / Best) when >= 2 options supplied
  // =========================================================================
  if (comparisonOptions && comparisonOptions.length >= 2) {
    doc.addPage();
    doc.setFillColor(22, 23, 26);
    doc.rect(0, 0, pageW, 20, "F");
    doc.setTextColor(245, 242, 236);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("PRODUCT OPTIONS COMPARISON (GOOD / BETTER / BEST)", margin, 13);

    const opts = comparisonOptions.slice(0, 3);
    const colW = (contentW - 38) / opts.length;
    let cy = 30;

    doc.setFillColor(234, 229, 219);
    doc.rect(margin, cy, contentW, 10, "F");
    doc.setFontSize(9);
    doc.setTextColor(22, 23, 26);
    doc.text("Specification", margin + 2, cy + 6.5);
    opts.forEach((o, i) => {
      doc.setFont("helvetica", "bold");
      doc.text(`${o.tierLabel}: ${o.sheet.product.name}`, margin + 40 + i * colW, cy + 6.5, {
        maxWidth: colW - 3,
      });
    });
    cy += 11;

    const metrics: [string, (s: BuildSheet) => string][] = [
      ["Pixel Pitch", (s) => `P${s.product.pitchMm.toFixed(2)} (${s.product.environment})`],
      ["Buildable Size", (s) => `${s.size.buildableWidthMm} x ${s.size.buildableHeightMm} mm`],
      ["Resolution", (s) => `${s.pixels.resolutionW} x ${s.pixels.resolutionH} px (${s.pixels.megapixels} MP)`],
      ["Viewing Range", (s) => `${s.viewingDistance.comfortableMinMeters}-${s.viewingDistance.comfortableMaxMeters} m`],
      ["Typical / Peak Power", (s) => `${s.power.typicalKw.toFixed(2)} / ${s.power.maxKw.toFixed(2)} kW`],
      ["Total Weight", (s) => `${s.weight.totalKg.toFixed(1)} kg`],
      ["Cabinets (+Spares)", (s) => `${s.size.cabinetCount} + ${s.bom.spareCabinets} spare`],
    ];
    if (includePricingPage) {
      metrics.push([
        "Estimated Total",
        (s) =>
          s.cost
            ? formatCurrencyAmount(
                s.cost.totalWithTax,
                (s.cost.currency || userSettings.currency) as CurrencyCode,
                userSettings.numberFormat
              )
            : "Price on request",
      ]);
    }

    doc.setFontSize(8.5);
    metrics.forEach(([label, fn], idx) => {
      if (idx % 2 === 1) {
        doc.setFillColor(245, 242, 236);
        doc.rect(margin, cy, contentW, 9, "F");
      }
      doc.setFont("helvetica", "bold");
      doc.setTextColor(22, 23, 26);
      doc.text(label, margin + 2, cy + 5.8);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(60, 64, 70);
      opts.forEach((o, i) => {
        doc.text(fn(o.sheet), margin + 40 + i * colW, cy + 5.8, { maxWidth: colW - 3 });
      });
      cy += 9;
    });
    addPageFooter("Options Comparison");
  }

  // =========================================================================
  // OPTIONAL INTERNAL PRICING PAGE
  // =========================================================================
  if (includePricingPage && buildSheet.cost) {
    doc.addPage();
    doc.setFillColor(22, 23, 26);
    doc.rect(0, 0, pageW, 20, "F");
    doc.setTextColor(245, 242, 236);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("PROJECT PRICING BREAKDOWN", margin, 13);

    const c = buildSheet.cost;
    const fmt = (v: number) =>
      formatCurrencyAmount(
        v,
        (c.currency || userSettings.currency) as CurrencyCode,
        userSettings.numberFormat
      );
    const priceRows: [string, string][] = [
      [
        `LED Cabinets (${buildSheet.size.cabinetCount} units, ${c.pricingBasis} basis)`,
        fmt(c.cabinetsCost),
      ],
      [`Spare Cabinets (${buildSheet.bom.spareCabinets} pcs)`, fmt(c.sparesCost)],
      [
        `Controllers (${buildSheet.data.controllersCount} x ${buildSheet.data.controller.name})`,
        fmt(c.controllersCost),
      ],
      ["Mounting Structure Allowance", fmt(c.structureCost)],
      ["Installation & Commissioning", fmt(c.installCost)],
      ["Subtotal before tax", fmt(c.subtotalCost)],
      [`Estimated Tax (${c.taxRatePct}%)`, fmt(c.taxAmount)],
      ["ESTIMATED TOTAL (INCL. TAX)", fmt(c.totalWithTax)],
    ];

    let py = 32;
    priceRows.forEach(([label, val], idx) => {
      const isTotal = idx === priceRows.length - 1;
      if (isTotal) {
        doc.setFillColor(accentR, accentG, accentB);
        doc.rect(margin, py, contentW, 10, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
      } else {
        doc.setFillColor(
          idx % 2 === 0 ? 245 : 255,
          idx % 2 === 0 ? 242 : 255,
          idx % 2 === 0 ? 236 : 255
        );
        doc.rect(margin, py, contentW, 9, "F");
        doc.setTextColor(22, 23, 26);
        doc.setFont("helvetica", "normal");
      }
      doc.setFontSize(9.5);
      doc.text(label, margin + 3, py + 6.2);
      doc.text(val, pageW - margin - 3, py + 6.2, { align: "right" });
      py += 11;
    });
    doc.setFontSize(8.5);
    doc.setTextColor(74, 78, 85);
    doc.text(c.taxNote, margin, py + 4);
    addPageFooter("Pricing");
  }

  // =========================================================================
  // CALCULATIONS, TERMS & PHOTO ACCURACY ANNEX
  // =========================================================================
  doc.addPage();
  doc.setFillColor(22, 23, 26);
  doc.rect(0, 0, pageW, 20, "F");
  doc.setTextColor(245, 242, 236);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("ANNEX: HOW THESE NUMBERS ARE CALCULATED & TERMS", margin, 13);

  const annexLines: [string, string][] = [
    ["Photo Accuracy Status", accuracyLabel],
    [
      "Cabinet Snapping",
      `cols = round(W / ${buildSheet.product.cabinetMm.w}mm) = ${buildSheet.size.cols}, rows = round(H / ${buildSheet.product.cabinetMm.h}mm) = ${buildSheet.size.rows} => ${buildSheet.size.cabinetCount} active cabinets`,
    ],
    [
      "Native Pixel Grid",
      `${buildSheet.size.cols}x${buildSheet.product.cabinetPx.w} by ${buildSheet.size.rows}x${buildSheet.product.cabinetPx.h} = ${buildSheet.pixels.resolutionW}x${buildSheet.pixels.resolutionH} px (${buildSheet.pixels.megapixels} MP)`,
    ],
    [
      "Typical vs Peak Power",
      `${buildSheet.power.typicalFormula} = ${buildSheet.power.typicalKw.toFixed(2)} kW typ / ${buildSheet.power.maxKw.toFixed(2)} kW max`,
    ],
    [
      "Electrical Circuits & Balancing",
      `circuitCap = ${buildSheet.power.mainsVoltage}V x ${buildSheet.power.circuitAmps}A x ${buildSheet.power.designMargin} margin = ${buildSheet.powerMap.circuitCapacityWatts} W => ${buildSheet.powerMap.physicalCircuitsCount} circuits (${buildSheet.powerMap.threePhase.imbalancePct}% R/Y/B imbalance)`,
    ],
    [
      "Spares & Assumed BOM",
      `Spares = max(1, ceil(${buildSheet.size.cabinetCount} x ${buildSheet.bom.sparePct}%)) = ${buildSheet.bom.spareCabinets}; receiving cards (${buildSheet.bom.receivingCardsCount}), PSUs (${buildSheet.bom.powerSuppliesCount}) and cables marked as 'assumed' when absent from catalog.`,
    ],
    ["Viewing Distance Rule", buildSheet.viewingDistance.ruleText],
    ["Commercial Terms", dealerBranding.termsText || "Standard site inspection terms apply."],
    [
      "Validity & Reference",
      `Quote ${dealerBranding.quoteNumber} | Valid ${dealerBranding.validityDate} | Length format: ${formatLength(buildSheet.size.buildableWidthMm, userSettings.lengthUnit, userSettings.numberFormat)}`,
    ],
  ];

  let ay = 29;
  doc.setFontSize(8.5);
  annexLines.forEach(([heading, body]) => {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(22, 23, 26);
    doc.text(heading, margin, ay);
    ay += 4.5;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(74, 78, 85);
    const wrapped = doc.splitTextToSize(body, contentW);
    doc.text(wrapped, margin, ay);
    ay += wrapped.length * 4.2 + 4.5;
  });
  addPageFooter("Calculations & Terms");

  return new Uint8Array(doc.output("arraybuffer"));
}

/**
 * Generates and downloads a branded A4 PDF proposal (`Summary`, `Detailed`, or `Technical`).
 */
export async function exportPdfProposal(options: PdfProposalOptions): Promise<string> {
  const bytes = buildPdfProposalBytes(options);
  const fileName = generateExportFileName("pdf");
  const ab = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(ab).set(bytes);
  downloadBlob(new Blob([ab], { type: "application/pdf" }), fileName);
  return fileName;
}

export { FIXED_DATE as DETERMINISTIC_EXPORT_DATE };
