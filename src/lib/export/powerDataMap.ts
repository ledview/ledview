import type { jsPDF } from "jspdf";
import type { BuildSheet } from "@/lib/hardware/build";

const PALETTE: [number, number, number][] = [
  [217, 119, 6],
  [31, 122, 82],
  [37, 99, 235],
  [184, 80, 40],
  [124, 58, 237],
  [13, 148, 136],
  [180, 83, 9],
  [79, 70, 229],
];

function drawSectionHeader(doc: jsPDF, title: string, margin: number): void {
  const pageW = 210;
  doc.setFillColor(22, 23, 26);
  doc.rect(0, 0, pageW, 20, "F");
  doc.setTextColor(245, 242, 236);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(title, margin, 13);
}

/**
 * Draws the electrical circuit map (cabinets colored by circuit + phase label)
 * and circuit summary table + 3-phase R/Y/B balance table on a jsPDF page.
 */
export function drawPowerMapPageOnPdf(
  doc: jsPDF,
  buildSheet: BuildSheet,
  screenName: string,
  margin = 14
): void {
  const pageW = 210;
  const contentW = pageW - margin * 2;
  drawSectionHeader(doc, `POWER DISTRIBUTION MAP — ${screenName}`, margin);

  const cols = buildSheet.size.cols;
  const rows = buildSheet.size.rows;
  const powerLookup = new Map(
    buildSheet.powerMap.cabinetPowerMap.map((c) => [`${c.row}:${c.col}`, c])
  );

  const gridMaxW = contentW;
  const gridMaxH = 95;
  const aspect = buildSheet.size.buildableWidthMm / Math.max(1, buildSheet.size.buildableHeightMm);
  let drawW = gridMaxW;
  let drawH = drawW / aspect;
  if (drawH > gridMaxH) {
    drawH = gridMaxH;
    drawW = drawH * aspect;
  }
  const ox = margin + (gridMaxW - drawW) / 2;
  const oy = 30;
  const cellW = drawW / cols;
  const cellH = drawH / rows;

  doc.setFontSize(7.5);
  doc.setTextColor(74, 78, 85);
  doc.text(
    `Cabinets labeled C{circuit}-{phase} (max ${buildSheet.powerMap.circuitCapacityWatts} W/circuit at ${buildSheet.power.mainsVoltage}V / ${buildSheet.power.circuitAmps}A)`,
    margin,
    26
  );

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const assign = powerLookup.get(`${r}:${c}`);
      if (!assign) continue;
      const rgb = PALETTE[(assign.circuitIndex - 1) % PALETTE.length];
      const x = ox + c * cellW;
      const y = oy + r * cellH;
      doc.setFillColor(rgb[0], rgb[1], rgb[2]);
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(0.3);
      doc.rect(x, y, cellW, cellH, "FD");
      if (cellW >= 6 && cellH >= 5) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(Math.max(4.5, Math.min(7.5, Math.min(cellW, cellH) * 0.35)));
        doc.setTextColor(255, 255, 255);
        doc.text(`C${assign.circuitIndex}${assign.phase}`, x + cellW / 2, y + cellH / 2 + 1.2, {
          align: "center",
        });
      }
    }
  }

  let ty = oy + drawH + 10;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(22, 23, 26);
  doc.text(
    `Circuit Schedule (${buildSheet.powerMap.physicalCircuitsCount} circuits) · Phase Imbalance: ${buildSheet.powerMap.threePhase.imbalancePct}%`,
    margin,
    ty
  );
  ty += 4;

  // Table header
  doc.setFillColor(234, 229, 219);
  doc.rect(margin, ty, contentW, 7, "F");
  doc.setFontSize(8);
  doc.text("Circuit", margin + 2, ty + 4.8);
  doc.text("Phase", margin + 30, ty + 4.8);
  doc.text("Cabinets", margin + 55, ty + 4.8);
  doc.text("Peak Load", margin + 88, ty + 4.8);
  doc.text("Typ Load", margin + 122, ty + 4.8);
  doc.text("Utilization", margin + 155, ty + 4.8);
  ty += 7;

  doc.setFont("helvetica", "normal");
  const maxRowsToShow = Math.min(14, buildSheet.powerMap.circuitsSummary.length);
  for (let i = 0; i < maxRowsToShow; i++) {
    const cr = buildSheet.powerMap.circuitsSummary[i];
    if (i % 2 === 1) {
      doc.setFillColor(245, 242, 236);
      doc.rect(margin, ty, contentW, 6.5, "F");
    }
    doc.setTextColor(22, 23, 26);
    doc.text(`Circuit ${cr.circuitIndex}`, margin + 2, ty + 4.5);
    doc.text(cr.phase, margin + 30, ty + 4.5);
    doc.text(`${cr.cabinetCount}`, margin + 55, ty + 4.5);
    doc.text(`${cr.maxWatts} W`, margin + 88, ty + 4.5);
    doc.text(`${cr.typicalWatts} W`, margin + 122, ty + 4.5);
    doc.text(`${cr.utilizationPct}%`, margin + 155, ty + 4.5);
    ty += 6.5;
  }

  if (buildSheet.powerMap.circuitsSummary.length > maxRowsToShow) {
    doc.setFontSize(7.5);
    doc.setTextColor(74, 78, 85);
    doc.text(
      `...and ${buildSheet.powerMap.circuitsSummary.length - maxRowsToShow} additional circuits (complete schedule included in XLSX export).`,
      margin,
      ty + 5
    );
  }
}

/**
 * Draws the data port chain map (cabinets colored by Ethernet port + chain sequence)
 * and port routing summary table on a jsPDF page.
 */
export function drawDataMapPageOnPdf(
  doc: jsPDF,
  buildSheet: BuildSheet,
  screenName: string,
  margin = 14
): void {
  const pageW = 210;
  const contentW = pageW - margin * 2;
  drawSectionHeader(doc, `DATA ROUTING MAP — ${screenName}`, margin);

  const cols = buildSheet.size.cols;
  const rows = buildSheet.size.rows;
  const dataLookup = new Map(
    buildSheet.dataMap.cabinetDataMap.map((c) => [`${c.row}:${c.col}`, c])
  );

  const gridMaxW = contentW;
  const gridMaxH = 95;
  const aspect = buildSheet.size.buildableWidthMm / Math.max(1, buildSheet.size.buildableHeightMm);
  let drawW = gridMaxW;
  let drawH = drawW / aspect;
  if (drawH > gridMaxH) {
    drawH = gridMaxH;
    drawW = drawH * aspect;
  }
  const ox = margin + (gridMaxW - drawW) / 2;
  const oy = 30;
  const cellW = drawW / cols;
  const cellH = drawH / rows;

  doc.setFontSize(7.5);
  doc.setTextColor(74, 78, 85);
  doc.text(
    `Cabinets labeled P{port}.{order} (${buildSheet.dataMap.portPixelCapacity} px/port cap · ${buildSheet.data.controllersCount} × ${buildSheet.data.controller.name})`,
    margin,
    26
  );

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const assign = dataLookup.get(`${r}:${c}`);
      if (!assign) continue;
      const rgb = PALETTE[(assign.portIndex - 1) % PALETTE.length];
      const x = ox + c * cellW;
      const y = oy + r * cellH;
      doc.setFillColor(rgb[0], rgb[1], rgb[2]);
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(0.3);
      doc.rect(x, y, cellW, cellH, "FD");
      if (cellW >= 6 && cellH >= 5) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(Math.max(4.5, Math.min(7.5, Math.min(cellW, cellH) * 0.34)));
        doc.setTextColor(255, 255, 255);
        doc.text(`P${assign.portIndex}.${assign.chainOrder}`, x + cellW / 2, y + cellH / 2 + 1.2, {
          align: "center",
        });
      }
    }
  }

  let ty = oy + drawH + 10;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(22, 23, 26);
  doc.text(
    `Data Port Schedule (${buildSheet.dataMap.physicalPortCount} ports · ${buildSheet.data.receivingCardsCount} receiving cards)`,
    margin,
    ty
  );
  ty += 4;

  doc.setFillColor(234, 229, 219);
  doc.rect(margin, ty, contentW, 7, "F");
  doc.setFontSize(8);
  doc.text("Port", margin + 2, ty + 4.8);
  doc.text("Cabinets", margin + 35, ty + 4.8);
  doc.text("Pixels Routed", margin + 75, ty + 4.8);
  doc.text("Capacity Used", margin + 135, ty + 4.8);
  ty += 7;

  doc.setFont("helvetica", "normal");
  const maxRowsToShow = Math.min(15, buildSheet.dataMap.portChains.length);
  for (let i = 0; i < maxRowsToShow; i++) {
    const ch = buildSheet.dataMap.portChains[i];
    if (i % 2 === 1) {
      doc.setFillColor(245, 242, 236);
      doc.rect(margin, ty, contentW, 6.5, "F");
    }
    doc.setTextColor(22, 23, 26);
    doc.text(`Port ${ch.portIndex}`, margin + 2, ty + 4.5);
    doc.text(`${ch.cabinetCount} cabinets`, margin + 35, ty + 4.5);
    doc.text(`${ch.totalPixels} px`, margin + 75, ty + 4.5);
    doc.text(`${ch.utilizationPct}%`, margin + 135, ty + 4.5);
    ty += 6.5;
  }
}
