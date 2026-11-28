import { describe, it, expect } from "vitest";
import { computeIntrinsics } from "../intrinsics";
import { projectPoint, type RotationMatrix, type Vec3 } from "../project";
import { recoverAspectFromQuad, snapCabinetLayoutToAspect } from "../aspectRecovery";
import { computeFocalFromVanishingLines } from "../vanishing";
import { solvePlanePose, solveLCornerPose } from "../planePose";
import { generateArcProjectedMesh } from "../../geometry/curved";

function makeEulerRotation(yawDeg: number, pitchDeg: number = 0): RotationMatrix {
  const cy = Math.cos((yawDeg * Math.PI) / 180);
  const sy = Math.sin((yawDeg * Math.PI) / 180);
  const cp = Math.cos((pitchDeg * Math.PI) / 180);
  const sp = Math.sin((pitchDeg * Math.PI) / 180);

  // R = Rx(pitch) * Ry(yaw) * diag(1, -1, -1)
  // For y-up wall in camera y-down space:
  const r1: Vec3 = { x: cy, y: sp * sy, z: cp * sy };
  const r2: Vec3 = { x: 0, y: -cp, z: sp };
  // r3 = r1 x r2
  const r3: Vec3 = {
    x: r1.y * r2.z - r1.z * r2.y,
    y: r1.z * r2.x - r1.x * r2.z,
    z: r1.x * r2.y - r1.y * r2.x,
  };
  return { r1, r2, r3 };
}

describe("Camera Solver v2 (Phase A - A2..A6)", () => {
  it("recovers true rectangle aspect within 3% across 4:3..3:1, yaw 0..40°, and ±1 px noise", () => {
    const cases = [
      { f: 24, W: 4000, H: 3000, yaw: 0, pitch: 8 },   // 4:3
      { f: 28, W: 5000, H: 2500, yaw: 22, pitch: 10 }, // 2:1
      { f: 35, W: 6000, H: 2000, yaw: 38, pitch: 12 }, // 3:1 strong yaw
      { f: 20, W: 4800, H: 2700, yaw: 15, pitch: -8 }, // 16:9
    ];

    // Deterministic ±1 px noise offsets
    const noiseOffsets = [
      { dx: 0.9, dy: -0.7 },
      { dx: -0.8, dy: 0.9 },
      { dx: 0.7, dy: 0.8 },
      { dx: -0.9, dy: -0.6 },
    ];

    for (const c of cases) {
      const K = computeIntrinsics(1600, 900, c.f, "exif");
      const R = makeEulerRotation(c.yaw, c.pitch);
      const t: Vec3 = { x: -c.W * 0.45, y: c.H * 0.45, z: 7500 };

      const tl = projectPoint({ x: 0, y: c.H, z: 0 }, K, R, t);
      const tr = projectPoint({ x: c.W, y: c.H, z: 0 }, K, R, t);
      const br = projectPoint({ x: c.W, y: 0, z: 0 }, K, R, t);
      const bl = projectPoint({ x: 0, y: 0, z: 0 }, K, R, t);

      const noisyCorners = {
        topLeft: { x: tl.x + noiseOffsets[0].dx, y: tl.y + noiseOffsets[0].dy },
        topRight: { x: tr.x + noiseOffsets[1].dx, y: tr.y + noiseOffsets[1].dy },
        bottomRight: { x: br.x + noiseOffsets[2].dx, y: br.y + noiseOffsets[2].dy },
        bottomLeft: { x: bl.x + noiseOffsets[3].dx, y: bl.y + noiseOffsets[3].dy },
      };

      const res = recoverAspectFromQuad(noisyCorners, K);
      const trueAspect = c.W / c.H;
      const relErr = Math.abs(res.aspect - trueAspect) / trueAspect;
      expect(relErr).toBeLessThan(0.03);

      const pose = solvePlanePose(noisyCorners, c.W, c.H, K, { useRecoveredAspect: true });
      expect(pose.reprojectionRmsPx).toBeLessThan(2.5);
    }
  });

  it("handles degenerate frontal / collinear quads without NaN (reports corner-distance aspect)", () => {
    const K = computeIntrinsics(1600, 900, 26, "assumed");
    // Exact frontal parallelogram/rectangle (no perspective convergence)
    const frontal = {
      topLeft: { x: 200, y: 200 },
      topRight: { x: 1000, y: 200 },
      bottomRight: { x: 1000, y: 600 },
      bottomLeft: { x: 200, y: 600 },
    };
    const res = recoverAspectFromQuad(frontal, K);
    expect(Number.isFinite(res.aspect)).toBe(true);
    expect(res.aspect).toBeCloseTo(2.0, 2);

    // Near-collinear degenerate quad
    const degenerate = {
      topLeft: { x: 200, y: 200 },
      topRight: { x: 800, y: 200 },
      bottomRight: { x: 800, y: 200.0001 },
      bottomLeft: { x: 200, y: 200.0001 },
    };
    const degRes = recoverAspectFromQuad(degenerate, K);
    expect(Number.isNaN(degRes.aspect)).toBe(false);
    expect(Number.isFinite(degRes.aspect)).toBe(true);
  });

  it("recovers focal length within 10% from orthogonal vanishing lines and rejects unstable inputs", () => {
    const trueFocal = 32;
    const K = computeIntrinsics(1600, 900, trueFocal, "exif");
    const R = makeEulerRotation(32, 16);
    const t: Vec3 = { x: -1800, y: 1100, z: 7200 };

    // Pair A: horizontal world edges along X (y = 0, y = 2500)
    const a1p1 = projectPoint({ x: 0, y: 2500, z: 0 }, K, R, t);
    const a1p2 = projectPoint({ x: 5000, y: 2500, z: 0 }, K, R, t);
    const a2p1 = projectPoint({ x: 0, y: 0, z: 0 }, K, R, t);
    const a2p2 = projectPoint({ x: 5000, y: 0, z: 0 }, K, R, t);

    // Pair B: vertical world edges along Y (x = 0, x = 5000) orthogonal to Pair A
    const b1p1 = projectPoint({ x: 0, y: 2500, z: 0 }, K, R, t);
    const b1p2 = projectPoint({ x: 0, y: 0, z: 0 }, K, R, t);
    const b2p1 = projectPoint({ x: 5000, y: 2500, z: 0 }, K, R, t);
    const b2p2 = projectPoint({ x: 5000, y: 0, z: 0 }, K, R, t);

    const vl = computeFocalFromVanishingLines(
      {
        pairA: [
          { p1: a1p1, p2: a1p2 },
          { p1: a2p1, p2: a2p2 },
        ],
        pairB: [
          { p1: b1p1, p2: b1p2 },
          { p1: b2p1, p2: b2p2 },
        ],
      },
      1600,
      900
    );

    expect(vl.ok).toBe(true);
    expect(vl.lensSource).toBe("vanishing_lines");
    expect(Math.abs(vl.focal35mm - trueFocal) / trueFocal).toBeLessThan(0.1);

    // Unstable test: parallel edges -> keeps 26mm assumed
    const unstable = computeFocalFromVanishingLines(
      {
        pairA: [
          { p1: { x: 100, y: 200 }, p2: { x: 500, y: 200 } },
          { p1: { x: 100, y: 400 }, p2: { x: 500, y: 400 } },
        ],
        pairB: [
          { p1: { x: 200, y: 100 }, p2: { x: 200, y: 500 } },
          { p1: { x: 400, y: 100 }, p2: { x: 400, y: 500 } },
        ],
      },
      1600,
      900
    );
    expect(unstable.ok).toBe(false);
    expect(unstable.focal35mm).toBe(26);
    expect(unstable.lensSource).toBe("assumed");
  });

  it("never prints 0.00 px on exact 4-corner fit and caps confidence at medium unless extra points exist", () => {
    const K = computeIntrinsics(1600, 900, 26, "assumed");
    const exactFrontal = {
      topLeft: { x: 300, y: 200 },
      topRight: { x: 1300, y: 200 },
      bottomRight: { x: 1300, y: 700 },
      bottomLeft: { x: 300, y: 700 },
    };

    const fourPtPose = solvePlanePose(exactFrontal, 5000, 2500, K, { useRecoveredAspect: true });
    expect(fourPtPose.formattedError).toBe("< 0.05 px (4 points define the fit)");
    expect(fourPtPose.confidence).toBe("medium");

    const verifiedPose = solvePlanePose(exactFrontal, 5000, 2500, K, {
      useRecoveredAspect: true,
      hasExtraPoints: true,
    });
    expect(verifiedPose.confidence).toBe("high");
  });

  it("solves 90° L-corner dual-plane pose accurately and reports shared spine residual", () => {
    const K = computeIntrinsics(1600, 1200, 28, "vanishing_lines");
    // Camera looking slightly diagonally & up at an exterior corner spine at (0, 0, 6000)
    // Left face extends -X_left (yaw -35°), Right face extends +X_right (yaw +55°, orthogonal!)
    const yawL = -35;
    const yawR = 55;
    const pitch = 12;

    const R_L = makeEulerRotation(yawL, pitch);
    const R_R = makeEulerRotation(yawR, pitch);

    // Choose shared origin at spineBottom = camera-space position S0:
    const spineBottomCam: Vec3 = { x: 0, y: 400, z: 6500 };
    const W_L = 3000;
    const W_R = 3000;
    const H = 2500;

    // For Left plane: BL=(0,0) -> spineBottom is at (W_L, 0)!
    // S0 = R_L * (W_L, 0, 0) + t_L => t_L = S0 - R_L.r1 * W_L
    const t_L: Vec3 = {
      x: spineBottomCam.x - R_L.r1.x * W_L,
      y: spineBottomCam.y - R_L.r1.y * W_L,
      z: spineBottomCam.z - R_L.r1.z * W_L,
    };
    // For Right plane: BL=(0,0) IS at spineBottom -> t_R = S0
    const t_R: Vec3 = { ...spineBottomCam };

    const pts = {
      topLeft: projectPoint({ x: 0, y: H, z: 0 }, K, R_L, t_L),
      spineTop: projectPoint({ x: W_L, y: H, z: 0 }, K, R_L, t_L),
      topRight: projectPoint({ x: W_R, y: H, z: 0 }, K, R_R, t_R),
      bottomRight: projectPoint({ x: W_R, y: 0, z: 0 }, K, R_R, t_R),
      spineBottom: projectPoint({ x: 0, y: 0, z: 0 }, K, R_R, t_R),
      bottomLeft: projectPoint({ x: 0, y: 0, z: 0 }, K, R_L, t_L),
    };

    const lRes = solveLCornerPose(pts, W_L + W_R, H, 0.5, K);
    expect(lRes.spineResidualPx).toBeLessThan(1.0);
    expect(lRes.reprojectionRmsPx).toBeLessThan(1.0);
    expect(Math.abs(lRes.cornerAngleDeg - 90)).toBeLessThan(3);
    expect(lRes.confidence).toBe("high");
  });

  it("keeps curved arc corners anchored on chord handles even on oblique 3:1 quads", () => {
    const obliqueChord = {
      topLeft: { x: 250, y: 240 },
      topRight: { x: 1380, y: 190 },
      bottomRight: { x: 1410, y: 610 },
      bottomLeft: { x: 220, y: 580 },
    };
    const mesh = generateArcProjectedMesh({
      corners: obliqueChord,
      cols: 12,
      rows: 5,
      cabW: 500,
      cabH: 500,
      radiusMm: 8000,
      direction: "concave",
      imageWidthPx: 1600,
      imageHeightPx: 900,
    });

    const firstRowEnd = mesh.uvs.findIndex((uv) => uv.y > 0);
    const uSegs = firstRowEnd - 1;
    const tlVert = mesh.vertices[0];
    const trVert = mesh.vertices[uSegs];

    expect(Math.hypot(tlVert.x - obliqueChord.topLeft.x, tlVert.y - obliqueChord.topLeft.y)).toBeLessThan(1.5);
    expect(Math.hypot(trVert.x - obliqueChord.topRight.x, trVert.y - obliqueChord.topRight.y)).toBeLessThan(1.5);
  });

  it("snaps cabinet layout cleanly to recovered aspect", () => {
    const snapped = snapCabinetLayoutToAspect(2.68, 5760, 960, 960);
    expect(snapped.buildableWidthMm / snapped.buildableHeightMm).toBeCloseTo(2.6667, 2);
  });
});
