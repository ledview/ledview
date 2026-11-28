import type { Point, CornerPoints, LensSource } from "../../types/editor";
import type { DeformableMesh, CurveMode } from "../../types/geometry";
import { computeIntrinsics, type CameraIntrinsics } from "../camera/intrinsics";
import { solvePlanePose } from "../camera/planePose";
import { projectPoint, type RotationMatrix, type Vec3 } from "../camera/project";
import { computeArcSpec, type ArcDirection } from "./arcMath";

export interface ArcProjectedMeshOptions {
  corners: CornerPoints;
  cols?: number;
  rows?: number;
  cabW?: number;
  cabH?: number;
  radiusMm?: number;
  direction?: ArcDirection;
  curveMode?: CurveMode;
  curveIntensity?: number;
  imageWidthPx?: number;
  imageHeightPx?: number;
  focal35mm?: number;
  lensSource?: LensSource;
  intrinsics?: CameraIntrinsics;
  pose?: { K: CameraIntrinsics; R: RotationMatrix; t: Vec3 };
  maxEdgePx?: number;
}

function dist2D(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Generates a 3D-projected, perspective-correct DeformableMesh for a curved LED wall.
 * - The 4 corners define the chord rectangle in the wall plane.
 * - X = chordWidth/2 + R sin(phi), Z = ±R (1 - cos(phi)) for phi in [-theta/2, theta/2], Y in [0, H].
 * - Concave: edges come toward the viewer (+Z). Convex: center bulges toward viewer.
 * - Columns fall on exact cabinet boundaries (>= 4 subdivisions per column).
 * - Adaptively subdivides until longest screen-space triangle edge <= 24 px (capped at 64x64).
 */
export function generateArcProjectedMesh(opts: ArcProjectedMeshOptions): DeformableMesh {
  const { corners } = opts;
  const cols = Math.max(1, opts.cols ?? 8);
  const rows = Math.max(1, opts.rows ?? 5);
  const cabW = Math.max(50, opts.cabW ?? 500);
  const cabH = Math.max(50, opts.cabH ?? 500);

  const arcLengthMm = cols * cabW;
  const rawIntensity = opts.curveIntensity ?? -35;
  const effectiveDirection: ArcDirection =
    opts.direction ??
    (opts.curveMode === "outside" ? "convex" : opts.curveMode === "inside" ? "concave" : rawIntensity > 0 ? "convex" : "concave");

  // If radiusMm not explicitly given, derive a clean physical radius from intensity (2m..20m)
  const absInt = Math.max(1, Math.min(100, Math.abs(rawIntensity)));
  const radiusMm =
    opts.radiusMm && opts.radiusMm > 100
      ? opts.radiusMm
      : Math.max(arcLengthMm / Math.PI, (arcLengthMm * 2.5) / (absInt / 25));

  const arc = computeArcSpec({
    arcLengthMm,
    rows,
    cabW,
    cabH,
    radiusMm,
    direction: effectiveDirection,
  });

  // Use real photo dimensions & lens intrinsics when available for rock-solid drag stability
  const estImgW =
    opts.imageWidthPx && opts.imageWidthPx > 0
      ? opts.imageWidthPx
      : Math.max(1600, corners.topRight.x * 1.25, corners.bottomRight.x * 1.25);
  const estImgH =
    opts.imageHeightPx && opts.imageHeightPx > 0
      ? opts.imageHeightPx
      : Math.max(900, corners.bottomLeft.y * 1.25, corners.bottomRight.y * 1.25);
  const K =
    opts.intrinsics ??
    computeIntrinsics(estImgW, estImgH, opts.focal35mm ?? 26, opts.lensSource ?? "assumed");
  const solvedPose = opts.pose
    ? { ...opts.pose, refWidthMm: arc.chordWidthMm, refHeightMm: arc.wallHeightMm }
    : solvePlanePose(corners, arc.chordWidthMm, arc.wallHeightMm, K, {
        useRecoveredAspect: true,
        lockFocal: opts.lensSource === "exif" || opts.lensSource === "vanishing_lines",
      });

  const chordW = solvedPose.refWidthMm;
  const chordH = solvedPose.refHeightMm;

  // Compute true endpoint pinning offsets so (u=0,1; v=0,1) always sit on user corner handles
  const halfChord = arc.chordWidthMm / 2;
  const xLeft = chordW / 2 - halfChord;
  const xRight = chordW / 2 + halfChord;
  const projTL = projectPoint({ x: xLeft, y: chordH, z: 0 }, solvedPose.K, solvedPose.R, solvedPose.t);
  const projTR = projectPoint({ x: xRight, y: chordH, z: 0 }, solvedPose.K, solvedPose.R, solvedPose.t);
  const projBR = projectPoint({ x: xRight, y: 0, z: 0 }, solvedPose.K, solvedPose.R, solvedPose.t);
  const projBL = projectPoint({ x: xLeft, y: 0, z: 0 }, solvedPose.K, solvedPose.R, solvedPose.t);
  const dTL = { x: corners.topLeft.x - projTL.x, y: corners.topLeft.y - projTL.y };
  const dTR = { x: corners.topRight.x - projTR.x, y: corners.topRight.y - projTR.y };
  const dBR = { x: corners.bottomRight.x - projBR.x, y: corners.bottomRight.y - projBR.y };
  const dBL = { x: corners.bottomLeft.x - projBL.x, y: corners.bottomLeft.y - projBL.y };

  const projectArcPoint = (u: number, v: number): Point => {
    // u in [0, 1] -> phi in [-theta/2, theta/2]
    const phi = (u - 0.5) * arc.centralAngleRad;
    const x = chordW / 2 + arc.radiusMm * Math.sin(phi);
    // v in [0, 1] (top=0 -> Y=chordH, bottom=1 -> Y=0)
    const y = (1 - v) * chordH;

    let z = 0;
    const bulge = arc.sagittaMm - arc.radiusMm * (1 - Math.cos(phi));
    if (opts.curveMode === "arch") {
      // Flat floor at bottom (v=1 -> z=0), arched top
      z = (1 - v) * (effectiveDirection === "concave" ? -bulge : bulge);
    } else if (effectiveDirection === "concave") {
      // Concave: edges anchored at chord (z=0), center recedes away from viewer (-Z_world)
      z = -bulge;
    } else {
      // Convex: edges anchored at chord (z=0), center bulges toward viewer (+Z_world)
      z = bulge;
    }

    const rawPt = projectPoint({ x, y, z }, solvedPose.K, solvedPose.R, solvedPose.t);
    const pinX =
      (1 - u) * (1 - v) * dTL.x +
      u * (1 - v) * dTR.x +
      u * v * dBR.x +
      (1 - u) * v * dBL.x;
    const pinY =
      (1 - u) * (1 - v) * dTL.y +
      u * (1 - v) * dTR.y +
      u * v * dBR.y +
      (1 - u) * v * dBL.y;
    return { x: rawPt.x + pinX, y: rawPt.y + pinY };
  };

  // Start with >= 4 subdivisions per cabinet column, capped at 64
  const subColsPerCab = 4;
  let uSegs = Math.min(64, Math.max(8, cols * subColsPerCab));
  let vSegs = Math.min(64, Math.max(8, rows * 2));
  const maxEdgePx = opts.maxEdgePx ?? 24;

  // Adaptive refinement loop: ensure longest triangle edge <= 24 px (cap 64x64)
  for (let pass = 0; pass < 3; pass++) {
    let worstEdge = 0;
    const testSteps = 4;
    for (let j = 0; j < testSteps; j++) {
      const v0 = j / testSteps;
      const v1 = (j + 1) / testSteps;
      for (let i = 0; i < testSteps; i++) {
        const u0 = i / testSteps;
        const u1 = (i + 1) / testSteps;
        const p00 = projectArcPoint(u0, v0);
        const p10 = projectArcPoint(u1, v0);
        const p01 = projectArcPoint(u0, v1);
        const edgeU = dist2D(p00, p10) * (testSteps / uSegs);
        const edgeV = dist2D(p00, p01) * (testSteps / vSegs);
        worstEdge = Math.max(worstEdge, edgeU, edgeV);
      }
    }
    if (worstEdge <= maxEdgePx || (uSegs >= 64 && vSegs >= 64)) break;
    if (worstEdge > maxEdgePx) {
      const factor = Math.min(2, Math.ceil(worstEdge / maxEdgePx));
      // Keep uSegs a multiple of cols so columns stay aligned on cabinet seams
      const mult = Math.max(subColsPerCab, Math.ceil((uSegs * factor) / cols));
      uSegs = Math.min(64, cols * mult);
      vSegs = Math.min(64, vSegs * factor);
    }
  }

  const vertices: Point[] = [];
  const uvs: Point[] = [];
  const indices: [number, number, number][] = [];

  for (let j = 0; j <= vSegs; j++) {
    const v = j / vSegs;
    for (let i = 0; i <= uSegs; i++) {
      const u = i / uSegs;
      const pt = projectArcPoint(u, v);
      vertices.push({ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 });
      uvs.push({ x: u, y: v });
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

/**
 * Backward-compatible entry point used by meshEngine.ts.
 */
export function generateCurvedMesh(
  corners: CornerPoints,
  curveIntensity: number = -35,
  _resolution: number = 12,
  curveMode?: CurveMode,
  _topIntensity?: number,
  _bottomIntensity?: number,
  radiusMm?: number,
  cols?: number,
  rows?: number,
  cabW?: number,
  cabH?: number,
  imageWidthPx?: number,
  imageHeightPx?: number,
  focal35mm?: number,
  lensSource?: LensSource
): DeformableMesh {
  void _resolution;
  void _topIntensity;
  void _bottomIntensity;
  return generateArcProjectedMesh({
    corners,
    curveIntensity,
    curveMode,
    radiusMm,
    cols,
    rows,
    cabW,
    cabH,
    imageWidthPx,
    imageHeightPx,
    focal35mm,
    lensSource,
  });
}

/**
 * Returns the top and bottom arc midpoints for UI handle display.
 */
export function getCurvedArcHandles(
  corners: CornerPoints,
  curveIntensity: number = -35,
  curveMode?: CurveMode
): { arcTop: Point; arcBottom: Point } {
  const mesh = generateArcProjectedMesh({
    corners,
    curveIntensity,
    curveMode,
    cols: 2,
    rows: 1,
    maxEdgePx: 1000,
  });
  // Midpoint of top edge (v=0) and bottom edge (v=1)
  const uCount = Math.round(Math.sqrt(mesh.vertices.length)) || 3;
  const midU = Math.floor((uCount - 1) / 2);
  const arcTop = mesh.vertices[midU] ?? {
    x: (corners.topLeft.x + corners.topRight.x) / 2,
    y: (corners.topLeft.y + corners.topRight.y) / 2,
  };
  const arcBottom = mesh.vertices[mesh.vertices.length - 1 - midU] ?? {
    x: (corners.bottomLeft.x + corners.bottomRight.x) / 2,
    y: (corners.bottomLeft.y + corners.bottomRight.y) / 2,
  };
  return { arcTop, arcBottom };
}

/**
 * Maps dragging an arc midpoint handle back to a signed curveIntensity (-100..100).
 */
export function calculateCurvatureFromHandleDrag(
  corners: CornerPoints,
  _currentIntensity: number,
  dragPoint: Point,
  isTopHandle: boolean
): number {
  const start = isTopHandle ? corners.topLeft : corners.bottomLeft;
  const end = isTopHandle ? corners.topRight : corners.bottomRight;
  const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  const chordLen = Math.hypot(end.x - start.x, end.y - start.y) || 1;
  const dy = dragPoint.y - mid.y;
  const raw = Math.round((dy / (chordLen * 0.25)) * 100);
  return Math.max(-100, Math.min(100, raw));
}
