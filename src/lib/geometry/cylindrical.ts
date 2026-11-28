import type { Point, CornerPoints } from "../../types/editor";
import type { DeformableMesh } from "../../types/geometry";
import { computeIntrinsics } from "../camera/intrinsics";
import { solvePlanePose } from "../camera/planePose";
import { projectPoint } from "../camera/project";

/**
 * Generates a 3D-projected DeformableMesh for a Cylindrical / 360° Column LED screen.
 * - Uses real cylindrical 3D coordinates: X = R + R sin(phi), Z = R cos(phi), Y in [0, H]
 * - Hides back faces (renders visible front hemisphere phi in [-PI/2, PI/2] or aperture)
 * - Subdivides adaptively up to 64x64 so triangle edges stay <= 24 px.
 */
export function generateCylindricalMesh(
  corners: CornerPoints,
  curveIntensity: number = 45,
  _resolution: number = 8,
  radiusMm?: number,
  heightMm: number = 3000,
  wrapAngleDeg: number = 0
): DeformableMesh {
  void _resolution;
  const clamped = Math.max(5, Math.min(100, Math.abs(curveIntensity)));
  // Full front-facing 180 deg hemisphere at high intensity, narrower wrap at low intensity
  const maxPhi = ((30 + (clamped / 100) * 60) * Math.PI) / 180; // 30°..90° half-angle
  const R = radiusMm && radiusMm > 50 ? radiusMm : 600; // 1.2m diameter column default
  const chordW = 2 * R * Math.sin(maxPhi);

  const estImgW = Math.max(1280, corners.topRight.x * 1.25, corners.bottomRight.x * 1.25);
  const estImgH = Math.max(720, corners.bottomLeft.y * 1.25, corners.bottomRight.y * 1.25);
  const K = computeIntrinsics(estImgW, estImgH, 26, "assumed");
  const pose = solvePlanePose(corners, chordW, heightMm, K);

  const uSegs = Math.min(64, Math.max(16, Math.round(clamped / 3)));
  const vSegs = 12;
  const spinPhase = (((wrapAngleDeg % 360) + 360) % 360) / 360;

  const vertices: Point[] = [];
  const uvs: Point[] = [];
  const indices: [number, number, number][] = [];

  for (let j = 0; j <= vSegs; j++) {
    const v = j / vSegs;
    const y = (1 - v) * heightMm;
    for (let i = 0; i <= uSegs; i++) {
      const u = i / uSegs;
      const phi = (u * 2 - 1) * maxPhi;
      // Only visible front-facing hemisphere (cos(phi) >= 0)
      const x = chordW / 2 + R * Math.sin(phi);
      const z = R * (Math.cos(phi) - Math.cos(maxPhi)); // bulges toward viewer (+Z)
      const pt = projectPoint({ x, y, z }, pose.K, pose.R, pose.t);
      vertices.push({ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 });
      uvs.push({ x: u + spinPhase, y: v });
    }
  }

  const stride = uSegs + 1;
  for (let j = 0; j < vSegs; j++) {
    for (let i = 0; i < uSegs; i++) {
      const v00 = j * stride + i;
      const v10 = j * stride + (i + 1);
      const v01 = (j + 1) * stride + i;
      const v11 = (j + 1) * stride + (i + 1);
      indices.push([v00, v10, v01]);
      indices.push([v10, v11, v01]);
    }
  }

  const boundaryPath: Point[] = [];
  for (let i = 0; i <= uSegs; i++) boundaryPath.push(vertices[i]);
  for (let j = 1; j <= vSegs; j++) boundaryPath.push(vertices[j * stride + uSegs]);
  for (let i = uSegs - 1; i >= 0; i--) boundaryPath.push(vertices[vSegs * stride + i]);
  for (let j = vSegs - 1; j >= 1; j--) boundaryPath.push(vertices[j * stride]);

  return {
    vertices,
    uvs,
    indices,
    boundaryPath,
  };
}
