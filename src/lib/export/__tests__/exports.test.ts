import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import { DEFAULT_CATALOG } from "@/lib/hardware/catalog";
import { computeBuild } from "@/lib/hardware/build";
import { DEFAULT_DEALER_PROFILE } from "../dealerProfile";
import { buildElevationSvg, buildElevationDxf } from "../cadElevation";
import { buildProcurementCsv, buildProcurementXlsxBytes } from "../procurementSheet";
import { buildContentPackZipBytes, buildDesignerBriefText } from "../contentPackZip";
import { buildPdfProposalBytes, DETERMINISTIC_EXPORT_DATE } from "../pdfProposal";

const TEST_SHEET = computeBuild({
  product: { ...DEFAULT_CATALOG[4], pricePerCabinet: 25000 }, // Outdoor P4 (960x960mm, 240x240px)
  targetWidthMm: 7680,
  targetHeightMm: 2880,
  cols: 8,
  rows: 3,
  taxRatePct: 18,
  currency: "INR",
});

const TINY_PNG = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0,
  0, 0, 31, 21, 196, 137, 0, 0, 0, 11, 73, 68, 65, 84, 120, 156, 99, 96, 0, 2, 0, 0, 5, 0, 1, 13,
  10, 45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
]);

describe("Phase 5 Signature Exports & Determinism", () => {
  it("builds deterministic Summary, Detailed, and Technical PDFs with Options Comparison & Annex", () => {
    const compareSheet = computeBuild({
      product: DEFAULT_CATALOG[3],
      targetWidthMm: 7680,
      targetHeightMm: 2880,
    });

    const opts = {
      template: "technical" as const,
      buildSheet: TEST_SHEET,
      screenName: "Commercial Facade",
      accuracyLabel: "Photo accuracy: Good (Reference)",
      isIndicative: false,
      includePricingPage: true,
      dealerBranding: DEFAULT_DEALER_PROFILE,
      comparisonOptions: [
        { tierLabel: "Good" as const, sheet: TEST_SHEET },
        { tierLabel: "Better" as const, sheet: compareSheet },
      ],
      curveParams: {
        direction: "concave" as const,
        radiusMm: 6000,
        sagittaMm: 1200,
        centralAngleDeg: 73.3,
        anglePerCabinetDeg: 9.1,
      },
      fixedDate: DETERMINISTIC_EXPORT_DATE,
    };

    const a = buildPdfProposalBytes(opts);
    const b = buildPdfProposalBytes(opts);
    expect(a.byteLength).toBeGreaterThan(2000);
    expect(Buffer.compare(Buffer.from(a), Buffer.from(b))).toBe(0);

    const pdfAscii = Buffer.from(a).toString("latin1");
    expect(pdfAscii.startsWith("%PDF-")).toBe(true);
    expect(pdfAscii).toContain("TO-SCALE CABINET ELEVATION DRAWING");
    expect(pdfAscii).toContain("POWER DISTRIBUTION MAP");
    expect(pdfAscii).toContain("DATA ROUTING MAP");
    expect(pdfAscii).toContain("PRODUCT OPTIONS COMPARISON");
    expect(pdfAscii).toContain("PROJECT PRICING BREAKDOWN");
    expect(pdfAscii).toContain("HOW THESE NUMBERS ARE CALCULATED");

    const summary = buildPdfProposalBytes({ ...opts, template: "summary", includePricingPage: false });
    expect(summary.byteLength).toBeLessThan(a.byteLength);
  });

  it("builds valid and deterministic Elevation SVG and DXF CAD drawings", () => {
    const drawOpts = {
      buildSheet: TEST_SHEET,
      screenName: "Facade Screen",
      accuracyLabel: "Photo accuracy: Good",
    };
    const svg1 = buildElevationSvg(drawOpts);
    const svg2 = buildElevationSvg(drawOpts);
    expect(svg1).toBe(svg2);
    expect(svg1).toContain("<svg");
    expect(svg1).toContain("Photo accuracy: Good");
    expect(svg1).toContain("7680 mm width");
    expect(svg1).toContain("2880 mm height");
    expect(svg1).toContain(">24</text>");

    const dxf1 = buildElevationDxf(drawOpts);
    const dxf2 = buildElevationDxf(drawOpts);
    expect(dxf1).toBe(dxf2);
    expect(dxf1).toContain("SECTION");
    expect(dxf1).toContain("Photo accuracy: Good");
    expect(dxf1).toContain("ENTITIES");
    expect(dxf1).toContain("LINE");
    expect(dxf1).toContain("CABINETS");
    expect(dxf1.trim().endsWith("EOF")).toBe(true);
  });

  it("builds valid and deterministic Procurement XLSX and CSV BOM workbooks", async () => {
    const csv = buildProcurementCsv(TEST_SHEET, "Facade Screen", "Photo accuracy: Good");
    expect(csv).toContain("Photo accuracy: Good");
    expect(csv).toContain("spare_cabinets");
    expect(csv).toContain("Assumed");
    expect(csv).toContain("Total Incl. Tax");

    const x1 = await buildProcurementXlsxBytes({
      buildSheet: TEST_SHEET,
      screenName: "Facade Screen",
      accuracyLabel: "Photo accuracy: Good",
      dealerProfile: DEFAULT_DEALER_PROFILE,
      fixedDate: DETERMINISTIC_EXPORT_DATE,
    });
    const x2 = await buildProcurementXlsxBytes({
      buildSheet: TEST_SHEET,
      screenName: "Facade Screen",
      accuracyLabel: "Photo accuracy: Good",
      dealerProfile: DEFAULT_DEALER_PROFILE,
      fixedDate: DETERMINISTIC_EXPORT_DATE,
    });
    expect(Buffer.compare(Buffer.from(x1), Buffer.from(x2))).toBe(0);

    const wb = XLSX.read(x1, { type: "array" });
    expect(wb.SheetNames).toContain("Overview");
    expect(JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets["Overview"]))).toContain(
      "Photo accuracy: Good"
    );
    expect(wb.SheetNames).toContain("BOM & Spares");
    expect(wb.SheetNames).toContain("Power Circuits");
    expect(wb.SheetNames).toContain("Data Routing");
    expect(wb.SheetNames).toContain("Internal Pricing");
  });

  it("builds deterministic Content Template Pack ZIP with exact brief & media files", async () => {
    const zipArgs = {
      buildSheet: TEST_SHEET,
      screenName: "Facade Screen",
      accuracyLabel: "Photo accuracy: Good",
      wallTemplatePngBytes: TINY_PNG,
      dayPngBytes: TINY_PNG,
      nightPngBytes: TINY_PNG,
      beforeAfterPngBytes: TINY_PNG,
      fixedDate: DETERMINISTIC_EXPORT_DATE,
    };

    const z1 = await buildContentPackZipBytes(zipArgs);
    const z2 = await buildContentPackZipBytes(zipArgs);
    expect(Buffer.compare(Buffer.from(z1), Buffer.from(z2))).toBe(0);

    const parsed = await JSZip.loadAsync(z1);
    const files = Object.keys(parsed.files);
    expect(files).toContain("wall-template-1920x720px.png");
    expect(files).toContain("DESIGNER_BRIEF.txt");
    expect(files).toContain("mockup-day.png");
    expect(files).toContain("mockup-night.png");
    expect(files).toContain("before-after-comparison.png");

    const brief = await parsed.files["DESIGNER_BRIEF.txt"].async("text");
    expect(brief).toContain("Photo accuracy: Good");
    expect(brief).toContain("1920 px");
    expect(brief).toContain("720 px");
    expect(buildDesignerBriefText(TEST_SHEET, "Facade Screen", "Good")).toContain("30 fps or 60 fps");
  });
});
