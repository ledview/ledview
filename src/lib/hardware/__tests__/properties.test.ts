import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { computeBuild } from "../build";
import { stripCostFields } from "../distribution";
import { DEFAULT_CATALOG } from "../catalog";
import {
  ftInToMm,
  metersToMm,
  mmToFtIn,
  mmToMeters,
  sqftToSqm,
  sqmToSqft,
  formatNumberLocale,
} from "../../../config/units";

const baseProductArb = fc.constantFrom(...DEFAULT_CATALOG);

describe("Calculation Engine v2 Property Tests (fast-check)", () => {
  it("invariant: ports * portCapacity >= totalPixels and chain constraints hold", () => {
    fc.assert(
      fc.property(
        baseProductArb,
        fc.integer({ min: 1000, max: 20000 }),
        fc.integer({ min: 1000, max: 12000 }),
        fc.integer({ min: 300_000, max: 1_200_000 }),
        fc.option(fc.integer({ min: 2, max: 16 }), { nil: undefined }),
        (product, wMm, hMm, portCap, maxChain) => {
          const sheet = computeBuild({
            product,
            targetWidthMm: wMm,
            targetHeightMm: hMm,
            portPixelCapacity: portCap,
            maxCabinetsPerChain: maxChain,
          });
          expect(sheet.data.portsNeeded * sheet.data.portPixelCapacity).toBeGreaterThanOrEqual(
            sheet.pixels.totalPixels
          );
          expect(
            sheet.dataMap.physicalPortCount * sheet.dataMap.portPixelCapacity
          ).toBeGreaterThanOrEqual(sheet.pixels.totalPixels);
          expect(sheet.dataMap.cabinetDataMap.length).toBe(sheet.size.cabinetCount);

          const cabPx = product.cabinetPx.w * product.cabinetPx.h;
          for (const chain of sheet.dataMap.portChains) {
            if (cabPx <= portCap) {
              expect(chain.totalPixels).toBeLessThanOrEqual(portCap);
            }
            if (maxChain !== undefined) {
              expect(chain.cabinetCount).toBeLessThanOrEqual(maxChain);
            }
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it("invariant: circuits * circuitCapacity >= maxWatts and R/Y/B sums match total watts", () => {
    fc.assert(
      fc.property(
        baseProductArb,
        fc.integer({ min: 1000, max: 20000 }),
        fc.integer({ min: 1000, max: 12000 }),
        fc.integer({ min: 110, max: 240 }),
        fc.integer({ min: 10, max: 32 }),
        fc.double({ min: 0.7, max: 0.9, noNaN: true }),
        fc.boolean(),
        (product, wMm, hMm, volts, amps, margin, threePhase) => {
          const sheet = computeBuild({
            product,
            targetWidthMm: wMm,
            targetHeightMm: hMm,
            mainsVoltage: volts,
            circuitAmps: amps,
            designMargin: margin,
            threePhaseBalancing: threePhase,
          });
          const capWatts = volts * amps * margin;
          expect(sheet.power.circuits * capWatts).toBeGreaterThanOrEqual(sheet.power.maxWatts - 1e-6);
          expect(sheet.powerMap.physicalCircuitsCount * capWatts).toBeGreaterThanOrEqual(
            sheet.power.maxWatts - 1e-6
          );
          expect(sheet.powerMap.cabinetPowerMap.length).toBe(sheet.size.cabinetCount);

          const phaseSum =
            sheet.powerMap.threePhase.phaseLoadsWatts.R +
            sheet.powerMap.threePhase.phaseLoadsWatts.Y +
            sheet.powerMap.threePhase.phaseLoadsWatts.B;
          expect(phaseSum).toBeCloseTo(sheet.power.maxWatts, 0);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("invariant: area = cabinetCount * cabW * cabH / 1e6", () => {
    fc.assert(
      fc.property(
        baseProductArb,
        fc.integer({ min: 500, max: 25000 }),
        fc.integer({ min: 500, max: 15000 }),
        (product, wMm, hMm) => {
          const sheet = computeBuild({ product, targetWidthMm: wMm, targetHeightMm: hMm });
          const expectedM2 =
            (sheet.size.cabinetCount * product.cabinetMm.w * product.cabinetMm.h) / 1_000_000;
          expect(sheet.size.areaM2).toBeCloseTo(expectedM2, 3);
          expect(sheet.bom.spareCabinets).toBeGreaterThanOrEqual(1);
        }
      ),
      { numRuns: 80 }
    );
  });

  it("invariant: unit conversions round-trip & en-IN grouping matches Indian lakhs format", () => {
    fc.assert(
      fc.property(fc.integer({ min: 100, max: 50_000 }), (mm) => {
        expect(metersToMm(mmToMeters(mm))).toBeCloseTo(mm, 6);
        const { feet, inches } = mmToFtIn(mm);
        expect(ftInToMm(feet, inches)).toBeCloseTo(mm, 0);
      }),
      { numRuns: 100 }
    );

    fc.assert(
      fc.property(fc.double({ min: 0.5, max: 500, noNaN: true }), (m2) => {
        expect(sqftToSqm(sqmToSqft(m2))).toBeCloseTo(m2, 6);
      }),
      { numRuns: 80 }
    );

    expect(formatNumberLocale(150000, "en-IN")).toBe("1,50,000");
    expect(formatNumberLocale(150000, "en-US")).toBe("150,000");
  });

  it("invariant: custom polygons never exceed cols * rows bounding-box cabinets", () => {
    fc.assert(
      fc.property(
        baseProductArb,
        fc.integer({ min: 1500, max: 10000 }),
        fc.integer({ min: 1500, max: 8000 }),
        fc.array(
          fc.record({
            fx: fc.double({ min: 0, max: 1, noNaN: true }),
            fy: fc.double({ min: 0, max: 1, noNaN: true }),
          }),
          { minLength: 3, maxLength: 8 }
        ),
        (product, wMm, hMm, pts) => {
          const polygonMm = pts.map((p) => ({ x: p.fx * wMm, y: p.fy * hMm }));
          const sheet = computeBuild({
            product,
            targetWidthMm: wMm,
            targetHeightMm: hMm,
            shape: "custom",
            polygonMm,
          });
          expect(sheet.size.cabinetCount).toBeGreaterThanOrEqual(1);
          expect(sheet.size.cabinetCount).toBeLessThanOrEqual(sheet.size.cols * sheet.size.rows);
        }
      ),
      { numRuns: 80 }
    );
  });

  it("invariant: brightness scaling scales typical watts cleanly & stripCostFields omits cost", () => {
    const product = { ...DEFAULT_CATALOG[3], pricePerCabinet: 45000 };
    const low = computeBuild({
      product,
      targetWidthMm: 4000,
      targetHeightMm: 3000,
      operatingBrightnessPct: 50,
      pricingBasis: "cabinet",
      taxRatePct: 18,
    });
    const high = computeBuild({
      product,
      targetWidthMm: 4000,
      targetHeightMm: 3000,
      operatingBrightnessPct: 120,
      pricingBasis: "cabinet",
      taxRatePct: 18,
    });
    expect(low.power.typicalWatts).toBeLessThan(high.power.typicalWatts);
    expect(low.cost?.totalWithTax).toBeGreaterThan(0);

    const sanitized = JSON.stringify(stripCostFields(low));
    expect(sanitized).not.toContain("totalWithTax");
    expect(sanitized).not.toContain("pricePerCabinet");
    expect(sanitized).not.toContain("taxAmount");
    expect(sanitized).not.toContain('"cost"');
  });
});
