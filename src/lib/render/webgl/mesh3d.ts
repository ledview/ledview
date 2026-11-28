import type { CornerPoints, LensSource, Point } from "../../../types/editor";
import type { ScreenGeometry } from "../../../types/geometry";
import { computeIntrinsics, type CameraIntrinsics } from "../../camera/intrinsics";
import { solveLCornerPose, solvePlanePose } from "../../camera/planePose";
import { projectPoint, type RotationMatrix, type Vec3 } from "../../camera/project";
import { solveSafeCurvedArcPose } from "../../geometry/curvedPose";
import { getGeometryBounds, getGeometryPolygonPoints } from "../../geometry/meshEngine";
import type { WebGLScreenGeometryData, WebGLWingMesh } from "./types";

export interface BuildWebGLMeshOptions {
  photoWidth: number;
  photoHeight: number;
  cols: number;
  rows: number;
  cabW: number;
  cabH: number;
  focal35mm?: number;
  lensSource?: LensSource;
}

function buildQuadWing(
  corners: CornerPoints,
  widthMm: number,
  heightMm: number,
  K: CameraIntrinsics,
  uStart: number,
  uEnd: number,
  lockFocal: boolean,
  poseOverride?: { R: RotationMatrix; t: Vec3; refWidthMm: number; refHeightMm: number }
): WebGLWingMesh {
  const solved = poseOverride
    ? {
        K,
        R: poseOverride.R,
        t: poseOverride.t,
        refWidthMm: poseOverride.refWidthMm,
        refHeightMm: poseOverride.refHeightMm,
      }
    : solvePlanePose(corners, widthMm, heightMm, K, {
        useRecoveredAspect: true,
        lockFocal,
      });

  const w = solved.refWidthMm;
  const h = solved.refHeightMm;

  const pTL = projectPoint({ x: 0, y: h, z: 0 }, solved.K, solved.R, solved.t);
  const pTR = projectPoint({ x: w, y: h, z: 0 }, solved.K, solved.R, solved.t);
  const pBR = projectPoint({ x: w, y: 0, z: 0 }, solved.K, solved.R, solved.t);
  const pBL = projectPoint({ x: 0, y: 0, z: 0 }, solved.K, solved.R, solved.t);

  const positions3d = new Float32Array([
    0, h, 0,
    w, h, 0,
    w, 0, 0,
    0, 0, 0,
  ]);

  const normals3d = new Float32Array([
    0, 0, 1,
    0, 0, 1,
    0, 0, 1,
    0, 0, 1,
  ]);

  const uvs = new Float32Array([
    uStart, 0,
    uEnd, 0,
    uEnd, 1,
    uStart, 1,
  ]);

  const pinOffsets = new Float32Array([
    corners.topLeft.x - pTL.x, corners.topLeft.y - pTL.y,
    corners.topRight.x - pTR.x, corners.topRight.y - pTR.y,
    corners.bottomRight.x - pBR.x, corners.bottomRight.y - pBR.y,
    corners.bottomLeft.x - pBL.x, corners.bottomLeft.y - pBL.y,
  ]);

  const indices = new Uint16Array([0, 1, 3, 1, 2, 3]);

  return {
    positions3d,
    normals3d,
    uvs,
    pinOffsets,
    indices,
    K: solved.K,
    R: solved.R,
    t: solved.t,
  };
}

function buildCurvedWing(
  geom: Extract<ScreenGeometry, { type: "curved" }>,
  cols: number,
  rows: number,
  cabW: number,
  cabH: number,
  K: CameraIntrinsics,
  focal35mm?: number,
  lensSource?: LensSource
): { wing: WebGLWingMesh; limitMessage: string | null } {
  const safe = solveSafeCurvedArcPose({
    corners: geom.corners,
    cols,
    rows,
    cabW,
    cabH,
    requestedRadiusMm: geom.radiusMm,
    curveIntensity: geom.curveIntensity,
    direction: geom.arcDirection,
    curveMode: geom.curveMode,
    imageWidthPx: K.imageWidthPx,
    imageHeightPx: K.imageHeightPx,
    focal35mm: focal35mm ?? K.focal35mm,
    lensSource: lensSource ?? K.lensSource,
    intrinsics: K,
  });

  const { arc, pose: solved, effectiveDirection, chordW, chordH, dTL, dTR, dBR, dBL } = safe;

  // With K[R|t] perspective projection in vertex shader, 1 vertical row is exact for cylinder walls;
  // only horizontal arc columns need smooth tessellation (24..64).
  const uSegs = Math.min(64, Math.max(24, cols * 3));
  const vertCount = (uSegs + 1) * 2;
  const positions3d = new Float32Array(vertCount * 3);
  const normals3d = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const pinOffsets = new Float32Array(vertCount * 2);
  const indices = new Uint16Array(uSegs * 6);

  const dirSign = effectiveDirection === "concave" ? -1 : 1;

  for (let row = 0; row <= 1; row++) {
    const v = row; // 0 top, 1 bottom
    const y = (1 - v) * chordH;
    for (let i = 0; i <= uSegs; i++) {
      const u = i / uSegs;
      const phi = (u - 0.5) * arc.centralAngleRad;
      const x = chordW / 2 + arc.radiusMm * Math.sin(phi);
      const bulge = arc.sagittaMm - arc.radiusMm * (1 - Math.cos(phi));
      const z =
        geom.curveMode === "arch"
          ? (1 - v) * dirSign * bulge
          : dirSign * bulge;

      const nx = dirSign * Math.sin(phi);
      const nz = Math.cos(phi);
      const nLen = Math.hypot(nx, nz) || 1;

      const idx = row * (uSegs + 1) + i;
      positions3d[idx * 3] = x;
      positions3d[idx * 3 + 1] = y;
      positions3d[idx * 3 + 2] = z;

      normals3d[idx * 3] = nx / nLen;
      normals3d[idx * 3 + 1] = 0;
      normals3d[idx * 3 + 2] = nz / nLen;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;

      pinOffsets[idx * 2] =
        (1 - u) * (1 - v) * dTL.x +
        u * (1 - v) * dTR.x +
        u * v * dBR.x +
        (1 - u) * v * dBL.x;
      pinOffsets[idx * 2 + 1] =
        (1 - u) * (1 - v) * dTL.y +
        u * (1 - v) * dTR.y +
        u * v * dBR.y +
        (1 - u) * v * dBL.y;
    }
  }

  let k = 0;
  const stride = uSegs + 1;
  for (let i = 0; i < uSegs; i++) {
    const v00 = i;
    const v10 = i + 1;
    const v01 = stride + i;
    const v11 = stride + i + 1;
    indices[k++] = v00;
    indices[k++] = v10;
    indices[k++] = v01;
    indices[k++] = v10;
    indices[k++] = v11;
    indices[k++] = v01;
  }

  return {
    wing: {
      positions3d,
      normals3d,
      uvs,
      pinOffsets,
      indices,
      K: solved.K,
      R: solved.R,
      t: solved.t,
    },
    limitMessage: safe.limitMessage,
  };
}

function buildCylindricalWing(
  geom: Extract<ScreenGeometry, { type: "cylindrical" }>,
  rows: number,
  cabH: number,
  K: CameraIntrinsics,
  lockFocal: boolean
): WebGLWingMesh {
  const { corners } = geom;
  const clamped = Math.max(5, Math.min(100, Math.abs(geom.curveIntensity ?? 45)));
  const maxPhi = Math.PI / 2;
  const R = geom.radiusMm && geom.radiusMm > 50 ? geom.radiusMm : 600;
  const chordW = 2 * R;
  const heightMm = Math.max(100, rows * cabH);

  const solved = solvePlanePose(corners, chordW, heightMm, K, {
    useRecoveredAspect: true,
    lockFocal,
  });

  const chordH = solved.refHeightMm;
  const projTL = projectPoint({ x: 0, y: chordH, z: 0 }, solved.K, solved.R, solved.t);
  const projTR = projectPoint({ x: chordW, y: chordH, z: 0 }, solved.K, solved.R, solved.t);
  const projBR = projectPoint({ x: chordW, y: 0, z: 0 }, solved.K, solved.R, solved.t);
  const projBL = projectPoint({ x: 0, y: 0, z: 0 }, solved.K, solved.R, solved.t);

  const dTL = { x: corners.topLeft.x - projTL.x, y: corners.topLeft.y - projTL.y };
  const dTR = { x: corners.topRight.x - projTR.x, y: corners.topRight.y - projTR.y };
  const dBR = { x: corners.bottomRight.x - projBR.x, y: corners.bottomRight.y - projBR.y };
  const dBL = { x: corners.bottomLeft.x - projBL.x, y: corners.bottomLeft.y - projBL.y };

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
    (Math.max(50, Math.abs(solved.t.z) * 0.22)) / Math.max(1, R),
    (chordH * 0.25) / Math.max(1, R)
  );

  for (let shrinkPass = 0; shrinkPass < 5; shrinkPass++) {
    const midPt = projectPoint({ x: chordW / 2, y: chordH / 2, z: R * effBulgeScale }, solved.K, solved.R, solved.t);
    const midPinX = (dTL.x + dTR.x + dBR.x + dBL.x) * 0.25;
    const midPinY = (dTL.y + dTR.y + dBR.y + dBL.y) * 0.25;
    const flatMidPt = projectPoint({ x: chordW / 2, y: chordH / 2, z: 0 }, solved.K, solved.R, solved.t);
    const dispX = Math.abs((midPt.x + midPinX) - (flatMidPt.x + midPinX));
    const dispY = Math.abs((midPt.y + midPinY) - (flatMidPt.y + midPinY));
    const midZc = solved.R.r1.z * (chordW / 2) + solved.R.r2.z * (chordH / 2) + solved.R.r3.z * (R * effBulgeScale) + solved.t.z;
    if (
      Number.isFinite(dispX) &&
      Number.isFinite(dispY) &&
      dispX <= cornerSpanW * 0.2 &&
      dispY <= cornerSpanH * 0.16 &&
      midZc > Math.max(80, Math.abs(solved.t.z) * 0.15)
    ) {
      break;
    }
    effBulgeScale *= 0.5;
  }

  const uSegs = Math.min(64, Math.max(24, Math.round(clamped / 2)));
  const vertCount = (uSegs + 1) * 2;
  const positions3d = new Float32Array(vertCount * 3);
  const normals3d = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const pinOffsets = new Float32Array(vertCount * 2);
  const indices = new Uint16Array(uSegs * 6);

  for (let row = 0; row <= 1; row++) {
    const v = row;
    const y = (1 - v) * chordH;
    for (let i = 0; i <= uSegs; i++) {
      const u = i / uSegs;
      const phi = (u * 2 - 1) * maxPhi;
      const x = chordW / 2 + R * Math.sin(phi);
      const z = R * effBulgeScale * Math.cos(phi);

      const idx = row * (uSegs + 1) + i;
      positions3d[idx * 3] = x;
      positions3d[idx * 3 + 1] = y;
      positions3d[idx * 3 + 2] = z;

      normals3d[idx * 3] = Math.sin(phi);
      normals3d[idx * 3 + 1] = 0;
      normals3d[idx * 3 + 2] = Math.cos(phi);

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;

      pinOffsets[idx * 2] =
        (1 - u) * (1 - v) * dTL.x +
        u * (1 - v) * dTR.x +
        u * v * dBR.x +
        (1 - u) * v * dBL.x;
      pinOffsets[idx * 2 + 1] =
        (1 - u) * (1 - v) * dTL.y +
        u * (1 - v) * dTR.y +
        u * v * dBR.y +
        (1 - u) * v * dBL.y;
    }
  }

  let k = 0;
  const stride = uSegs + 1;
  for (let i = 0; i < uSegs; i++) {
    const v00 = i;
    const v10 = i + 1;
    const v01 = stride + i;
    const v11 = stride + i + 1;
    indices[k++] = v00;
    indices[k++] = v10;
    indices[k++] = v01;
    indices[k++] = v10;
    indices[k++] = v11;
    indices[k++] = v01;
  }

  return {
    positions3d,
    normals3d,
    uvs,
    pinOffsets,
    indices,
    K: solved.K,
    R: solved.R,
    t: solved.t,
  };
}

function buildCustomScreenSpaceWing(
  pts: Point[],
  K: CameraIntrinsics
): WebGLWingMesh {
  if (pts.length < 3) {
    return {
      positions3d: new Float32Array(0),
      normals3d: new Float32Array(0),
      uvs: new Float32Array(0),
      pinOffsets: new Float32Array(0),
      indices: new Uint16Array(0),
      K,
      R: { r1: { x: 1, y: 0, z: 0 }, r2: { x: 0, y: 1, z: 0 }, r3: { x: 0, y: 0, z: 1 } },
      t: { x: 0, y: 0, z: 0 },
      isScreenSpace: true,
    };
  }

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let cx = 0, cy = 0;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    cx += p.x;
    cy += p.y;
  }
  cx /= pts.length;
  cy /= pts.length;
  const spanW = Math.max(1, maxX - minX);
  const spanH = Math.max(1, maxY - minY);

  // Centroid fan supports convex & star-shaped custom polygons cleanly in photo space
  const vertCount = pts.length + 1;
  const positions3d = new Float32Array(vertCount * 3);
  const normals3d = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const pinOffsets = new Float32Array(vertCount * 2);
  const indices = new Uint16Array(pts.length * 3);

  positions3d[0] = cx;
  positions3d[1] = cy;
  positions3d[2] = 0;
  normals3d[2] = -1;
  uvs[0] = (cx - minX) / spanW;
  uvs[1] = (cy - minY) / spanH;

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const vi = i + 1;
    positions3d[vi * 3] = p.x;
    positions3d[vi * 3 + 1] = p.y;
    positions3d[vi * 3 + 2] = 0;
    normals3d[vi * 3 + 2] = -1;
    uvs[vi * 2] = (p.x - minX) / spanW;
    uvs[vi * 2 + 1] = (p.y - minY) / spanH;

    const nextVi = ((i + 1) % pts.length) + 1;
    indices[i * 3] = 0;
    indices[i * 3 + 1] = vi;
    indices[i * 3 + 2] = nextVi;
  }

  return {
    positions3d,
    normals3d,
    uvs,
    pinOffsets,
    indices,
    K,
    R: { r1: { x: 1, y: 0, z: 0 }, r2: { x: 0, y: 1, z: 0 }, r3: { x: 0, y: 0, z: 1 } },
    t: { x: 0, y: 0, z: 0 },
    isScreenSpace: true,
  };
}

export function buildWebGLScreenGeometry(
  geometry: ScreenGeometry,
  opts: BuildWebGLMeshOptions
): WebGLScreenGeometryData {
  const { photoWidth, photoHeight, cols, rows, cabW, cabH, focal35mm, lensSource } = opts;
  const K = computeIntrinsics(
    Math.max(1, photoWidth),
    Math.max(1, photoHeight),
    focal35mm ?? 26,
    lensSource ?? "assumed"
  );
  const lockFocal = lensSource === "exif" || lensSource === "vanishing_lines";
  const widthMm = Math.max(100, cols * cabW);
  const heightMm = Math.max(100, rows * cabH);

  let wings: WebGLWingMesh[] = [];
  let curveLimitedMessage: string | null = null;
  if (geometry.type === "flat" || geometry.type === "quadrilateral") {
    wings = [buildQuadWing(geometry.corners, widthMm, heightMm, K, 0, 1, lockFocal)];
  } else if (geometry.type === "curved") {
    const res = buildCurvedWing(geometry, cols, rows, cabW, cabH, K, focal35mm, lensSource);
    wings = [res.wing];
    curveLimitedMessage = res.limitMessage;
  } else if (geometry.type === "cylindrical") {
    wings = [buildCylindricalWing(geometry, rows, cabH, K, lockFocal)];
  } else if (geometry.type === "l-shape") {
    const ratio = Math.max(0.1, Math.min(0.9, geometry.splitRatio ?? 0.5));
    const leftW = Math.max(100, widthMm * ratio);
    const rightW = Math.max(100, widthMm * (1 - ratio));
    const lPose = solveLCornerPose(geometry.points, widthMm, heightMm, ratio, K, {
      w: cabW,
      h: cabH,
    });
    const leftCorners: CornerPoints = {
      topLeft: geometry.points.topLeft,
      topRight: geometry.points.spineTop,
      bottomRight: geometry.points.spineBottom,
      bottomLeft: geometry.points.bottomLeft,
    };
    const rightCorners: CornerPoints = {
      topLeft: geometry.points.spineTop,
      topRight: geometry.points.topRight,
      bottomRight: geometry.points.bottomRight,
      bottomLeft: geometry.points.spineBottom,
    };
    wings = [
      buildQuadWing(leftCorners, leftW, heightMm, lPose.left.K, 0, ratio, lockFocal, {
        R: lPose.left.R,
        t: lPose.left.t,
        refWidthMm: lPose.left.refWidthMm,
        refHeightMm: lPose.left.refHeightMm,
      }),
      buildQuadWing(rightCorners, rightW, heightMm, lPose.right.K, ratio, 1, lockFocal, {
        R: lPose.right.R,
        t: lPose.right.t,
        refWidthMm: lPose.right.refWidthMm,
        refHeightMm: lPose.right.refHeightMm,
      }),
    ];
  } else if (geometry.type === "custom") {
    const pts =
      geometry.points ||
      (geometry.corners
        ? [
            geometry.corners.topLeft,
            geometry.corners.topRight,
            geometry.corners.bottomRight,
            geometry.corners.bottomLeft,
          ]
        : []);
    wings = [buildCustomScreenSpaceWing(pts, K)];
  }

  const camCtx = {
    imageWidthPx: photoWidth,
    imageHeightPx: photoHeight,
    focal35mm,
    lensSource,
    cabW,
    cabH,
  };
  const flatPts = getGeometryPolygonPoints(geometry, cols, rows, camCtx);
  const borderPolygon: Point[] = [];
  for (let i = 0; i < flatPts.length; i += 2) {
    borderPolygon.push({ x: flatPts[i], y: flatPts[i + 1] });
  }

  return {
    wings,
    bounds: getGeometryBounds(geometry, cols, rows, camCtx),
    borderPolygon,
    curveLimitedMessage,
  };
}
