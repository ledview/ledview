import { jsPDF } from "jspdf";
import type { MediaAsset, LedScreenConfig } from "@/types/editor";
import type { BuildSheet } from "@/lib/hardware/build";
import { formatCurrencyAmount, loadUserSettings, type CurrencyCode } from "@/config/units";
import { renderSceneFrame, generateExportFileName } from "./exportEngine";

export interface DealerBranding {
  companyName: string;
  contactLine: string;
}

const DEALER_BRANDING_KEY = "ledview_dealer_branding_v1";

export function loadDealerBranding(): DealerBranding {
  if (typeof window === "undefined") {
    return { companyName: "LedView Authorized Dealer", contactLine: "" };
  }
  try {
    const raw = window.localStorage.getItem(DEALER_BRANDING_KEY);
    if (!raw) return { companyName: "LedView Authorized Dealer", contactLine: "" };
    return JSON.parse(raw) as DealerBranding;
  } catch {
    return { companyName: "LedView Authorized Dealer", contactLine: "" };
  }
}

export function saveDealerBranding(branding: DealerBranding): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEALER_BRANDING_KEY, JSON.stringify(branding));
  } catch {
    // ignore
  }
}

export interface PdfProposalOptions {
  background: MediaAsset;
  screens: LedScreenConfig[];
  buildSheet: BuildSheet;
  screenName: string;
  scaleBadge?: string;
  includePricingPage?: boolean;
  dealerBranding?: DealerBranding;
}

/**
 * Generates a 1-page A4 technical proposal PDF (with optional 2nd page for pricing).
 */
export async function exportPdfProposal(options: PdfProposalOptions): Promise<string> {
  const {
    background,
    screens,
    buildSheet,
    screenName,
    scaleBadge,
    includePricingPage = false,
    dealerBranding = loadDealerBranding(),
  } = options;

  // Render clean mockup frame to offscreen canvas
  const canvas = document.createElement("canvas");
  const maxDim = 1600;
  const scale = Math.min(1, maxDim / Math.max(background.width, background.height));
  const w = Math.max(1, Math.round(background.width * scale));
  const h = Math.max(1, Math.round(background.height * scale));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize canvas for PDF mockup render.");
  }
  ctx.scale(scale, scale);
  renderSceneFrame(ctx, background, screens, background.width, background.height);
  const mockupDataUrl = canvas.toDataURL("image/jpeg", 0.9);

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = 210;
  const margin = 14;
  const contentW = pageW - margin * 2;

  // Header
  doc.setFillColor(17, 18, 20);
  doc.rect(0, 0, pageW, 24, "F");
  doc.setTextColor(244, 243, 239);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(dealerBranding.companyName || "LEDVIEW PROPOSAL", margin, 11);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(180, 184, 190);
  const dateStr = new Date().toLocaleDateString();
  doc.text(
    dealerBranding.contactLine
      ? `${dealerBranding.contactLine}  |  ${dateStr}`
      : `Buildable LED Display Proposal  |  ${dateStr}`,
    margin,
    17.5
  );

  // Title & Scale Badge
  let y = 33;
  doc.setTextColor(17, 18, 20);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(`${screenName} — ${buildSheet.product.name}`, margin, y);

  if (scaleBadge) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(11, 114, 133);
    doc.text(scaleBadge, pageW - margin, y, { align: "right" });
  }
  y += 5;

  // Mockup image
  const imgAspect = w / h;
  const maxImgH = 95;
  let drawW = contentW;
  let drawH = drawW / imgAspect;
  if (drawH > maxImgH) {
    drawH = maxImgH;
    drawW = drawH * imgAspect;
  }
  const imgX = margin + (contentW - drawW) / 2;
  doc.setDrawColor(220, 220, 215);
  doc.rect(imgX - 0.5, y - 0.5, drawW + 1, drawH + 1);
  doc.addImage(mockupDataUrl, "JPEG", imgX, y, drawW, drawH);
  y += drawH + 9;

  // Specification Grid
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(11, 114, 133);
  doc.text("BUILDABLE HARDWARE SPECIFICATION", margin, y);
  y += 4;

  const rows: [string, string][] = [
    [
      "Product",
      `${buildSheet.product.name} (${buildSheet.product.brand}, P${buildSheet.product.pitchMm.toFixed(2)}, ${buildSheet.product.nits.toLocaleString()} nits, ${buildSheet.product.ip})`,
    ],
    [
      "Buildable Size",
      `${buildSheet.size.buildableWidthMm.toLocaleString()} × ${buildSheet.size.buildableHeightMm.toLocaleString()} mm (${buildSheet.size.cols} × ${buildSheet.size.rows} = ${buildSheet.size.cabinetCount} cabinets, ${buildSheet.size.areaM2.toFixed(2)} m²)`,
    ],
    [
      "Aspect Ratio",
      `${buildSheet.size.aspectFraction} (${buildSheet.size.aspectDecimal.toFixed(2)}:1)`,
    ],
    [
      "Resolution",
      `${buildSheet.pixels.resolutionW.toLocaleString()} × ${buildSheet.pixels.resolutionH.toLocaleString()} px (${buildSheet.pixels.megapixels} MP) — ${buildSheet.pixels.nearestStandard.relation} ${buildSheet.pixels.nearestStandard.name}`,
    ],
    [
      "Electrical Power",
      `Max ${buildSheet.power.maxKw.toFixed(2)} kW | Typical ${buildSheet.power.typicalKw.toFixed(2)} kW | ${buildSheet.power.circuits} circuit(s) @ ${buildSheet.power.mainsVoltage}V/${buildSheet.power.circuitAmps}A | ${buildSheet.power.heatBtuPerHourMax.toLocaleString()} BTU/h max`,
    ],
    [
      "Weight",
      `${buildSheet.weight.netKg.toFixed(1)} kg net | ${buildSheet.weight.totalKg.toFixed(1)} kg w/ +${buildSheet.weight.structureAllowancePct}% structure (${buildSheet.weight.kgPerM2Total} kg/m²)`,
    ],
    [
      "Data & Control",
      `${buildSheet.data.portsNeeded} Ethernet port(s) | ${buildSheet.data.controllersCount} × ${buildSheet.data.controller.name} | ${buildSheet.data.receivingCardsCount} receiving cards`,
    ],
    [
      "Viewing Distance",
      `Min ${buildSheet.viewingDistance.minMeters} m | Comfortable ${buildSheet.viewingDistance.comfortableMinMeters}–${buildSheet.viewingDistance.comfortableMaxMeters} m (${buildSheet.viewingDistance.note})`,
    ],
  ];

  doc.setFontSize(8.5);
  rows.forEach(([label, val], idx) => {
    const rowY = y + idx * 9.5;
    if (idx % 2 === 0) {
      doc.setFillColor(244, 243, 239);
      doc.rect(margin, rowY, contentW, 8.5, "F");
    }
    doc.setFont("helvetica", "bold");
    doc.setTextColor(60, 62, 66);
    doc.text(label, margin + 2.5, rowY + 5.7);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(17, 18, 20);
    doc.text(val, margin + 38, rowY + 5.7, { maxWidth: contentW - 40 });
  });

  // Footer note
  doc.setFontSize(7.5);
  doc.setTextColor(120, 122, 126);
  const typicalNote = buildSheet.product.isTypical
    ? "Hardware values marked typical — confirm final dimensions, power & weight with supplier datasheet."
    : "Prepared with LedView Studio.";
  doc.text(typicalNote, margin, 286);

  const userSettings = loadUserSettings();

  // Optional Pricing Page: Internal Dealer Pricing
  if (includePricingPage && buildSheet.cost) {
    doc.addPage();
    doc.setFillColor(17, 18, 20);
    doc.rect(0, 0, pageW, 20, "F");
    doc.setTextColor(244, 243, 239);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("PROJECT PRICING BREAKDOWN", margin, 13);

    const c = buildSheet.cost;
    const fmt = (v: number) =>
      formatCurrencyAmount(v, (c.currency || userSettings.currency) as CurrencyCode, userSettings.numberFormat);
    const priceRows: [string, string][] = [
      [`LED Cabinets (${buildSheet.size.cabinetCount} units, ${c.pricingBasis} basis)`, fmt(c.cabinetsCost)],
      [`Spare Cabinets (${buildSheet.bom.spareCabinets} pcs)`, fmt(c.sparesCost)],
      [`Controllers (${buildSheet.data.controllersCount} × ${buildSheet.data.controller.name})`, fmt(c.controllersCost)],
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
        doc.setFillColor(184, 80, 40);
        doc.rect(margin, py, contentW, 10, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
      } else {
        doc.setFillColor(idx % 2 === 0 ? 244 : 255, idx % 2 === 0 ? 243 : 255, idx % 2 === 0 ? 239 : 255);
        doc.rect(margin, py, contentW, 9, "F");
        doc.setTextColor(17, 18, 20);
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
  }

  // Calculations & Assumptions Annex (Phase 4 Transparency)
  doc.addPage();
  doc.setFillColor(17, 18, 20);
  doc.rect(0, 0, pageW, 20, "F");
  doc.setTextColor(244, 243, 239);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("ANNEX: HOW THESE NUMBERS ARE CALCULATED", margin, 13);

  const annexLines: [string, string][] = [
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
      "Data Routing & Port Chains",
      `${buildSheet.dataMap.physicalPortCount} chains (max ${buildSheet.dataMap.portPixelCapacity.toLocaleString()} px/port) -> ${buildSheet.data.controllersCount} x ${buildSheet.data.controller.name}`,
    ],
    [
      "Spares & Assumed BOM",
      `Spares = max(1, ceil(${buildSheet.size.cabinetCount} x ${buildSheet.bom.sparePct}%)) = ${buildSheet.bom.spareCabinets}; receiving cards, PSUs (if unset) and cables marked 'assumed'`,
    ],
    [
      "Viewing Distance Heuristic",
      buildSheet.viewingDistance.ruleText,
    ],
  ];

  let ay = 30;
  doc.setFontSize(9);
  annexLines.forEach(([heading, body]) => {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(22, 23, 26);
    doc.text(heading, margin, ay);
    ay += 5;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(74, 78, 85);
    const wrapped = doc.splitTextToSize(body, contentW);
    doc.text(wrapped, margin, ay);
    ay += wrapped.length * 4.5 + 5;
  });

  const fileName = generateExportFileName("pdf");
  doc.save(fileName);
  return fileName;
}
