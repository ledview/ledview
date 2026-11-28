import type { CornerPoints, Point } from "../../types/editor";
import type { CameraIntrinsics } from "./intrinsics";

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function scale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function applyKInv(n: Vec3, K: CameraIntrinsics): Vec3 {
  return {
    x: (n.x - K.cx * n.z) / K.fx,
    y: (n.y - K.cy * n.z) / K.fy,
    z: n.z,
  };
}

function dist2D(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Fallback aspect from 2D corner edge lengths (width / height).
 */
export function computeEuclideanQuadAspect(corners: CornerPoints): number {
  const topW = dist2D(corners.topLeft, corners.topRight);
  const botW = dist2D(corners.bottomLeft, corners.bottomRight);
  const leftH = dist2D(corners.topLeft, corners.bottomLeft);
  const rightH = dist2D(corners.topRight, corners.bottomRight);
  const avgW = (topW + botW) / 2;
  const avgH = Math.max(1e-6, (leftH + rightH) / 2);
  const ratio = avgW / avgH;
  return Number.isFinite(ratio) && ratio > 0.05 && ratio < 50 ? ratio : 16 / 9;
}

export interface AspectRecoveryResult {
  aspect: number;
  method: "projective" | "euclidean_fallback";
  orthogonalityCosine: number;
}

/**
 * Step A2: Recovers the true width / height aspect ratio of a planar rectangle
 * directly from its 4 projected quad corners and camera intrinsics K, using:
 *   k2 = ((m1 x m4) . m3) / ((m2 x m4) . m3)
 *   k3 = ((m1 x m4) . m2) / ((m3 x m4) . m2)
 *   n2 = k2 * m2 - m1,  n3 = k3 * m3 - m1,  B = K^-T K^-1
 *   aspect = sqrt( (n2^T B n2) / (n3^T B n3) )
 * Falls back cleanly to Euclidean corner distances in degenerate cases (no NaN).
 */
export function recoverAspectFromQuad(
  corners: CornerPoints,
  K: CameraIntrinsics
): AspectRecoveryResult {
  const fallbackAspect = computeEuclideanQuadAspect(corners);

  const m1: Vec3 = { x: corners.topLeft.x, y: corners.topLeft.y, z: 1 };
  const m2: Vec3 = { x: corners.topRight.x, y: corners.topRight.y, z: 1 };
  const m3: Vec3 = { x: corners.bottomLeft.x, y: corners.bottomLeft.y, z: 1 };
  const m4: Vec3 = { x: corners.bottomRight.x, y: corners.bottomRight.y, z: 1 };

  const m1xm4 = cross(m1, m4);
  const m2xm4 = cross(m2, m4);
  const m3xm4 = cross(m3, m4);

  const k2Den = dot(m2xm4, m3);
  const k3Den = dot(m3xm4, m2);

  if (Math.abs(k2Den) < 1e-8 || Math.abs(k3Den) < 1e-8) {
    return {
      aspect: fallbackAspect,
      method: "euclidean_fallback",
      orthogonalityCosine: 0,
    };
  }

  const k2 = dot(m1xm4, m3) / k2Den;
  const k3 = dot(m1xm4, m2) / k3Den;

  // For a valid convex quad in front of the camera, projective depths k2, k3 are positive
  if (!Number.isFinite(k2) || !Number.isFinite(k3) || k2 <= 1e-5 || k3 <= 1e-5) {
    return {
      aspect: fallbackAspect,
      method: "euclidean_fallback",
      orthogonalityCosine: 0,
    };
  }

  const n2 = sub(scale(m2, k2), m1);
  const n3 = sub(scale(m3, k3), m1);

  const v2 = applyKInv(n2, K);
  const v3 = applyKInv(n3, K);

  const n2Bn2 = dot(v2, v2); // n2^T B n2
  const n3Bn3 = dot(v3, v3); // n3^T B n3
  const n2Bn3 = dot(v2, v3);

  if (
    !Number.isFinite(n2Bn2) ||
    !Number.isFinite(n3Bn3) ||
    n2Bn2 <= 1e-12 ||
    n3Bn3 <= 1e-12
  ) {
    return {
      aspect: fallbackAspect,
      method: "euclidean_fallback",
      orthogonalityCosine: 0,
    };
  }

  const rawAspect = Math.sqrt(n2Bn2 / n3Bn3);
  const orthoCos = Math.abs(n2Bn3) / Math.sqrt(n2Bn2 * n3Bn3);

  // Guard against near-parallel orthographic ambiguity blowing up metric rectification:
  // If k2 and k3 are essentially 1 (pure frontal/no perspective), projective matches Euclidean.
  if (!Number.isFinite(rawAspect) || rawAspect <= 0.05 || rawAspect >= 50) {
    return {
      aspect: fallbackAspect,
      method: "euclidean_fallback",
      orthogonalityCosine: Number.isFinite(orthoCos) ? orthoCos : 0,
    };
  }

  return {
    aspect: Number(rawAspect.toFixed(6)),
    method: "projective",
    orthogonalityCosine: Number((Number.isFinite(orthoCos) ? orthoCos : 0).toFixed(6)),
  };
}

export interface SnappedCabinetLayout {
  cols: number;
  rows: number;
  buildableWidthMm: number;
  buildableHeightMm: number;
  recoveredAspect: number;
  buildableAspect: number;
}

/**
 * Snaps whole-cabinet grid (cols x rows) to match `recoveredAspect` as closely as possible
 * around `approxWidthMm` (or preserving cabinet count budget).
 */
export function snapCabinetLayoutToAspect(
  recoveredAspect: number,
  approxWidthMm: number,
  cabW: number,
  cabH: number
): SnappedCabinetLayout {
  const safeAspect =
    Number.isFinite(recoveredAspect) && recoveredAspect > 0.1 ? recoveredAspect : 16 / 9;
  const safeCabW = Math.max(50, cabW);
  const safeCabH = Math.max(50, cabH);
  const baseCols = Math.max(1, Math.round(Math.max(safeCabW, approxWidthMm) / safeCabW));

  let bestCols = baseCols;
  let bestRows = Math.max(1, Math.round((bestCols * safeCabW) / (safeAspect * safeCabH)));
  let bestErr = Infinity;

  // Search nearby column counts (-2..+2, minimum 1) to find the closest whole-cabinet aspect match
  const minC = Math.max(1, baseCols - 2);
  const maxC = baseCols + 2;
  for (let c = minC; c <= maxC; c++) {
    const idealR = (c * safeCabW) / (safeAspect * safeCabH);
    const candidatesR = [Math.max(1, Math.floor(idealR)), Math.max(1, Math.ceil(idealR))];
    for (const r of candidatesR) {
      const bAsp = (c * safeCabW) / (r * safeCabH);
      const aspErr = Math.abs(Math.log(bAsp / safeAspect));
      const sizeErr = Math.abs(c - baseCols) * 0.015;
      const score = aspErr + sizeErr;
      if (score < bestErr) {
        bestErr = score;
        bestCols = c;
        bestRows = r;
      }
    }
  }

  const buildableWidthMm = bestCols * safeCabW;
  const buildableHeightMm = bestRows * safeCabH;
  return {
    cols: bestCols,
    rows: bestRows,
    buildableWidthMm,
    buildableHeightMm,
    recoveredAspect: Number(safeAspect.toFixed(4)),
    buildableAspect: Number((buildableWidthMm / buildableHeightMm).toFixed(4)),
  };
}
