import JSZip from "jszip";
import type { BuildSheet } from "@/lib/hardware/build";
import type { LedScreenConfig, MediaAsset } from "@/types/editor";
import { canvasToBlob, renderSceneFrame } from "./exportEngine";

const FIXED_EPOCH = new Date("2026-01-01T00:00:00.000Z");

export function buildDesignerBriefText(
  buildSheet: BuildSheet,
  screenName: string,
  accuracyLabel: string
): string {
  const { resolutionW, resolutionH, megapixels } = buildSheet.pixels;
  const { cols, rows, buildableWidthMm, buildableHeightMm, aspectFraction, aspectDecimal } =
    buildSheet.size;

  return [
    `LEDVIEW CONTENT PRODUCTION BRIEF — ${screenName}`,
    `================================================================`,
    `Photo accuracy status: ${accuracyLabel}`,
    `Hardware preset status: ${buildSheet.product.isTypical ? "Typical preset specs (confirm with supplier)" : "Dealer catalog datasheet specs"}`,
    ``,
    `1. EXACT CANVAS RESOLUTION`,
    `   Width:  ${resolutionW} px`,
    `   Height: ${resolutionH} px`,
    `   Total:  ${megapixels} MP (${cols} cols x ${rows} rows @ ${buildSheet.product.cabinetPx.w}x${buildSheet.product.cabinetPx.h} px/cabinet)`,
    ``,
    `2. PHYSICAL & ASPECT DETAILS`,
    `   Physical wall size: ${buildableWidthMm} x ${buildableHeightMm} mm`,
    `   Aspect ratio:       ${aspectFraction} (${aspectDecimal}:1)`,
    `   Included template:  wall-template-${resolutionW}x${resolutionH}px.png (1:1 pixel guide with 5% safe zone & center cross)`,
    ``,
    `3. RECOMMENDED DELIVERY SPECS`,
    `   Video container: MP4 (H.264 / AVC High Profile, Constant Frame Rate)`,
    `   Frame rate:      30 fps or 60 fps (avoid variable frame rate)`,
    `   Still graphics:  PNG or JPEG (sRGB color space, 1:1 native pixel resolution)`,
    `   Safe area:       Keep key logos, pricing & legal copy inside the inner 5% dashed safe zone`,
    `   Color & light:   Product rated ${buildSheet.product.nits} nits; test high-contrast type when used outdoors`,
    ``,
    `4. FILES INCLUDED IN THIS PACK`,
    `   - wall-template-${resolutionW}x${resolutionH}px.png`,
    `   - DESIGNER_BRIEF.txt`,
    `   - mockup-day.png`,
    `   - mockup-night.png`,
    `   - before-after-comparison.png`,
  ].join("\n");
}

async function blobToUint8(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Renders an exact native pixel-resolution PNG template showing the cabinet tile seams,
 * center alignment crosshair, 5% title safe area, and wall pixel label.
 */
export async function renderWallTemplatePngBytes(buildSheet: BuildSheet): Promise<Uint8Array> {
  const w = Math.max(64, Math.round(buildSheet.pixels.resolutionW));
  const h = Math.max(64, Math.round(buildSheet.pixels.resolutionH));
  const cols = buildSheet.size.cols;
  const rows = buildSheet.size.rows;
  const cabPxW = w / cols;
  const cabPxH = h / rows;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable for template PNG");

  // Dark checkerboard / matte base
  ctx.fillStyle = "#16171A";
  ctx.fillRect(0, 0, w, h);

  // Cabinet grid seams & coordinates
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cabPxW;
      const y = r * cabPxH;
      ctx.fillStyle = (r + c) % 2 === 0 ? "#1F2126" : "#181A1E";
      ctx.fillRect(x, y, cabPxW, cabPxH);
      ctx.strokeStyle = "#F0A03C";
      ctx.lineWidth = Math.max(1, Math.round(Math.min(w, h) * 0.0015));
      ctx.strokeRect(x + 0.5, y + 0.5, cabPxW - 1, cabPxH - 1);

      if (cabPxW >= 60 && cabPxH >= 36) {
        ctx.fillStyle = "#B4BAC2";
        ctx.font = `${Math.max(11, Math.round(Math.min(cabPxW, cabPxH) * 0.16))}px monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${c + 1},${r + 1}`, x + cabPxW / 2, y + cabPxH / 2);
      }
    }
  }

  // 5% Safe area rectangle
  const padX = Math.round(w * 0.05);
  const padY = Math.round(h * 0.05);
  ctx.save();
  ctx.setLineDash([Math.max(6, Math.round(w * 0.008)), Math.max(4, Math.round(w * 0.005))]);
  ctx.strokeStyle = "#34A876";
  ctx.lineWidth = Math.max(2, Math.round(Math.min(w, h) * 0.003));
  ctx.strokeRect(padX, padY, w - padX * 2, h - padY * 2);
  ctx.restore();

  // Center crosshairs
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = Math.max(2, Math.round(Math.min(w, h) * 0.0025));
  ctx.beginPath();
  ctx.moveTo(w / 2, 0);
  ctx.lineTo(w / 2, h);
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();

  // Center resolution badge
  const fontPx = Math.max(16, Math.round(Math.min(w, h) * 0.045));
  ctx.font = `700 ${fontPx}px sans-serif`;
  const text = `${w} x ${h} px (${cols}x${rows} cabinets)`;
  const tw = ctx.measureText(text).width + fontPx * 1.4;
  const th = fontPx * 1.8;
  ctx.fillStyle = "rgba(22, 23, 26, 0.9)";
  ctx.fillRect(w / 2 - tw / 2, h / 2 - th / 2, tw, th);
  ctx.strokeStyle = "#F0A03C";
  ctx.lineWidth = 2;
  ctx.strokeRect(w / 2 - tw / 2, h / 2 - th / 2, tw, th);
  ctx.fillStyle = "#F3F4F6";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, w / 2, h / 2);

  return blobToUint8(await canvasToBlob(canvas, "image/png", 1));
}

export async function renderVariantPngBytes(
  background: MediaAsset,
  screens: LedScreenConfig[],
  variant: "before" | "day" | "night" | "before_after"
): Promise<Uint8Array> {
  const maxDim = 1280;
  const scale = Math.min(1, maxDim / Math.max(background.width, background.height));
  const w = Math.max(1, Math.round(background.width * scale));
  const h = Math.max(1, Math.round(background.height * scale));

  if (variant === "before_after") {
    const comp = document.createElement("canvas");
    comp.width = w * 2;
    comp.height = h;
    const ctx = comp.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable");

    ctx.save();
    ctx.scale(scale, scale);
    ctx.drawImage(background.element, 0, 0, background.width, background.height);
    ctx.restore();

    ctx.save();
    ctx.translate(w, 0);
    ctx.scale(scale, scale);
    renderSceneFrame(ctx, background, screens, background.width, background.height);
    ctx.restore();

    return blobToUint8(await canvasToBlob(comp, "image/png", 0.95));
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  ctx.save();
  ctx.scale(scale, scale);
  if (variant === "before") {
    ctx.drawImage(background.element, 0, 0, background.width, background.height);
  } else {
    const adjusted = screens.map((s) =>
      variant === "night"
        ? {
            ...s,
            lightingEnv: "indoor_dark" as const,
            brightness: Math.max(70, Math.round((s.brightness ?? 100) * 0.92)),
            blackLevel: Math.max(0, Math.min(20, (s.blackLevel ?? 20) * 0.4)),
          }
        : { ...s, lightingEnv: "outdoor_shade" as const }
    );
    renderSceneFrame(ctx, background, adjusted, background.width, background.height);
  }
  ctx.restore();
  return blobToUint8(await canvasToBlob(canvas, "image/png", 0.95));
}

export interface ContentPackZipInput {
  buildSheet: BuildSheet;
  screenName: string;
  accuracyLabel: string;
  wallTemplatePngBytes: Uint8Array;
  dayPngBytes: Uint8Array;
  nightPngBytes: Uint8Array;
  beforeAfterPngBytes: Uint8Array;
  fixedDate?: Date;
}

/**
 * Packages the native-resolution wall PNG template, designer brief `.txt`, day PNG,
 * night PNG, and side-by-side before/after PNG into one deterministic ZIP archive.
 */
export async function buildContentPackZipBytes(input: ContentPackZipInput): Promise<Uint8Array> {
  const {
    buildSheet,
    screenName,
    accuracyLabel,
    wallTemplatePngBytes,
    dayPngBytes,
    nightPngBytes,
    beforeAfterPngBytes,
    fixedDate = FIXED_EPOCH,
  } = input;

  const { resolutionW, resolutionH } = buildSheet.pixels;
  const zip = new JSZip();
  zip.file(`wall-template-${resolutionW}x${resolutionH}px.png`, wallTemplatePngBytes, {
    date: fixedDate,
  });
  zip.file(
    "DESIGNER_BRIEF.txt",
    buildDesignerBriefText(buildSheet, screenName, accuracyLabel),
    { date: fixedDate }
  );
  zip.file("mockup-day.png", dayPngBytes, { date: fixedDate });
  zip.file("mockup-night.png", nightPngBytes, { date: fixedDate });
  zip.file("before-after-comparison.png", beforeAfterPngBytes, { date: fixedDate });

  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
