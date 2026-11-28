import type { CornerPoints, LensSource, Point } from "@/types/editor";
import type { CurveMode } from "@/types/geometry";
import { computeIntrinsics, type CameraIntrinsics } from "../camera/intrinsics";
import { solvePlanePose, type PlanePoseResult } from "../camera/planePose";
import { projectPoint, type Point3D } from "../camera/project";
import { computeArcSpec, type ArcDirection, type ArcSpecResult } from "./arcMath";

export interface SafeCurvedPoseInput {
  corners: CornerPoints;
  cols: number;
  rows: number;
  cabW: number;
  cabH: number;
  requestedRadiusMm?: number;
  curveIntensity?: number;
  direction?: ArcDirection;
  curveMode?: CurveMode;
  imageWidthPx?: number;
  imageHeightPx?: number;
  focal35mm?: number;
  lensSource?: LensSource;
  intrinsics?: CameraIntrinsics;
}

export interface SafeCurvedPoseResult {
  arc: ArcSpecResult;
  pose: PlanePoseResult;
  effectiveDirection: ArcDirection;
  chordW: number;
  chordH: number;
  dTL: Point;
  dTR: Point;
  dBR: Point;
  dBL: Point;
  minCameraDepthMm: number;
  curveLimited: boolean;
  limitMessage: string | null;
}

function resolveDirection(
  direction?: ArcDirection,
  curveMode?: CurveMode,
  curveIntensity: number = -35
): ArcDirection {
  if (direction) return direction;
  if (curveMode === "outside") return "convex";
  if (curveMode === "inside") return "concave";
  return curveIntensity > 0 ? "convex" : "concave";
}

function evalMinDepthForArc(
  arc: ArcSpecResult,
  pose: PlanePoseResult,
  effectiveDirection: ArcDirection,
  curveMode?: CurveMode
): number {
  const dirSign = effectiveDirection === "concave" ? -1 : 1;
  const chordW = pose.refWidthMm;
  const chordH = pose.refHeightMm;
  let minZc = Infinity;

  const samplesU = 8;
  for (let i = 0; i <= samplesU; i++) {
    const u = i / samplesU;
    const phi = (u - 0.5) * arc.centralAngleRad;
    const x = chordW / 2 + arc.radiusMm * Math.sin(phi);
    const bulge = arc.sagittaMm - arc.radiusMm * (1 - Math.cos(phi));
    for (const v of [0, 1]) {
      const y = (1 - v) * chordH;
      const z = curveMode === "arch" ? (1 - v) * dirSign * bulge : dirSign * bulge;
      const p3d: Point3D = { x, y, z };
      const zc =
        pose.R.r1.z * p3d.x +
        pose.R.r2.z * p3d.y +
        pose.R.r3.z * p3d.z +
        pose.t.z;
      if (zc < minZc) minZc = zc;
    }
  }
  return minZc;
}

/**
 * Shared single solver for curved walls (used by WebGL2, Konva, Canvas2D, and UI warnings).
 * Automatically enforces a safe curvature limiter so no vertex approaches or crosses behind zc <= 0.
 */
export function solveSafeCurvedArcPose(input: SafeCurvedPoseInput): SafeCurvedPoseResult {
  const { corners } = input;
  const cols = Math.max(1, input.cols);
  const rows = Math.max(1, input.rows);
  const cabW = Math.max(50, input.cabW);
  const cabH = Math.max(50, input.cabH);
  const arcLengthMm = cols * cabW;
  const rawIntensity = input.curveIntensity ?? -35;
  const effectiveDirection = resolveDirection(input.direction, input.curveMode, rawIntensity);

  const absInt = Math.max(1, Math.min(100, Math.abs(rawIntensity)));
  const initialRadiusMm =
    input.requestedRadiusMm && input.requestedRadiusMm > 100
      ? input.requestedRadiusMm
      : Math.max(arcLengthMm / Math.PI, (arcLengthMm * 2.5) / (absInt / 25));

  const estImgW =
    input.imageWidthPx && input.imageWidthPx > 0
      ? input.imageWidthPx
      : Math.max(1600, corners.topRight.x * 1.25, corners.bottomRight.x * 1.25);
  const estImgH =
    input.imageHeightPx && input.imageHeightPx > 0
      ? input.imageHeightPx
      : Math.max(900, corners.bottomLeft.y * 1.25, corners.bottomRight.y * 1.25);

  const K =
    input.intrinsics ??
    computeIntrinsics(estImgW, estImgH, input.focal35mm ?? 26, input.lensSource ?? "assumed");
  const lockFocal = input.lensSource === "exif" || input.lensSource === "vanishing_lines";

  const chosenRadius = initialRadiusMm;
  let arc = computeArcSpec({
    arcLengthMm,
    rows,
    cabW,
    cabH,
    radiusMm: chosenRadius,
    direction: effectiveDirection,
  });
  let pose = solvePlanePose(corners, arc.chordWidthMm, arc.wallHeightMm, K, {
    useRecoveredAspect: true,
    lockFocal,
  });

  const minAllowedDepth = Math.max(80, Math.abs(pose.t.z) * 0.15);
  let minZc = evalMinDepthForArc(arc, pose, effectiveDirection, input.curveMode);
  let curveLimited = false;

  if (!Number.isFinite(minZc) || minZc < minAllowedDepth) {
    curveLimited = true;
    // Grow radius progressively (keeping flat enough to preserve positive depth)
    let loR = chosenRadius;
    let hiR = Math.max(chosenRadius * 4, arcLengthMm * 12);
    for (let expand = 0; expand < 6; expand++) {
      const testArc = computeArcSpec({
        arcLengthMm,
        rows,
        cabW,
        cabH,
        radiusMm: hiR,
        direction: effectiveDirection,
      });
      const testPose = solvePlanePose(corners, testArc.chordWidthMm, testArc.wallHeightMm, K, {
        useRecoveredAspect: true,
        lockFocal,
      });
      const testMinZ = evalMinDepthForArc(testArc, testPose, effectiveDirection, input.curveMode);
      const testLimit = Math.max(80, Math.abs(testPose.t.z) * 0.15);
      if (Number.isFinite(testMinZ) && testMinZ >= testLimit) break;
      loR = hiR;
      hiR *= 2;
    }

    // Binary search minimal safe radius between loR and hiR
    let safeArc = arc;
    let safePose = pose;
    let safeMinZ = minZc;
    for (let step = 0; step < 12; step++) {
      const midR = (loR + hiR) / 2;
      const candArc = computeArcSpec({
        arcLengthMm,
        rows,
        cabW,
        cabH,
        radiusMm: midR,
        direction: effectiveDirection,
      });
      const candPose = solvePlanePose(corners, candArc.chordWidthMm, candArc.wallHeightMm, K, {
        useRecoveredAspect: true,
        lockFocal,
      });
      const candMinZ = evalMinDepthForArc(candArc, candPose, effectiveDirection, input.curveMode);
      const candLimit = Math.max(80, Math.abs(candPose.t.z) * 0.15);
      if (Number.isFinite(candMinZ) && candMinZ >= candLimit) {
        hiR = midR;
        safeArc = candArc;
        safePose = candPose;
        safeMinZ = candMinZ;
      } else {
        loR = midR;
      }
    }
    arc = safeArc;
    pose = safePose;
    minZc = safeMinZ;
  }

  const chordW = pose.refWidthMm;
  const chordH = pose.refHeightMm;
  const halfChord = arc.chordWidthMm / 2;
  const xLeft = chordW / 2 - halfChord;
  const xRight = chordW / 2 + halfChord;

  const projTL = projectPoint({ x: xLeft, y: chordH, z: 0 }, pose.K, pose.R, pose.t);
  const projTR = projectPoint({ x: xRight, y: chordH, z: 0 }, pose.K, pose.R, pose.t);
  const projBR = projectPoint({ x: xRight, y: 0, z: 0 }, pose.K, pose.R, pose.t);
  const projBL = projectPoint({ x: xLeft, y: 0, z: 0 }, pose.K, pose.R, pose.t);

  return {
    arc,
    pose,
    effectiveDirection,
    chordW,
    chordH,
    dTL: { x: corners.topLeft.x - projTL.x, y: corners.topLeft.y - projTL.y },
    dTR: { x: corners.topRight.x - projTR.x, y: corners.topRight.y - projTR.y },
    dBR: { x: corners.bottomRight.x - projBR.x, y: corners.bottomRight.y - projBR.y },
    dBL: { x: corners.bottomLeft.x - projBL.x, y: corners.bottomLeft.y - projBL.y },
    minCameraDepthMm: minZc,
    curveLimited,
    limitMessage: curveLimited
      ? "Curve reduced so the screen stays in front of the camera."
      : null,
  };
}
