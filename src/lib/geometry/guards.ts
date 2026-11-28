import type {
  CornerPoints,
  Point,
  LedScreenConfig,
  ScaleSource,
  LensSource,
  CameraConfidence,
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
 * Clamps a corner handle so it cannot leave the photo by more than `marginRatio` (default 20%).
 */
export function clampHandleToPhotoMargin(
  pt: Point,
  photoWidth: number,
  photoHeight: number,
  marginRatio: number = 0.2
): Point {
  const minX = -photoWidth * marginRatio;
  const maxX = photoWidth * (1 + marginRatio);
  const minY = -photoHeight * marginRatio;
  const maxY = photoHeight * (1 + marginRatio);
  return {
    x: Math.max(minX, Math.min(maxX, pt.x)),
    y: Math.max(minY, Math.min(maxY, pt.y)),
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
