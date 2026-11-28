import { describe, it, expect } from "vitest";
import { computeBuild, computeBuildSafe, BuildValidationError } from "../build";
import {
  DEFAULT_CATALOG,
  derivePitchMm,
  exportCatalogToCsv,
  importCatalogFromCsv,
  exportCatalogToJson,
  importCatalogFromJson,
} from "../catalog";

describe("Hardware Build Calculation Engine (Part A)", () => {
  it("computes 12x12 cabinets of 600x337.5mm (640x360px) as true 8K, 29.16 m2, and 52 data ports", () => {
    const product = DEFAULT_CATALOG.find((p) => p.id === "typical-indoor-p094")!;
    expect(product).toBeDefined();
    expect(derivePitchMm(product.cabinetMm, product.cabinetPx)).toBeCloseTo(0.9375, 4);

    const sheet = computeBuild({
      product,
      targetWidthMm: 7200,
      targetHeightMm: 4050,
      cols: 12,
      rows: 12,
    });

    expect(sheet.size.buildableWidthMm).toBe(7200);
    expect(sheet.size.buildableHeightMm).toBe(4050);
    expect(sheet.pixels.resolutionW).toBe(7680);
    expect(sheet.pixels.resolutionH).toBe(4320);
    expect(sheet.pixels.nearestStandard.name).toBe("8K UHD");
    expect(sheet.pixels.nearestStandard.relation).toBe("equal");
    expect(sheet.size.cabinetCount).toBe(144);
    expect(sheet.size.areaM2).toBeCloseTo(29.16, 4);
    // 7680 * 4320 = 33,177,600 / 650,000 = 51.042 -> ceil = 52 ports
    expect(sheet.data.portsNeeded).toBe(52);
  });

  it("computes 8x5 cabinets of 500x500mm (200px, 7.5kg, 170W) -> 4000x2500mm, 1600x1000px, 40 cabs, 10 m2, 6.8kW, 3 circuits, 300kg net", () => {
    const product = DEFAULT_CATALOG.find((p) => p.id === "typical-indoor-p25")!;
    expect(product).toBeDefined();

    const sheet = computeBuild({
      product,
      targetWidthMm: 4000,
      targetHeightMm: 2500,
      cols: 8,
      rows: 5,
      mainsVoltage: 230,
      circuitAmps: 16,
      designMargin: 0.8,
      structureAllowancePct: 10,
    });

    expect(sheet.size.buildableWidthMm).toBe(4000);
    expect(sheet.size.buildableHeightMm).toBe(2500);
    expect(sheet.pixels.resolutionW).toBe(1600);
    expect(sheet.pixels.resolutionH).toBe(1000);
    expect(sheet.size.cabinetCount).toBe(40);
    expect(sheet.size.areaM2).toBe(10);
    expect(sheet.power.maxKw).toBeCloseTo(6.8, 3);
    expect(sheet.power.circuits).toBe(3);
    expect(sheet.weight.netKg).toBe(300);
    expect(sheet.weight.totalKg).toBe(330);
  });

  it("snaps requested 5000x1800mm on 600x337.5 product to 8x5 cabinets (4800x1687.5mm, diff -200mm and -112.5mm)", () => {
    const product = DEFAULT_CATALOG.find((p) => p.id === "typical-indoor-p094")!;
    const sheet = computeBuild({
      product,
      targetWidthMm: 5000,
      targetHeightMm: 1800,
    });

    expect(sheet.size.cols).toBe(8);
    expect(sheet.size.rows).toBe(5);
    expect(sheet.size.buildableWidthMm).toBe(4800);
    expect(sheet.size.buildableHeightMm).toBe(1687.5);
    expect(sheet.size.diffWidthMm).toBe(-200);
    expect(sheet.size.diffHeightMm).toBe(-112.5);
  });

  it("counts custom polygon cabinets by cell-polygon intersection and computes pixels/ports from counted cabinets", () => {
    const product = DEFAULT_CATALOG.find((p) => p.id === "typical-indoor-p25")!;
    // Triangle spanning 2000 x 2000 mm (4x4 = 16 grid cells, diagonal triangle hits fewer than 16)
    const sheet = computeBuild({
      product,
      targetWidthMm: 2000,
      targetHeightMm: 2000,
      shape: "custom",
      polygonMm: [
        { x: 0, y: 2000 },
        { x: 1000, y: 0 },
        { x: 2000, y: 2000 },
      ],
    });

    expect(sheet.size.cols).toBe(4);
    expect(sheet.size.rows).toBe(4);
    expect(sheet.size.cabinetCount).toBeLessThan(16);
    expect(sheet.size.cabinetCount).toBeGreaterThanOrEqual(10);
    expect(sheet.pixels.totalPixels).toBe(
      sheet.size.cabinetCount * product.cabinetPx.w * product.cabinetPx.h
    );
  });

  it("rejects NaN, 0, negative sizes, and 0V with BuildValidationError (no infinite loop)", () => {
    const product = DEFAULT_CATALOG.find((p) => p.id === "typical-indoor-p195")!;
    const rNaN = computeBuildSafe({ product, targetWidthMm: NaN, targetHeightMm: 2000 });
    expect(rNaN.ok).toBe(false);
    if (!rNaN.ok) expect(rNaN.error).toBeInstanceOf(BuildValidationError);

    const rZero = computeBuildSafe({ product, targetWidthMm: 0, targetHeightMm: 2000 });
    expect(rZero.ok).toBe(false);

    const rNeg = computeBuildSafe({ product, targetWidthMm: -4000, targetHeightMm: 2000 });
    expect(rNeg.ok).toBe(false);

    const rZeroV = computeBuildSafe({
      product,
      targetWidthMm: 4000,
      targetHeightMm: 2000,
      mainsVoltage: 0,
    });
    expect(rZeroV.ok).toBe(false);
  });

  it("offers nearest 16:9 build using 600x337.5mm product when within 3% of 16:9", () => {
    const product = DEFAULT_CATALOG.find((p) => p.id === "typical-indoor-p195")!;
    const sheet = computeBuild({
      product,
      targetWidthMm: 4800,
      targetHeightMm: 2700,
    });
    expect(sheet.nearest169Option).toBeDefined();
    expect(sheet.nearest169Option?.cols).toBe(8);
    expect(sheet.nearest169Option?.rows).toBe(8);
    expect(sheet.nearest169Option?.resolutionW).toBe(5120);
    expect(sheet.nearest169Option?.resolutionH).toBe(2880);
  });

  it("warns on under-bright indoor product in direct sun, non-IP65 outdoor, and aspect mismatch", () => {
    const indoorP25 = DEFAULT_CATALOG.find((p) => p.id === "typical-indoor-p25")!;
    const sheet = computeBuild({
      product: indoorP25,
      targetWidthMm: 4000,
      targetHeightMm: 2000,
      lightingEnv: "direct_sun",
      contentAspect: 16 / 9,
      statedViewingDistanceM: 1.5,
      shape: "curved",
      drawnCurveRadiusM: 1.2,
    });

    const codes = sheet.warnings.map((w) => w.code);
    expect(codes).toContain("insufficient_nits");
    expect(codes).toContain("non_ip65_outdoor");
    expect(codes).toContain("content_aspect_letterbox");
    expect(codes).toContain("pitch_too_coarse");
    expect(codes).toContain("curve_radius_tight");
  });

  it("exports and imports catalog JSON and CSV round-trip", () => {
    const json = exportCatalogToJson(DEFAULT_CATALOG);
    const fromJson = importCatalogFromJson(json);
    expect(fromJson.length).toBe(DEFAULT_CATALOG.length);
    expect(fromJson[0].pitchMm).toBeCloseTo(DEFAULT_CATALOG[0].pitchMm, 4);

    const csv = exportCatalogToCsv(DEFAULT_CATALOG);
    const fromCsv = importCatalogFromCsv(csv);
    expect(fromCsv.length).toBe(DEFAULT_CATALOG.length);
    expect(fromCsv[3].ip).toBe("IP65");
  });
});
