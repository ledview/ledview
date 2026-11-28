import type {
  CornerPoints,
  Point,
  LedScreenConfig,
  ScaleSource,
  LensSource,
  CameraConfidence,
  ScreenGeometry,
} from "../../types/editor";
import { computeIntrinsics } from "../camera/intrinsics";
import {
  solvePlanePose,
  solveLCornerPose,
  type CornerResidual,
} from "../camera/planePose";
import {
  snapCabinetLayoutToAspect,
  type SnappedCabinetLayout,
} from "../camera/aspectRecovery";
import { computeFocalFromVanishingLines } from "../camera/vanishing";
import { loadCatalog, getProductById } from "../hardware/catalog";

/**
 * Checks whether 4 ordered corners (TL -> TR -> BR -> BL) form a strictly
 * convex, non-self-intersecting quadrilateral.
 */
export function isConvexQuad(corners: CornerPoints): boolean {
  const pts = [corners.topLeft, corners.topRight, corners.bottomRight, corners.bottomLeft];
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    const c = pts[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-4) return false; // collinear / degenerate
    const curSign = cross > 0 ? 1 : -1;
    if (sign === 0) {
      sign = curSign;
    } else if (sign !== curSign) {
      return false; // concave or self-intersecting
    }
  }
  return true;
}

/**
 * Clamps a corner handle so it cannot leave the photo by more than `marginRatio` (default 10%).
 */
export function clampHandleToPhotoMargin(
  pt: Point,
  photoWidth: number,
  photoHeight: number,
  marginRatio: number = 0.1
): Point {
  const minX = -photoWidth * marginRatio;
  const maxX = photoWidth * (1 + marginRatio);
  const minY = -photoHeight * marginRatio;
  const maxY = photoHeight * (1 + marginRatio);
  return {
    x: Math.max(minX, Math.min(maxX, Number.isFinite(pt.x) ? pt.x : photoWidth / 2)),
    y: Math.max(minY, Math.min(maxY, Number.isFinite(pt.y) ? pt.y : photoHeight / 2)),
  };
}

function getAllHandlePointsFromGeometry(geom: ScreenGeometry): Point[] {
  if (geom.type === "l-shape") {
    const p = geom.points;
    return [p.topLeft, p.spineTop, p.topRight, p.bottomRight, p.spineBottom, p.bottomLeft];
  }
  if (geom.type === "custom") {
    if (geom.points && geom.points.length > 0) return geom.points;
    if (geom.corners) {
      return [
        geom.corners.topLeft,
        geom.corners.topRight,
        geom.corners.bottomRight,
        geom.corners.bottomLeft,
      ];
    }
    return [];
  }
  const c = geom.corners;
  return [c.topLeft, c.topRight, c.bottomRight, c.bottomLeft];
}

function mapGeometryPoints(
  geom: ScreenGeometry,
  fn: (pt: Point) => Point
): ScreenGeometry {
  if (geom.type === "l-shape") {
    const p = geom.points;
    return {
      ...geom,
      points: {
        topLeft: fn(p.topLeft),
        spineTop: fn(p.spineTop),
        topRight: fn(p.topRight),
        bottomRight: fn(p.bottomRight),
        spineBottom: fn(p.spineBottom),
        bottomLeft: fn(p.bottomLeft),
      },
    };
  }
  if (geom.type === "custom") {
    const pts = (geom.points ?? []).map(fn);
    const corners = geom.corners
      ? {
          topLeft: fn(geom.corners.topLeft),
          topRight: fn(geom.corners.topRight),
          bottomRight: fn(geom.corners.bottomRight),
          bottomLeft: fn(geom.corners.bottomLeft),
        }
      : undefined;
    return { ...geom, points: pts, corners };
  }
  const c = geom.corners;
  return {
    ...geom,
    corners: {
      topLeft: fn(c.topLeft),
      topRight: fn(c.topRight),
      bottomRight: fn(c.bottomRight),
      bottomLeft: fn(c.bottomLeft),
    },
  };
}

/**
 * Fits a scaled ScreenGeometry proportionally inside `[0, photoW] x [0, photoH]`
 * (keeping handles within a 4% safe inset inside the photo so aspect ratio holds without flying off-screen).
 */
export function fitGeometryHandlesInsidePhoto(
  geom: ScreenGeometry,
  photoW: number,
  photoH: number,
  marginInsetRatio: number = 0.04
): ScreenGeometry {
  const pts = getAllHandlePointsFromGeometry(geom);
  if (pts.length === 0 || photoW <= 0 || photoH <= 0) return geom;

  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const insetX = photoW * marginInsetRatio;
  const insetY = photoH * marginInsetRatio;
  const availW = Math.max(40, photoW - insetX * 2);
  const availH = Math.max(40, photoH - insetY * 2);
  const curW = Math.max(1, maxX - minX);
  const curH = Math.max(1, maxY - minY);

  const shrink = Math.min(1, availW / curW, availH / curH);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const scaledW = curW * shrink;
  const scaledH = curH * shrink;

  // Shift center only as much as necessary to stay completely inside the photo frame
  const targetCx = Math.max(insetX + scaledW / 2, Math.min(photoW - insetX - scaledW / 2, cx));
  const targetCy = Math.max(insetY + scaledH / 2, Math.min(photoH - insetY - scaledH / 2, cy));

  return mapGeometryPoints(geom, (p) => ({
    x: Math.round(targetCx + (p.x - cx) * shrink),
    y: Math.round(targetCy + (p.y - cy) * shrink),
  }));
}

/**
 * Runtime keep-in-view guard:
 * - Clamps every handle to photo + 10% margin.
 * - Ensures screen centroid stays inside `[0, photoW] x [0, photoH]`.
 */
export function guardGeometryInPhoto(
  geom: ScreenGeometry,
  photoW: number,
  photoH: number
): { geometry: ScreenGeometry; adjusted: boolean } {
  if (photoW <= 0 || photoH <= 0) return { geometry: geom, adjusted: false };
  const pts = getAllHandlePointsFromGeometry(geom);
  if (pts.length === 0) return { geometry: geom, adjusted: false };

  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const p of pts) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      return { geometry: fitGeometryHandlesInsidePhoto(geom, photoW, photoH), adjusted: true };
    }
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const marginX = photoW * 0.0;
  const marginY = photoH * 0.0;
  const outOfMargin =
    minX < -marginX ||
    maxX > photoW + marginX ||
    minY < -marginY ||
    maxY > photoH + marginY;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const centerOutside = cx < 0 || cx > photoW || cy < 0 || cy > photoH;

  if (!outOfMargin && !centerOutside) {
    return { geometry: geom, adjusted: false };
  }

  // First translate cleanly back inside [0..photoW] x [0..photoH] if span fits, otherwise fit proportionally
  if (maxX - minX <= photoW && maxY - minY <= photoH) {
    const dx = minX < 0 ? -minX : maxX > photoW ? photoW - maxX : 0;
    const dy = minY < 0 ? -minY : maxY > photoH ? photoH - maxY : 0;
    const translated = mapGeometryPoints(geom, (p) => ({
      x: Math.max(0, Math.min(photoW, Math.round(p.x + dx))),
      y: Math.max(0, Math.min(photoH, Math.round(p.y + dy))),
    }));
    return { geometry: translated, adjusted: true };
  }

  return {
    geometry: fitGeometryHandlesInsidePhoto(geom, photoW, photoH, 0.04),
    adjusted: true,
  };
}

/**
 * Enforces minimum 1-cabinet physical size.
 */
export function clampPhysicalSpecToMinCabinet(
  widthMm: number,
  heightMm: number,
  cabW: number,
  cabH: number
): { widthMm: number; heightMm: number } {
  return {
    widthMm: Math.max(cabW, Number.isFinite(widthMm) ? widthMm : cabW),
    heightMm: Math.max(cabH, Number.isFinite(heightMm) ? heightMm : cabH),
  };
}

export interface ReliabilitySummary {
  scaleSource: ScaleSource;
  scaleLabel: string;
  lensSource: LensSource;
  focal35mm: number;
  lensLabel: string;
  cameraConfidence: CameraConfidence;
  reprojectionRmsPx: number;
  formattedError: string;
  recoveredAspect: number;
  buildableAspect: number;
  snappedLayout?: SnappedCabinetLayout;
  cornerResiduals: CornerResidual[];
  worstCorner?: CornerResidual;
  spineResidualPx?: number;
  cornerAngleDeg?: number;
  showIndicativeBanner: boolean;
}

/**
 * Computes the reliability badge & export banner status for a screen.
 */
export function computeReliabilitySummary(
  screen: LedScreenConfig,
  photoWidth: number,
  photoHeight: number
): ReliabilitySummary {
  const scaleSource: ScaleSource =
    screen.scaleSource ??
    (screen.scaleBadge?.toLowerCase().includes("reference")
      ? "reference"
      : screen.scaleBadge?.toLowerCase().includes("quick")
      ? "quick"
      : "none");

  const scaleLabel =
    scaleSource === "reference"
      ? "Reference"
      : scaleSource === "quick"
      ? "Quick"
      : "Not set";

  let lensSource: LensSource = screen.lensSource ?? "assumed";
  let focalMm = screen.focal35mm ?? 26;

  if (screen.vanishingLines && photoWidth > 0 && photoHeight > 0 && lensSource !== "exif") {
    const vl = computeFocalFromVanishingLines(screen.vanishingLines, photoWidth, photoHeight);
    if (vl.ok) {
      focalMm = vl.focal35mm;
      lensSource = "vanishing_lines";
    } else {
      focalMm = vl.focal35mm;
      lensSource = "assumed";
    }
  }

  const formatLensLabel = (src: LensSource, f: number) => {
    if (src === "vanishing_lines") return `From vanishing lines (${f.toFixed(1)}mm eq)`;
    if (src === "exif") return `EXIF (${Math.round(f)}mm eq)`;
    if (src === "estimated") return `Estimated (${f.toFixed(1)}mm eq)`;
    return `Assumed (${Math.round(f)}mm eq)`;
  };

  let cameraConfidence: CameraConfidence = screen.cameraConfidence ?? "medium";
  let reprojectionRmsPx = screen.reprojectionRmsPx ?? 0;
  let formattedError = "< 0.05 px (4 points define the fit)";
  let cornerResiduals: CornerResidual[] = [];
  let worstCorner: CornerResidual | undefined;
  let spineResidualPx: number | undefined;
  let cornerAngleDeg: number | undefined;

  const catalog = loadCatalog();
  const product = getProductById(catalog, screen.productId);
  const geom = screen.geometry;
  const widthMm = screen.physicalSpec?.widthMm ?? 4000;
  const heightMm = screen.physicalSpec?.heightMm ?? 2250;
  let recoveredAspect = Number((widthMm / Math.max(1, heightMm)).toFixed(4));
  let snappedLayout = snapCabinetLayoutToAspect(
    recoveredAspect,
    widthMm,
    product.cabinetMm.w,
    product.cabinetMm.h
  );

  const hasExtraPoints = Boolean(
    screen.vanishingLines && lensSource === "vanishing_lines" ||
      (screen.referencePoints && screen.referencePoints.length >= 2)
  );

  if (photoWidth > 0 && photoHeight > 0) {
    const K = computeIntrinsics(photoWidth, photoHeight, focalMm, lensSource);

    if (geom.type === "flat" || geom.type === "curved" || geom.type === "cylindrical" || geom.type === "quadrilateral") {
      const pose = solvePlanePose(geom.corners, widthMm, heightMm, K, {
        useRecoveredAspect: true,
        hasExtraPoints,
        lockFocal: lensSource !== "assumed",
        cabinetMm: product.cabinetMm,
      });
      cameraConfidence = pose.confidence;
      reprojectionRmsPx = pose.reprojectionRmsPx;
      formattedError = pose.formattedError;
      recoveredAspect = pose.recoveredAspect;
      if (pose.snappedLayout) snappedLayout = pose.snappedLayout;
      cornerResiduals = pose.cornerResiduals;
      worstCorner = pose.worstCorner;
      focalMm = pose.K.focal35mm;
      lensSource = pose.K.lensSource;
    } else if (geom.type === "l-shape") {
      const lPose = solveLCornerPose(
        geom.points,
        widthMm,
        heightMm,
        geom.splitRatio ?? 0.5,
        K,
        product.cabinetMm
      );
      cameraConfidence = lPose.confidence;
      reprojectionRmsPx = lPose.reprojectionRmsPx;
      formattedError = lPose.formattedError;
      spineResidualPx = lPose.spineResidualPx;
      cornerAngleDeg = lPose.cornerAngleDeg;
      recoveredAspect = Number((lPose.recoveredAspectLeft + lPose.recoveredAspectRight).toFixed(4));
      snappedLayout = snapCabinetLayoutToAspect(
        recoveredAspect,
        widthMm,
        product.cabinetMm.w,
        product.cabinetMm.h
      );
      cornerResiduals = lPose.cornerResiduals;
      worstCorner = lPose.worstCorner;
    }
  }

  const showIndicativeBanner = cameraConfidence === "low" || scaleSource === "none";

  return {
    scaleSource,
    scaleLabel,
    lensSource,
    focal35mm: Number(focalMm.toFixed(2)),
    lensLabel: formatLensLabel(lensSource, focalMm),
    cameraConfidence,
    reprojectionRmsPx,
    formattedError,
    recoveredAspect,
    buildableAspect: snappedLayout.buildableAspect,
    snappedLayout,
    cornerResiduals,
    worstCorner,
    spineResidualPx,
    cornerAngleDeg,
    showIndicativeBanner,
  };
}
