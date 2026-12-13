import { describe, it, expect } from "vitest";
import {
  buildColumnSubdivisionAnglesDeg,
  checkColumnSilhouetteAspectMismatch,
  clampEllipseOpenness,
  computeColumnPhysicalModel,
  defaultEllipseOpennessFromPhoto,
  evaluateColumnSilhouettePoint,
  matchColumnCornersToRatio,
  snapCircumferenceToCabinets,
  snapDiameterToCabinets,
} from "../columnMath";
import { generateCylindricalMesh } from "../cylindrical";
import { buildWebGLScreenGeometry } from "@/lib/render/webgl/mesh3d";
import { computeBuild } from "@/lib/hardware/build";
import { DEFAULT_CATALOG } from "@/lib/hardware/catalog";
import type { CornerPoints } from "@/types/editor";

describe("Phase 2: Round Column Cylindrical Model", () => {
  const rectCorners: CornerPoints = {
    topLeft: { x: 400, y: 200 },
    topRight: { x: 800, y: 200 },
    bottomRight: { x: 800, y: 700 },
    bottomLeft: { x: 400, y: 700 },
  };
  // cx = 600, r = 200, y_top_center = 200, y_bottom_center = 700

  it("matches exact closed-form cylinder silhouette formula within 0.1% across openness 0..0.35", () => {
    const cx = 600;
    const r = 200;
    const yTopC = 200;
    const yBotC = 700;

    for (const k of [0, 0.12, 0.25, 0.35]) {
      const cols = 12;
      const rows = 5;
      const mesh = generateCylindricalMesh(
        rectCorners,
        45,
        8,
        undefined,
        3000,
        0,
        1600,
        900,
        26,
        "assumed",
        cols,
        rows,
        k
      );

      const { phisDeg } = buildColumnSubdivisionAnglesDeg(cols, 0);
      const stride = phisDeg.length;
      const vSegs = Math.round(mesh.vertices.length / stride) - 1;

      for (let i = 0; i < phisDeg.length; i++) {
        const phiDeg = phisDeg[i];
        const phiRad = (phiDeg * Math.PI) / 180;
        const expectedX = cx + r * Math.sin(phiRad);
        const expectedTopY = yTopC - k * r * Math.cos(phiRad);
        const expectedBotY = yBotC - k * r * Math.cos(phiRad);

        const actualTop = mesh.vertices[i];
        const actualBot = mesh.vertices[vSegs * stride + i];

        const relErrTop =
          Math.hypot(actualTop.x - expectedX, actualTop.y - expectedTopY) / (2 * r);
        const relErrBot =
          Math.hypot(actualBot.x - expectedX, actualBot.y - expectedBotY) / (2 * r);
        expect(relErrTop).toBeLessThan(0.001); // < 0.1%
        expect(relErrBot).toBeLessThan(0.001);
      }

      // Check WebGL wing vertices agree identically with closed form
      const glData = buildWebGLScreenGeometry(
        {
          type: "cylindrical",
          corners: rectCorners,
          curveIntensity: 45,
          ellipseOpenness: k,
          wrapAngleDeg: 0,
        },
        {
          photoWidth: 1600,
          photoHeight: 900,
          cols,
          rows,
          cabW: 500,
          cabH: 500,
        }
      );
      const w = glData.wings[0];
      expect(w.positions3d.length / 3).toBeGreaterThan(0);
      const { K } = w;
      for (let i = 0; i < phisDeg.length; i++) {
        const z = w.positions3d[i * 3 + 2];
        expect(z).toBeGreaterThan(100);
        const px = K.fx * (w.positions3d[i * 3] / z) + K.cx;
        const py = K.fy * (w.positions3d[i * 3 + 1] / z) + K.cy;
        const phiRad = (phisDeg[i] * Math.PI) / 180;
        expect(Math.abs(px - (cx + r * Math.sin(phiRad)))).toBeLessThan(0.05);
        expect(Math.abs(py - (yTopC - k * r * Math.cos(phiRad)))).toBeLessThan(0.05);
      }
    }
  });

  it("subdivides every angular step below 12° and lands every cabinet seam on a column vertex", () => {
    for (const cols of [4, 7, 12, 24]) {
      for (const spin of [0, 17, 45, 90, 180]) {
        const { phisDeg, cabinetSeamAnglesDeg } = buildColumnSubdivisionAnglesDeg(cols, spin);
        expect(phisDeg[0]).toBe(-90);
        expect(phisDeg[phisDeg.length - 1]).toBe(90);

        for (let i = 0; i < phisDeg.length - 1; i++) {
          const step = phisDeg[i + 1] - phisDeg[i];
          expect(step).toBeLessThan(12.01);
          expect(step).toBeGreaterThan(0);
        }

        for (const seam of cabinetSeamAnglesDeg) {
          const hit = phisDeg.some((p) => Math.abs(p - seam) < 1e-4);
          expect(hit).toBe(true);
        }
      }
    }
  });

  it("ensures spin 360° produces the exact same frame & wrapped texture coordinates modulo 1 as spin 0° and seam continuity at +/-90°", () => {
    const mesh0 = generateCylindricalMesh(rectCorners, 45, 8, undefined, 3000, 0, 1600, 900, 26, "assumed", 10, 4, 0.22);
    const mesh360 = generateCylindricalMesh(rectCorners, 45, 8, undefined, 3000, 360, 1600, 900, 26, "assumed", 10, 4, 0.22);

    expect(mesh360.vertices).toEqual(mesh0.vertices);
    for (let i = 0; i < mesh0.uvs.length; i++) {
      const mod0 = ((mesh0.uvs[i].x % 1) + 1) % 1;
      const mod360 = ((mesh360.uvs[i].x % 1) + 1) % 1;
      expect(Math.abs(mod0 - mod360)).toBeLessThan(1e-6);
      expect(mesh360.uvs[i].y).toBe(mesh0.uvs[i].y);
    }

    // Check seam continuity at phi = -90° (TL/BL) and +90° (TR/BR)
    const pTL = evaluateColumnSilhouettePoint(rectCorners, 0.22, -90, 0);
    const pTR = evaluateColumnSilhouettePoint(rectCorners, 0.22, 90, 0);
    const pBL = evaluateColumnSilhouettePoint(rectCorners, 0.22, -90, 1);
    const pBR = evaluateColumnSilhouettePoint(rectCorners, 0.22, 90, 1);
    expect(Math.hypot(pTL.x - rectCorners.topLeft.x, pTL.y - rectCorners.topLeft.y)).toBeLessThan(0.01);
    expect(Math.hypot(pTR.x - rectCorners.topRight.x, pTR.y - rectCorners.topRight.y)).toBeLessThan(0.01);
    expect(Math.hypot(pBL.x - rectCorners.bottomLeft.x, pBL.y - rectCorners.bottomLeft.y)).toBeLessThan(0.01);
    expect(Math.hypot(pBR.x - rectCorners.bottomRight.x, pBR.y - rectCorners.bottomRight.y)).toBeLessThan(0.01);
    expect(clampEllipseOpenness(0.9)).toBe(0.35);
    expect(defaultEllipseOpennessFromPhoto(rectCorners, 900)).toBeGreaterThanOrEqual(0.06);
  });

  it("computes circumference = cols * cabW, diameter = circumference / pi, angle = cabW / R, and warns > 15° on rigid cabinets only", () => {
    const rigidProduct = DEFAULT_CATALOG.find((p) => p.id === "typical-indoor-p195")!; // 500mm rigid
    const flexProduct = DEFAULT_CATALOG.find((p) => p.id === "typical-flexible-p125")!; // 320mm flexible

    const snappedByDiam = snapDiameterToCabinets(2000, rigidProduct.cabinetMm.w);
    expect(snappedByDiam.snappedCircumferenceMm).toBe(snappedByDiam.cols * rigidProduct.cabinetMm.w);

    const snappedByCirc = snapCircumferenceToCabinets(4200, rigidProduct.cabinetMm.w);
    expect(snappedByCirc.cols).toBe(8);
    expect(snappedByCirc.snappedCircumferenceMm).toBe(4000);
    expect(snappedByCirc.snappedDiameterMm).toBe(Math.round(4000 / Math.PI));

    // Rigid 8-col column: 360 / 8 = 45° > 15° -> triggers column_facet_angle_too_large warning
    const rigidSpec = computeColumnPhysicalModel(8, rigidProduct.cabinetMm.w, rigidProduct);
    expect(rigidSpec.anglePerCabinetDeg).toBeCloseTo(45, 2);
    expect(rigidSpec.exceedsFacetAngleLimit).toBe(true);

    const rigidBuild = computeBuild({
      product: rigidProduct,
      targetWidthMm: 4000,
      targetHeightMm: 2500,
      shape: "cylindrical",
    });
    expect(rigidBuild.warnings.some((w) => w.code === "column_facet_angle_too_large")).toBe(true);

    // Rigid 24-col column: 360 / 24 = 15° <= 15° -> no facet warning
    const smoothRigid = computeBuild({
      product: rigidProduct,
      targetWidthMm: 12000,
      targetHeightMm: 2500,
      shape: "cylindrical",
    });
    expect(smoothRigid.warnings.some((w) => w.code === "column_facet_angle_too_large")).toBe(false);

    // Flexible product has NO polygon facet angle limit even at small diameters
    const flexBuild = computeBuild({
      product: flexProduct,
      targetWidthMm: 2560,
      targetHeightMm: 1920,
      shape: "cylindrical",
    });
    expect(flexBuild.warnings.some((w) => w.code === "column_facet_angle_too_large")).toBe(false);
  });

  it("detects column silhouette aspect mismatch vs Diameter:Height and matches corners to Ø:H", () => {
    // Wide 1.66:1 silhouette on a Ø 1273 mm x 2250 mm tall column
    const diameterMm = Math.round(4000 / Math.PI);
    const heightMm = 2250;
    const wideCorners: CornerPoints = {
      topLeft: { x: 200, y: 200 },
      topRight: { x: 698, y: 200 },
      bottomRight: { x: 698, y: 500 },
      bottomLeft: { x: 200, y: 500 },
    };
    const mismatch = checkColumnSilhouetteAspectMismatch(wideCorners, diameterMm, heightMm);
    expect(mismatch.isOff).toBe(true);
    expect(mismatch.physicalAspect).toBeCloseTo(diameterMm / heightMm, 2);

    const matched = matchColumnCornersToRatio(wideCorners, diameterMm, heightMm, true);
    const afterMatch = checkColumnSilhouetteAspectMismatch(matched, diameterMm, heightMm);
    expect(afterMatch.isOff).toBe(false);
    expect(Math.abs(afterMatch.silhouetteAspect - afterMatch.physicalAspect)).toBeLessThan(0.01);
  });
});
