import * as XLSX from "xlsx";
import JSZip from "jszip";
import type { BuildSheet } from "@/lib/hardware/build";
import type { DealerProfile } from "./dealerProfile";

const FIXED_EPOCH = new Date("2026-01-01T00:00:00.000Z");

function csvEscape(v: string | number | boolean): string {
  const s = String(v);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Generates an RFC-4180 CSV Bill of Materials including quantities, spares,
 * assumed flags, accuracy status, and optional internal dealer pricing.
 */
export function buildProcurementCsv(
  buildSheet: BuildSheet,
  screenName: string,
  accuracyLabel: string
): string {
  const lines: string[] = [];
  lines.push(
    [
      "Item Key",
      "Description",
      "Quantity",
      "Unit",
      "Spec Source",
      "Assumed Rule",
      "Notes",
    ]
      .map(csvEscape)
      .join(",")
  );

  for (const item of buildSheet.bom.items) {
    lines.push(
      [
        item.key,
        item.label,
        item.quantity,
        item.unit,
        buildSheet.product.isTypical ? "Typical preset" : "Dealer catalog",
        item.assumed ? "Assumed" : "Catalog/Derived",
        item.note,
      ]
        .map(csvEscape)
        .join(",")
    );
  }

  lines.push("");
  lines.push(["Metadata", "Value"].map(csvEscape).join(","));
  lines.push(["Screen", screenName].map(csvEscape).join(","));
  lines.push(["Photo Accuracy Status", accuracyLabel].map(csvEscape).join(","));
  lines.push(
    [
      "Buildable Dimensions",
      `${buildSheet.size.buildableWidthMm} x ${buildSheet.size.buildableHeightMm} mm`,
    ]
      .map(csvEscape)
      .join(",")
  );

  if (buildSheet.cost) {
    lines.push("");
    lines.push(["Internal Dealer Pricing (Not Shared)", "Amount", "Currency"].map(csvEscape).join(","));
    lines.push([`Cabinets (${buildSheet.cost.pricingBasis})`, buildSheet.cost.cabinetsCost, buildSheet.cost.currency].map(csvEscape).join(","));
    lines.push(["Spares", buildSheet.cost.sparesCost, buildSheet.cost.currency].map(csvEscape).join(","));
    lines.push(["Controllers", buildSheet.cost.controllersCost, buildSheet.cost.currency].map(csvEscape).join(","));
    lines.push(["Structure Allowance", buildSheet.cost.structureCost, buildSheet.cost.currency].map(csvEscape).join(","));
    lines.push(["Installation", buildSheet.cost.installCost, buildSheet.cost.currency].map(csvEscape).join(","));
    lines.push(["Subtotal", buildSheet.cost.subtotalCost, buildSheet.cost.currency].map(csvEscape).join(","));
    lines.push([`Tax (${buildSheet.cost.taxRatePct}%)`, buildSheet.cost.taxAmount, buildSheet.cost.currency].map(csvEscape).join(","));
    lines.push(["Total Incl. Tax", buildSheet.cost.totalWithTax, buildSheet.cost.currency].map(csvEscape).join(","));
  }

  return lines.join("\n");
}

/**
 * Generates a multi-sheet XLSX procurement workbook (`Overview`, `BOM & Spares`,
 * `Power Circuits`, `Data Routing`, and `Internal Pricing`). Passing a constant
 * `fixedDate` yields byte-identical XLSX archives for identical inputs.
 */
export async function buildProcurementXlsxBytes(options: {
  buildSheet: BuildSheet;
  screenName: string;
  accuracyLabel: string;
  dealerProfile: DealerProfile;
  fixedDate?: Date;
}): Promise<Uint8Array> {
  const {
    buildSheet,
    screenName,
    accuracyLabel,
    dealerProfile,
    fixedDate = FIXED_EPOCH,
  } = options;

  const wb = XLSX.utils.book_new();
  wb.Props = {
    Title: `${screenName} Procurement BOM`,
    Author: dealerProfile.companyName,
    CreatedDate: fixedDate,
  };

  // 1. Overview sheet
  const overviewRows: (string | number)[][] = [
    ["Field", "Value"],
    ["Quote Number", dealerProfile.quoteNumber],
    ["Customer", dealerProfile.customerName],
    ["Dealer", dealerProfile.companyName],
    ["Screen Title", screenName],
    ["Photo Accuracy Status", accuracyLabel],
    ["Product Specs Source", buildSheet.product.isTypical ? "Typical values — verify datasheet" : "Dealer catalog"],
    ["Product", `${buildSheet.product.name} (P${buildSheet.product.pitchMm})`],
    ["Buildable Size (mm)", `${buildSheet.size.buildableWidthMm} x ${buildSheet.size.buildableHeightMm}`],
    ["Array Grid", `${buildSheet.size.cols} cols x ${buildSheet.size.rows} rows (${buildSheet.size.cabinetCount} active)`],
    ["Active Area (m2 / sq ft)", `${buildSheet.size.areaM2} m2 / ${buildSheet.size.areaSqFt} sq ft`],
    ["Resolution (px)", `${buildSheet.pixels.resolutionW} x ${buildSheet.pixels.resolutionH} (${buildSheet.pixels.megapixels} MP)`],
    ["Typical / Peak Power (kW)", `${buildSheet.power.typicalKw} kW typ / ${buildSheet.power.maxKw} kW max`],
    ["Net / Total Weight (kg)", `${buildSheet.weight.netKg} kg / ${buildSheet.weight.totalKg} kg`],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(overviewRows), "Overview");

  // 2. BOM & Spares sheet
  const bomRows: (string | number)[][] = [
    ["Item Key", "Description", "Quantity", "Unit", "Assumed", "Rule / Notes"],
    ...buildSheet.bom.items.map((item) => [
      item.key,
      item.label,
      item.quantity,
      item.unit,
      item.assumed ? "Assumed" : "Catalog/Derived",
      item.note,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bomRows), "BOM & Spares");

  // 3. Power Circuits sheet
  const powerRows: (string | number)[][] = [
    ["Circuit #", "Phase", "Cabinets", "Peak Watts", "Typical Watts", "Utilization %"],
    ...buildSheet.powerMap.circuitsSummary.map((c) => [
      c.circuitIndex,
      c.phase,
      c.cabinetCount,
      c.maxWatts,
      c.typicalWatts,
      c.utilizationPct,
    ]),
    [],
    ["3-Phase Summary", "Load Watts"],
    ["Phase R", buildSheet.powerMap.threePhase.phaseLoadsWatts.R],
    ["Phase Y", buildSheet.powerMap.threePhase.phaseLoadsWatts.Y],
    ["Phase B", buildSheet.powerMap.threePhase.phaseLoadsWatts.B],
    ["Imbalance %", buildSheet.powerMap.threePhase.imbalancePct],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(powerRows), "Power Circuits");

  // 4. Data Routing sheet
  const dataRows: (string | number)[][] = [
    ["Port #", "Cabinets", "Total Pixels", "Utilization %"],
    ...buildSheet.dataMap.portChains.map((ch) => [
      ch.portIndex,
      ch.cabinetCount,
      ch.totalPixels,
      ch.utilizationPct,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dataRows), "Data Routing");

  // 5. Internal Pricing sheet
  if (buildSheet.cost) {
    const c = buildSheet.cost;
    const priceRows: (string | number)[][] = [
      ["Component (Internal Only)", "Amount", "Currency"],
      [`LED Cabinets (${c.pricingBasis}, unit rate ${c.unitRate})`, c.cabinetsCost, c.currency],
      [`Spare Cabinets (${buildSheet.bom.spareCabinets} pcs)`, c.sparesCost, c.currency],
      ["Data Controllers", c.controllersCost, c.currency],
      ["Mounting Structure", c.structureCost, c.currency],
      ["Installation", c.installCost, c.currency],
      ["Subtotal", c.subtotalCost, c.currency],
      [`Tax (${c.taxRatePct}%)`, c.taxAmount, c.currency],
      ["Total Incl. Tax", c.totalWithTax, c.currency],
      ["Note", c.taxNote, ""],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(priceRows), "Internal Pricing");
  }

  const rawArray = XLSX.write(wb, {
    type: "array",
    bookType: "xlsx",
    Props: { CreatedDate: fixedDate },
  }) as ArrayBuffer;

  // Normalize zip entry timestamps & core.xml modified stamp for deterministic XLSX byte output
  const fixedIso = fixedDate.toISOString().replace(/\.\d{3}Z$/, "Z");
  const zip = await JSZip.loadAsync(rawArray);
  const detZip = new JSZip();
  const names = Object.keys(zip.files).sort();
  for (const name of names) {
    const file = zip.files[name];
    if (file.dir) {
      detZip.folder(name);
    } else if (name === "docProps/core.xml") {
      const xml = (await file.async("string")).replace(
        /(<dcterms:modified[^>]*>)[^<]*(<\/dcterms:modified>)/,
        `$1${fixedIso}$2`
      );
      detZip.file(name, xml, { date: fixedDate, compression: "DEFLATE" });
    } else {
      const content = await file.async("uint8array");
      detZip.file(name, content, { date: fixedDate, compression: "DEFLATE" });
    }
  }
  return detZip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
