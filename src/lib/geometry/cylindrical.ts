import type { Point, CornerPoints, LensSource } from "../../types/editor";
import type { DeformableMesh } from "../../types/geometry";
import { computeIntrinsics } from "../camera/intrinsics";
import { solvePlanePose } from "../camera/planePose";
import { projectPoint } from "../camera/project";

/**
 * Generates a pinned cylindrical front-half DeformableMesh matching user widest silhouette handles
 * (TL, TR, BR, BL at phi = +/-90 deg) with safe camera-space depth.
 */
export function generateCylindricalMesh(
  corners: CornerPoints,
  curveIntensity: number = 45,
  _resolution: number = 8,
  radiusMm?: number,
  heightMm: number = 3000,
  wrapAngleDeg: number = 0,
  imageWidthPx?: number,
  imageHeightPx?: number,
  focal35mm?: number,
  lensSource?: LensSource
): DeformableMesh {
  void _resolution;
  const clamped = Math.max(5, Math.min(100, Math.abs(curveIntensity)));
  const maxPhi = Math.PI / 2; // Front visible half: -90° to +90°
  const R = radiusMm && radiusMm > 50 ? radiusMm : 600;
  const chordW = 2 * R;

  const estImgW =
    imageWidthPx && imageWidthPx > 0
      ? imageWidthPx
      : Math.max(1600, corners.topRight.x * 1.25, corners.bottomRight.x * 1.25);
  const estImgH =
    imageHeightPx && imageHeightPx > 0
      ? imageHeightPx
      : Math.max(900, corners.bottomLeft.y * 1.25, corners.bottomRight.y * 1.25);
  const K = computeIntrinsics(estImgW, estImgH, focal35mm ?? 26, lensSource ?? "assumed");
  const pose = solvePlanePose(corners, chordW, Math.max(100, heightMm), K, {
    useRecoveredAspect: true,
    lockFocal: lensSource === "exif" || lensSource === "vanishing_lines",
  });

  const chordH = pose.refHeightMm;
  const projTL = projectPoint({ x: 0, y: chordH, z: 0 }, pose.K, pose.R, pose.t);
  const projTR = projectPoint({ x: chordW, y: chordH, z: 0 }, pose.K, pose.R, pose.t);
  const projBR = projectPoint({ x: chordW, y: 0, z: 0 }, pose.K, pose.R, pose.t);
  const projBL = projectPoint({ x: 0, y: 0, z: 0 }, pose.K, pose.R, pose.t);

  const dTL = { x: corners.topLeft.x - projTL.x, y: corners.topLeft.y - projTL.y };
  const dTR = { x: corners.topRight.x - projTR.x, y: corners.topRight.y - projTR.y };
  const dBR = { x: corners.bottomRight.x - projBR.x, y: corners.bottomRight.y - projBR.y };
  const dBL = { x: corners.bottomLeft.x - projBL.x, y: corners.bottomLeft.y - projBL.y };

  // Safe front protrusion depth kept safely in front of camera and proportional to corner span
  const cornerSpanW = Math.max(
    1,
    Math.hypot(corners.topRight.x - corners.topLeft.x, corners.topRight.y - corners.topLeft.y)
  );
  const cornerSpanH = Math.max(
    1,
    Math.hypot(corners.bottomLeft.x - corners.topLeft.x, corners.bottomLeft.y - corners.topLeft.y)
  );
  let effBulgeScale = Math.min(
    0.35,
    (Math.max(50, Math.abs(pose.t.z) * 0.22)) / Math.max(1, R),
    (chordH * 0.25) / Math.max(1, R)
  );

  // Guard against oblique camera normal extruding cylinder mid-face sideways outside photo/quad span
  for (let shrinkPass = 0; shrinkPass < 5; shrinkPass++) {
    const midPt = projectPoint({ x: chordW / 2, y: chordH / 2, z: R * effBulgeScale }, pose.K, pose.R, pose.t);
    const midPinX = (dTL.x + dTR.x + dBR.x + dBL.x) * 0.25;
    const midPinY = (dTL.y + dTR.y + dBR.y + dBL.y) * 0.25;
    const flatMidPt = projectPoint({ x: chordW / 2, y: chordH / 2, z: 0 }, pose.K, pose.R, pose.t);
    const dispX = Math.abs((midPt.x + midPinX) - (flatMidPt.x + midPinX));
    const dispY = Math.abs((midPt.y + midPinY) - (flatMidPt.y + midPinY));
    const midZc = pose.R.r1.z * (chordW / 2) + pose.R.r2.z * (chordH / 2) + pose.R.r3.z * (R * effBulgeScale) + pose.t.z;
    if (
      Number.isFinite(dispX) &&
      Number.isFinite(dispY) &&
      dispX <= cornerSpanW * 0.2 &&
      dispY <= cornerSpanH * 0.16 &&
      midZc > Math.max(80, Math.abs(pose.t.z) * 0.15)
    ) {
      break;
    }
    effBulgeScale *= 0.5;
  }

  const uSegs = Math.min(64, Math.max(24, Math.round(clamped / 2)));
  const vSegs = 12;
  const spinPhase = (((wrapAngleDeg % 360) + 360) % 360) / 360;

  const vertices: Point[] = [];
  const uvs: Point[] = [];
  const indices: [number, number, number][] = [];

  for (let j = 0; j <= vSegs; j++) {
    const v = j / vSegs;
    const y = (1 - v) * chordH;
    for (let i = 0; i <= uSegs; i++) {
      const u = i / uSegs;
      const phi = (u * 2 - 1) * maxPhi;
      const x = chordW / 2 + R * Math.sin(phi);
      const z = R * effBulgeScale * Math.cos(phi);
      const pt = projectPoint({ x, y, z }, pose.K, pose.R, pose.t);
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
      vertices.push({
        x: Math.round((pt.x + pinX) * 10) / 10,
        y: Math.round((pt.y + pinY) * 10) / 10,
      });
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
