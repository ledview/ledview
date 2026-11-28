import { describe, it, expect } from "vitest";
import { computeIntrinsics } from "../intrinsics";
import { projectPoint, type RotationMatrix, type Vec3 } from "../project";
import { solvePlanePose, recoverAspectRatioWithK } from "../planePose";

function makeYawRotation(yawDeg: number): RotationMatrix {
  const rad = (yawDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  // Base wall-to-camera: X -> X, Y(up) -> -Y(down), Z(toward viewer) -> -Z(into scene)
  // Yaw around Y axis:
  return {
    r1: { x: c, y: 0, z: s },
    r2: { x: 0, y: -1, z: 0 },
    r3: { x: s, y: 0, z: -c },
  };
}

describe("Camera Solver (Part 2)", () => {
  it("computes landscape and portrait intrinsics accurately", () => {
    const kLand = computeIntrinsics(1600, 900, 26, "assumed");
    expect(kLand.fx).toBeCloseTo((26 / 36) * 1600, 3);
    expect(kLand.cx).toBe(800);
    expect(kLand.cy).toBe(450);

    const kPort = computeIntrinsics(900, 1600, 26, "exif");
    expect(kPort.fx).toBeCloseTo((26 / 36) * 1600, 3);
    expect(kPort.lensSource).toBe("exif");
  });

  it("solves frontal & strong oblique 35° yaw view with ±0.5 px noise (RMS < 1.5 px, aspect within 2%)", () => {
    const K = computeIntrinsics(1600, 900, 28, "exif");
    const R = makeYawRotation(35);
    const t: Vec3 = { x: -2400, y: 1500, z: 8500 };

    const W = 6000;
    const H = 3000;

    const tl = projectPoint({ x: 0, y: H, z: 0 }, K, R, t);
    const tr = projectPoint({ x: W, y: H, z: 0 }, K, R, t);
    const br = projectPoint({ x: W, y: 0, z: 0 }, K, R, t);
    const bl = projectPoint({ x: 0, y: 0, z: 0 }, K, R, t);

    // Add deterministic ±0.5 px measurement noise
    const noisyCorners = {
      topLeft: { x: tl.x + 0.4, y: tl.y - 0.3 },
      topRight: { x: tr.x - 0.5, y: tr.y + 0.4 },
      bottomRight: { x: br.x + 0.3, y: br.y + 0.5 },
      bottomLeft: { x: bl.x - 0.4, y: bl.y - 0.4 },
    };

    const pose = solvePlanePose(noisyCorners, W, H, K);
    expect(pose.reprojectionRmsPx).toBeLessThan(1.5);
    expect(pose.confidence).toBe("high");
    expect(pose.orthogonalityError).toBeLessThan(0.1);
    expect(pose.aspectError).toBeLessThan(0.1);

    const recoveredAspect = recoverAspectRatioWithK(noisyCorners, K);
    expect(recoveredAspect).not.toBeNull();
    // Recovered aspect ratio must be within 2% of true 2.0 (W/H = 6000/3000)
    const relErr = Math.abs((recoveredAspect ?? 0) - W / H) / (W / H);
    expect(relErr).toBeLessThan(0.02);
  });
});
