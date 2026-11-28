import type { jsPDF } from "jspdf";
import type { BuildSheet } from "@/lib/hardware/build";

export interface ElevationCurveParams {
  direction: "concave" | "convex";
  radiusMm: number;
  sagittaMm: number;
  centralAngleDeg: number;
  anglePerCabinetDeg: number;
}

export interface ElevationDrawOptions {
  buildSheet: BuildSheet;
  screenName: string;
  accuracyLabel: string;
  curveParams?: ElevationCurveParams;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Generates a 1:1 millimetre-unit (with clean viewBox margin) vector SVG elevation
 * drawing showing numbered active cabinets, overall width/height dimension lines,
 * curve geometry parameters, accuracy status, and typical-spec flag.
 */
export function buildElevationSvg(options: ElevationDrawOptions): string {
  const { buildSheet, screenName, accuracyLabel, curveParams } = options;
  const cols = buildSheet.size.cols;
  const rows = buildSheet.size.rows;
  const cabW = buildSheet.product.cabinetMm.w;
  const cabH = buildSheet.product.cabinetMm.h;
  const totalW = buildSheet.size.buildableWidthMm;
  const totalH = buildSheet.size.buildableHeightMm;

  const pad = Math.max(400, Math.round(Math.max(totalW, totalH) * 0.14));
  const titleH = Math.round(pad * 0.85);
  const footerH = Math.round(pad * 0.7);
  const vbW = totalW + pad * 2;
  const vbH = totalH + pad * 2 + titleH + footerH;

  const ox = pad;
  const oy = pad + titleH;

  const activeSet = new Map<string, number>();
  buildSheet.powerMap.cabinetPowerMap.forEach((c) => {
    activeSet.set(`${c.row}:${c.col}`, c.index + 1);
  });

  const labelFontSize = Math.max(48, Math.round(Math.min(cabW, cabH) * 0.2));
  const dimFontSize = Math.max(80, Math.round(Math.max(totalW, totalH) * 0.025));

  const cabRects: string[] = [];
  let seq = 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const key = `${r}:${c}`;
      const num = activeSet.size > 0 ? activeSet.get(key) : seq++;
      if (!num) continue;
      const x = ox + c * cabW;
      const y = oy + r * cabH;
      const cx = x + cabW / 2;
      const cy = y + cabH / 2 + labelFontSize * 0.35;
      cabRects.push(
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cabW.toFixed(1)}" height="${cabH.toFixed(1)}" fill="#F5F2EC" stroke="#16171A" stroke-width="${Math.max(6, Math.round(cabW * 0.015))}" />`,
        `<text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" font-family="IBM Plex Mono, monospace" font-size="${labelFontSize}" text-anchor="middle" fill="#16171A">${num}</text>`
      );
    }
  }

  const curveLine = curveParams
    ? `Curve: ${curveParams.direction} · R=${(curveParams.radiusMm / 1000).toFixed(2)}m · Sagitta=${Math.round(curveParams.sagittaMm)}mm · CabAngle=${curveParams.anglePerCabinetDeg.toFixed(2)}deg`
    : "Wall shape: planar vertical elevation";

  const typicalTag = buildSheet.product.isTypical
    ? "Typical preset specs — confirm with supplier datasheet"
    : "Dealer datasheet specs";

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}" width="1200" height="${Math.round((1200 * vbH) / vbW)}">`,
    `<rect x="0" y="0" width="${vbW}" height="${vbH}" fill="#FFFFFF" />`,
    `<text x="${ox}" y="${Math.round(titleH * 0.55)}" font-family="IBM Plex Sans, sans-serif" font-size="${Math.round(dimFontSize * 1.15)}" font-weight="600" fill="#16171A">${escapeXml(screenName)} — To-Scale Cabinet Elevation (mm)</text>`,
    `<text x="${ox}" y="${Math.round(titleH * 0.95)}" font-family="IBM Plex Mono, monospace" font-size="${Math.round(dimFontSize * 0.85)}" fill="#4A4E55">${escapeXml(buildSheet.product.name)} · ${cols}x${rows} (${buildSheet.size.cabinetCount} active) · ${escapeXml(curveLine)}</text>`,
    `<g id="cabinets">`,
    ...cabRects,
    `</g>`,
    // Outer wall perimeter
    `<rect x="${ox}" y="${oy}" width="${totalW}" height="${totalH}" fill="none" stroke="#B85028" stroke-width="${Math.max(10, Math.round(cabW * 0.03))}" />`,
    // Overall Top Width Dimension
    `<line x1="${ox}" y1="${oy - Math.round(pad * 0.35)}" x2="${ox + totalW}" y2="${oy - Math.round(pad * 0.35)}" stroke="#B85028" stroke-width="${Math.max(6, Math.round(dimFontSize * 0.08))}" />`,
    `<line x1="${ox}" y1="${oy - Math.round(pad * 0.5)}" x2="${ox}" y2="${oy - 20}" stroke="#B85028" stroke-width="${Math.max(5, Math.round(dimFontSize * 0.06))}" />`,
    `<line x1="${ox + totalW}" y1="${oy - Math.round(pad * 0.5)}" x2="${ox + totalW}" y2="${oy - 20}" stroke="#B85028" stroke-width="${Math.max(5, Math.round(dimFontSize * 0.06))}" />`,
    `<text x="${ox + totalW / 2}" y="${oy - Math.round(pad * 0.45)}" font-family="IBM Plex Mono, monospace" font-size="${dimFontSize}" text-anchor="middle" fill="#16171A">${Math.round(totalW)} mm width</text>`,
    // Overall Right Height Dimension
    `<line x1="${ox + totalW + Math.round(pad * 0.35)}" y1="${oy}" x2="${ox + totalW + Math.round(pad * 0.35)}" y2="${oy + totalH}" stroke="#B85028" stroke-width="${Math.max(6, Math.round(dimFontSize * 0.08))}" />`,
    `<line x1="${ox + totalW + 20}" y1="${oy}" x2="${ox + totalW + Math.round(pad * 0.5)}" y2="${oy}" stroke="#B85028" stroke-width="${Math.max(5, Math.round(dimFontSize * 0.06))}" />`,
    `<line x1="${ox + totalW + 20}" y1="${oy + totalH}" x2="${ox + totalW + Math.round(pad * 0.5)}" y2="${oy + totalH}" stroke="#B85028" stroke-width="${Math.max(5, Math.round(dimFontSize * 0.06))}" />`,
    `<text x="${ox + totalW + Math.round(pad * 0.46)}" y="${oy + totalH / 2}" font-family="IBM Plex Mono, monospace" font-size="${dimFontSize}" transform="rotate(-90 ${ox + totalW + Math.round(pad * 0.46)} ${oy + totalH / 2})" text-anchor="middle" fill="#16171A">${Math.round(totalH)} mm height</text>`,
    // Footer accuracy & typical notice
    `<text x="${ox}" y="${oy + totalH + Math.round(pad * 0.75)}" font-family="IBM Plex Sans, sans-serif" font-size="${Math.round(dimFontSize * 0.8)}" fill="#4A4E55">${escapeXml(accuracyLabel)} · ${escapeXml(typicalTag)}</text>`,
    `</svg>`,
  ].join("\n");
}

function dxfLine(layer: string, x1: number, y1: number, x2: number, y2: number): string {
  return [
    "0",
    "LINE",
    "8",
    layer,
    "10",
    x1.toFixed(2),
    "20",
    y1.toFixed(2),
    "30",
    "0.00",
    "11",
    x2.toFixed(2),
    "21",
    y2.toFixed(2),
    "31",
    "0.00",
  ].join("\n");
}

function dxfText(layer: string, x: number, y: number, height: number, text: string): string {
  return [
    "0",
    "TEXT",
    "8",
    layer,
    "10",
    x.toFixed(2),
    "20",
    y.toFixed(2),
    "30",
    "0.00",
    "40",
    height.toFixed(2),
    "1",
    text.replace(/[\r\n]/g, " "),
  ].join("\n");
}

/**
 * Generates an ASCII AutoCAD-compatible R12/2000 DXF file in true 1:1 millimetre coordinates.
 */
export function buildElevationDxf(options: ElevationDrawOptions): string {
  const { buildSheet, screenName, accuracyLabel, curveParams } = options;
  const cols = buildSheet.size.cols;
  const rows = buildSheet.size.rows;
  const cabW = buildSheet.product.cabinetMm.w;
  const cabH = buildSheet.product.cabinetMm.h;
  const totalW = buildSheet.size.buildableWidthMm;
  const totalH = buildSheet.size.buildableHeightMm;

  const entities: string[] = [];
  const activeSet = new Map<string, number>();
  buildSheet.powerMap.cabinetPowerMap.forEach((c) => {
    activeSet.set(`${c.row}:${c.col}`, c.index + 1);
  });

  const labelH = Math.max(30, Math.round(Math.min(cabW, cabH) * 0.16));
  let seq = 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const key = `${r}:${c}`;
      const num = activeSet.size > 0 ? activeSet.get(key) : seq++;
      if (!num) continue;
      // DXF Y axis goes upward
      const x1 = c * cabW;
      const x2 = x1 + cabW;
      const yTop = totalH - r * cabH;
      const yBot = yTop - cabH;

      entities.push(dxfLine("CABINETS", x1, yBot, x2, yBot));
      entities.push(dxfLine("CABINETS", x2, yBot, x2, yTop));
      entities.push(dxfLine("CABINETS", x2, yTop, x1, yTop));
      entities.push(dxfLine("CABINETS", x1, yTop, x1, yBot));
      entities.push(
        dxfText("LABELS", x1 + cabW * 0.35, yBot + cabH * 0.42, labelH, String(num))
      );
    }
  }

  // Outer perimeter & dimension callouts
  entities.push(dxfLine("WALL_BORDER", 0, 0, totalW, 0));
  entities.push(dxfLine("WALL_BORDER", totalW, 0, totalW, totalH));
  entities.push(dxfLine("WALL_BORDER", totalW, totalH, 0, totalH));
  entities.push(dxfLine("WALL_BORDER", 0, totalH, 0, 0));

  const noteH = Math.max(60, Math.round(totalW * 0.02));
  entities.push(
    dxfText("DIMENSIONS", 0, totalH + noteH * 2.2, noteH, `${screenName} | ${Math.round(totalW)}x${Math.round(totalH)}mm | ${buildSheet.product.name}`)
  );
  entities.push(
    dxfText("DIMENSIONS", 0, -noteH * 2.2, noteH * 0.85, `${accuracyLabel} | ${buildSheet.product.isTypical ? "Typical specs - verify datasheet" : "Dealer datasheet specs"}`)
  );
  if (curveParams) {
    entities.push(
      dxfText("DIMENSIONS", 0, -noteH * 4.0, noteH * 0.8, `Curve ${curveParams.direction} R=${(curveParams.radiusMm / 1000).toFixed(2)}m Sagitta=${Math.round(curveParams.sagittaMm)}mm CabAngle=${curveParams.anglePerCabinetDeg.toFixed(2)}deg`)
    );
  }

  return [
    "0",
    "SECTION",
    "2",
    "HEADER",
    "9",
    "$INSUNITS",
    "70",
    "4",
    "0",
    "ENDSEC",
    "0",
    "SECTION",
    "2",
    "ENTITIES",
    ...entities,
    "0",
    "ENDSEC",
    "0",
    "EOF",
    "",
  ].join("\n");
}

/**
 * Renders the scaled cabinet elevation drawing cleanly using native PDF vectors.
 */
export function drawElevationBoxOnPdf(
  doc: jsPDF,
  options: ElevationDrawOptions,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
): void {
  const { buildSheet, curveParams } = options;
  const cols = buildSheet.size.cols;
  const rows = buildSheet.size.rows;
  const cabW = buildSheet.product.cabinetMm.w;
  const cabH = buildSheet.product.cabinetMm.h;
  const totalW = buildSheet.size.buildableWidthMm;
  const totalH = buildSheet.size.buildableHeightMm;

  const padX = 12;
  const padTop = 9;
  const padBottom = 6;
  const availW = Math.max(20, boxW - padX * 2);
  const availH = Math.max(18, boxH - padTop - padBottom);
  const scaleMmToPt = Math.min(availW / Math.max(1, totalW), availH / Math.max(1, totalH));
  const drawW = totalW * scaleMmToPt;
  const drawH = totalH * scaleMmToPt;
  const ox = boxX + (boxW - drawW) / 2;
  const oy = boxY + padTop + (availH - drawH) / 2;

  const activeSet = new Map<string, number>();
  buildSheet.powerMap.cabinetPowerMap.forEach((c) => {
    activeSet.set(`${c.row}:${c.col}`, c.index + 1);
  });

  const cellW = cabW * scaleMmToPt;
  const cellH = cabH * scaleMmToPt;
  let seq = 1;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(Math.max(4.5, Math.min(8, Math.min(cellW, cellH) * 0.42)));

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const key = `${r}:${c}`;
      const num = activeSet.size > 0 ? activeSet.get(key) : seq++;
      if (!num) continue;
      const x = ox + c * cellW;
      const y = oy + r * cellH;
      doc.setFillColor(245, 242, 236);
      doc.setDrawColor(22, 23, 26);
      doc.setLineWidth(0.25);
      doc.rect(x, y, cellW, cellH, "FD");
      if (cellW >= 5 && cellH >= 4) {
        doc.setTextColor(22, 23, 26);
        doc.text(String(num), x + cellW / 2, y + cellH / 2 + 1.2, { align: "center" });
      }
    }
  }

  // Outer perimeter & dimension lines
  doc.setDrawColor(184, 80, 40);
  doc.setLineWidth(0.6);
  doc.rect(ox, oy, drawW, drawH, "S");

  // Width callout top
  doc.setLineWidth(0.3);
  doc.line(ox, oy - 4, ox + drawW, oy - 4);
  doc.line(ox, oy - 6, ox, oy - 1.5);
  doc.line(ox + drawW, oy - 6, ox + drawW, oy - 1.5);
  doc.setFontSize(8);
  doc.setTextColor(22, 23, 26);
  const arcNote = curveParams ? ` (${curveParams.direction} R=${(curveParams.radiusMm / 1000).toFixed(1)}m)` : "";
  doc.text(`${Math.round(totalW).toLocaleString()} mm (${cols} × ${cabW} mm)${arcNote}`, ox + drawW / 2, oy - 5.5, {
    align: "center",
  });

  // Height callout right
  doc.line(ox + drawW + 4, oy, ox + drawW + 4, oy + drawH);
  doc.line(ox + drawW + 1.5, oy, ox + drawW + 6.5, oy);
  doc.line(ox + drawW + 1.5, oy + drawH, ox + drawW + 6.5, oy + drawH);
  doc.text(`${Math.round(totalH).toLocaleString()} mm`, ox + drawW + 7.5, oy + drawH / 2, {
    angle: 90,
    align: "center",
  });
}

export function drawElevationVectorOnPdf(
  doc: jsPDF,
  options: ElevationDrawOptions,
  margin = 14
): void {
  const { buildSheet, screenName, accuracyLabel, curveParams } = options;
  const pageW = 210;
  const contentW = pageW - margin * 2;
  const cols = buildSheet.size.cols;
  const rows = buildSheet.size.rows;
  const cabW = buildSheet.product.cabinetMm.w;
  const cabH = buildSheet.product.cabinetMm.h;
  const totalW = buildSheet.size.buildableWidthMm;
  const totalH = buildSheet.size.buildableHeightMm;

  doc.setFillColor(22, 23, 26);
  doc.rect(0, 0, pageW, 20, "F");
  doc.setTextColor(245, 242, 236);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("TO-SCALE CABINET ELEVATION DRAWING", margin, 13);

  doc.setTextColor(22, 23, 26);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(`${screenName} — ${cols} cols × ${rows} rows (${buildSheet.size.cabinetCount} cabinets)`, margin, 29);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(74, 78, 85);
  const sub = curveParams
    ? `${buildSheet.product.name} | ${curveParams.direction} R=${(curveParams.radiusMm / 1000).toFixed(2)}m | Sagitta ${Math.round(curveParams.sagittaMm)}mm | Cab angle ${curveParams.anglePerCabinetDeg.toFixed(1)} deg`
    : `${buildSheet.product.name} | Cabinet ${cabW}x${cabH} mm | Planar elevation`;
  doc.text(sub, margin, 35);

  const availW = contentW - 16;
  const availH = 145;
  const scaleMmToPt = Math.min(availW / Math.max(1, totalW), availH / Math.max(1, totalH));
  const drawH = totalH * scaleMmToPt;
  const oy = 50;

  drawElevationBoxOnPdf(doc, options, margin, 41, availW, availH + 14);

  const infoY = oy + drawH + 16;
  doc.setFontSize(8);
  doc.setTextColor(74, 78, 85);
  doc.text(`Scale 1:${Math.round(1 / (scaleMmToPt / 1)) || 1} on sheet | ${accuracyLabel}`, margin, infoY);
  doc.text(
    buildSheet.product.isTypical
      ? "Note: Cabinet tolerances and structural anchor loads start as typical — verify supplier datasheet before fabrication."
      : "Prepared from verified supplier datasheet specifications.",
    margin,
    infoY + 6
  );
}
