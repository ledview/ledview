import { describe, it, expect } from "vitest";
import { computeArcSpec } from "../arcMath";
import { generateArcProjectedMesh } from "../curved";
import { computeIntrinsics } from "../../camera/intrinsics";

describe("Real 3D Arc Geometry & Projection (Part 3)", () => {
  it("computes closed-form chord, sagitta, and cabinet angle for R = 6 m, 10 × 500 mm cabinets within 0.1%", () => {
    const R = 6000;
    const cols = 10;
    const cabW = 500;
    const arcLen = cols * cabW; // 5000 mm

    const spec = computeArcSpec({
      arcLengthMm: arcLen,
      rows: 5,
      cabW,
      cabH: 500,
      radiusMm: R,
      direction: "concave",
    });

    const theta = arcLen / R; // 5 / 6 rad
    const expectedChord = 2 * R * Math.sin(theta / 2);
    const expectedSagitta = R * (1 - Math.cos(theta / 2));
    const expectedCabAngleDeg = ((cabW / R) * 180) / Math.PI;

    expect(Math.abs(spec.chordWidthMm - expectedChord) / expectedChord).toBeLessThan(0.001);
    expect(Math.abs(spec.sagittaMm - expectedSagitta) / expectedSagitta).toBeLessThan(0.001);
    expect(Math.abs(spec.anglePerCabinetDeg - expectedCabAngleDeg) / expectedCabAngleDeg).toBeLessThan(0.001);
  });

  it("projects deterministic 3D arc polyline with >= 4 subdivisions per cabinet column (<= 1 px repeatability)", () => {
    const corners = {
      topLeft: { x: 400, y: 200 },
      topRight: { x: 1200, y: 200 },
      bottomRight: { x: 1200, y: 600 },
      bottomLeft: { x: 400, y: 600 },
    };
    const K = computeIntrinsics(1600, 900, 26, "assumed");

    const meshA = generateArcProjectedMesh({
      corners,
      cols: 10,
      rows: 5,
      cabW: 500,
      cabH: 500,
      radiusMm: 6000,
      direction: "concave",
      intrinsics: K,
    });

    const meshB = generateArcProjectedMesh({
      corners,
      cols: 10,
      rows: 5,
      cabW: 500,
      cabH: 500,
      radiusMm: 6000,
      direction: "concave",
      intrinsics: K,
    });

    // At least 10 * 4 = 40 horizontal subdivisions (+ 1 = 41 top edge vertices)
    const firstRowEnd = meshA.uvs.findIndex((uv) => uv.y > 0);
    const uSegs = firstRowEnd - 1;
    expect(uSegs).toBeGreaterThanOrEqual(40);
    expect(uSegs).toBeLessThanOrEqual(64);

    // Deterministic repeatability within < 1 px (exact 0 px diff)
    expect(meshA.vertices.length).toBe(meshB.vertices.length);
    for (let i = 0; i < meshA.vertices.length; i++) {
      expect(Math.abs(meshA.vertices[i].x - meshB.vertices[i].x)).toBeLessThan(1);
      expect(Math.abs(meshA.vertices[i].y - meshB.vertices[i].y)).toBeLessThan(1);
    }

    // Concave top rim dips inward/downward at the center relative to the chord corners
    const midTop = meshA.vertices[Math.floor(uSegs / 2)];
    expect(midTop.y).toBeGreaterThanOrEqual(corners.topLeft.y);
  });
});
