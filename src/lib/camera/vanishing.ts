import type { Point } from "../../types/editor";
import { DEFAULT_ASSUMED_FOCAL_35MM } from "./intrinsics";

export interface LineSegment2D {
  p1: Point;
  p2: Point;
}

export interface VanishingLinesInput {
  /** Pair 1: two real-world parallel edges (e.g. horizontal roof/cladding lines) */
  pairA: [LineSegment2D, LineSegment2D];
  /** Pair 2: two real-world parallel edges orthogonal to Pair 1 (e.g. vertical mullions or perpendicular wall) */
  pairB: [LineSegment2D, LineSegment2D];
}

export interface VanishingFocalResult {
  ok: boolean;
  focal35mm: number;
  fPx: number | null;
  v1: Point | null;
  v2: Point | null;
  lensSource: "vanishing_lines" | "assumed";
  reason?: string;
}

function lineCoefficients(seg: LineSegment2D): { a: number; b: number; c: number; len: number } {
  const dx = seg.p2.x - seg.p1.x;
  const dy = seg.p2.y - seg.p1.y;
  const len = Math.hypot(dx, dy);
  // a*x + b*y + c = 0
  const a = seg.p1.y - seg.p2.y;
  const b = seg.p2.x - seg.p1.x;
  const c = seg.p1.x * seg.p2.y - seg.p2.x * seg.p1.y;
  return { a, b, c, len };
}

function intersectLines(s1: LineSegment2D, s2: LineSegment2D): { pt: Point | null; detNorm: number } {
  const l1 = lineCoefficients(s1);
  const l2 = lineCoefficients(s2);
  if (l1.len < 4 || l2.len < 4) {
    return { pt: null, detNorm: 0 };
  }
  const n1 = Math.hypot(l1.a, l1.b);
  const n2 = Math.hypot(l2.a, l2.b);
  const rawDet = l1.a * l2.b - l2.a * l1.b;
  const detNorm = Math.abs(rawDet) / Math.max(1e-12, n1 * n2);
  if (detNorm < 1e-4) {
    return { pt: null, detNorm };
  }
  const x = (l1.b * l2.c - l2.b * l1.c) / rawDet;
  const y = (l1.c * l2.a - l2.c * l1.a) / rawDet;
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { pt: null, detNorm: 0 };
  }
  return { pt: { x, y }, detNorm };
}

/**
 * Step A3: Estimates camera focal length from two pairs of orthogonal parallel world lines:
 *   f = sqrt( -(v1 - c) . (v2 - c) )
 * Keeps assumed 26 mm if vanishing points are near infinity or dot product is non-negative.
 */
export function computeFocalFromVanishingLines(
  input: VanishingLinesInput,
  imageWidthPx: number,
  imageHeightPx: number
): VanishingFocalResult {
  const cx = imageWidthPx / 2;
  const cy = imageHeightPx / 2;
  const diag = Math.hypot(imageWidthPx, imageHeightPx);
  const refDim = imageHeightPx > imageWidthPx ? imageHeightPx : imageWidthPx;

  const r1 = intersectLines(input.pairA[0], input.pairA[1]);
  const r2 = intersectLines(input.pairB[0], input.pairB[1]);

  if (!r1.pt || !r2.pt) {
    return {
      ok: false,
      focal35mm: DEFAULT_ASSUMED_FOCAL_35MM,
      fPx: null,
      v1: r1.pt,
      v2: r2.pt,
      lensSource: "assumed",
      reason: "Unstable vanishing lines: at least one pair is nearly parallel (vanishing point near infinity). Keeping assumed 26 mm.",
    };
  }

  const dist1 = Math.hypot(r1.pt.x - cx, r1.pt.y - cy);
  const dist2 = Math.hypot(r2.pt.x - cx, r2.pt.y - cy);
  if (dist1 > diag * 30 || dist2 > diag * 30) {
    return {
      ok: false,
      focal35mm: DEFAULT_ASSUMED_FOCAL_35MM,
      fPx: null,
      v1: r1.pt,
      v2: r2.pt,
      lensSource: "assumed",
      reason: "Unstable vanishing lines: vanishing point too far near infinity. Keeping assumed 26 mm.",
    };
  }

  const dotVal = (r1.pt.x - cx) * (r2.pt.x - cx) + (r1.pt.y - cy) * (r2.pt.y - cy);
  if (dotVal >= -1) {
    return {
      ok: false,
      focal35mm: DEFAULT_ASSUMED_FOCAL_35MM,
      fPx: null,
      v1: r1.pt,
      v2: r2.pt,
      lensSource: "assumed",
      reason: "Unstable vanishing lines: -(v1 - c)·(v2 - c) is non-positive. Keeping assumed 26 mm.",
    };
  }

  const fPx = Math.sqrt(-dotVal);
  const focal35mm = (fPx / Math.max(1, refDim)) * 36;
  if (!Number.isFinite(focal35mm) || focal35mm < 10 || focal35mm > 200) {
    return {
      ok: false,
      focal35mm: DEFAULT_ASSUMED_FOCAL_35MM,
      fPx: null,
      v1: r1.pt,
      v2: r2.pt,
      lensSource: "assumed",
      reason: `Implausible computed focal length (${focal35mm.toFixed(1)} mm). Keeping assumed 26 mm.`,
    };
  }

  return {
    ok: true,
    focal35mm: Number(focal35mm.toFixed(2)),
    fPx: Number(fPx.toFixed(2)),
    v1: r1.pt,
    v2: r2.pt,
    lensSource: "vanishing_lines",
  };
}
