import type { CornerPoints, Point } from "@/types/editor";

export interface AspectRecoveryResult {
  aspectRatio: number;
  method: "homography" | "pixel_fallback";
  reason?: string;
}

/**
 * Solves an 8x8 linear system A * x = b using Gaussian elimination with partial pivoting.
 */
function solveLinear8(A: number[][], b: number[]): number[] | null {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const v = Math.abs(M[row][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = row;
      }
    }
    if (maxVal < 1e-10) return null;

    if (pivotRow !== col) {
      [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
    }

    const pivot = M[col][col];
    for (let j = col; j <= n; j++) {
      M[col][j] /= pivot;
    }

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Recovers the true width/height aspect ratio of a flat rectangular screen
 * from its 4 image corners using planar homography with square pixels and
 * principal point at the image center.
 * Falls back cleanly to 2D pixel ratio when edges are near-parallel.
 */
export function recoverFlatQuadAspectRatio(
  corners: CornerPoints,
  imageWidth: number,
  imageHeight: number
): AspectRecoveryResult {
  const cx = imageWidth / 2;
  const cy = imageHeight / 2;

  const topW = Math.hypot(
    corners.topRight.x - corners.topLeft.x,
    corners.topRight.y - corners.topLeft.y
  );
  const botW = Math.hypot(
    corners.bottomRight.x - corners.bottomLeft.x,
    corners.bottomRight.y - corners.bottomLeft.y
  );
  const leftH = Math.hypot(
    corners.bottomLeft.x - corners.topLeft.x,
    corners.bottomLeft.y - corners.topLeft.y
  );
  const rightH = Math.hypot(
    corners.bottomRight.x - corners.topRight.x,
    corners.bottomRight.y - corners.topRight.y
  );
  const fallbackRatio = Number(
    (Math.max(1, (topW + botW) / 2) / Math.max(1, (leftH + rightH) / 2)).toFixed(4)
  );

  // Unit square (u, v) -> centered image coords (x, y)
  const src: Point[] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  const dst: Point[] = [
    { x: corners.topLeft.x - cx, y: corners.topLeft.y - cy },
    { x: corners.topRight.x - cx, y: corners.topRight.y - cy },
    { x: corners.bottomRight.x - cx, y: corners.bottomRight.y - cy },
    { x: corners.bottomLeft.x - cx, y: corners.bottomLeft.y - cy },
  ];

  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const u = src[i].x;
    const v = src[i].y;
    const x = dst[i].x;
    const y = dst[i].y;
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }

  const h = solveLinear8(A, b);
  if (!h) {
    return {
      aspectRatio: fallbackRatio,
      method: "pixel_fallback",
      reason: "Corners are collinear or degenerate; using 2D pixel aspect ratio.",
    };
  }

  // H columns: h1 = (h0, h3, h6), h2 = (h1, h4, h7)
  const h1 = { x: h[0], y: h[3], z: h[6] };
  const h2 = { x: h[1], y: h[4], z: h[7] };

  const denom = h1.z * h2.z;
  if (Math.abs(denom) < 1e-8) {
    return {
      aspectRatio: fallbackRatio,
      method: "pixel_fallback",
      reason: "Edges are near-parallel (fronto-parallel view); 2D pixel ratio is already accurate.",
    };
  }

  const fSq = -(h1.x * h2.x + h1.y * h2.y) / denom;
  if (!Number.isFinite(fSq) || fSq <= 100) {
    return {
      aspectRatio: fallbackRatio,
      method: "pixel_fallback",
      reason: "Perspective vanishing points are unstable; falling back to 2D pixel aspect.",
    };
  }

  const norm1Sq = (h1.x * h1.x + h1.y * h1.y) / fSq + h1.z * h1.z;
  const norm2Sq = (h2.x * h2.x + h2.y * h2.y) / fSq + h2.z * h2.z;

  if (norm1Sq <= 0 || norm2Sq <= 0) {
    return {
      aspectRatio: fallbackRatio,
      method: "pixel_fallback",
      reason: "Unstable quad geometry; falling back to 2D pixel aspect.",
    };
  }

  const recovered = Math.sqrt(norm1Sq / norm2Sq);
  if (!Number.isFinite(recovered) || recovered < 0.1 || recovered > 20) {
    return {
      aspectRatio: fallbackRatio,
      method: "pixel_fallback",
      reason: "Extreme perspective distortion; verify dimensions manually.",
    };
  }

  return {
    aspectRatio: Number(recovered.toFixed(4)),
    method: "homography",
  };
}

export function computeMmPerPixelFromReference(
  p1: Point,
  p2: Point,
  referenceLengthMm: number
): number {
  const pxDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (pxDist < 2 || referenceLengthMm <= 0) return 0;
  return referenceLengthMm / pxDist;
}

export const REFERENCE_OBJECT_PRESETS = [
  { id: "door", label: "Standard Door", mm: 2100 },
  { id: "person", label: "Person Height", mm: 1700 },
  { id: "car", label: "Car Height", mm: 1500 },
] as const;
