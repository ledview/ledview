import type { CornerPoints, Point } from "@/types/editor";
import type { Product } from "@/lib/hardware/catalog";

export const MAX_COLUMN_OPENNESS = 0.35;
export const DEFAULT_RIGID_COLUMN_MAX_ANGLE_DEG = 15;

export interface ColumnPhysicalSpec {
  cols: number;
  cabW: number;
  circumferenceMm: number;
  diameterMm: number;
  radiusMm: number;
  anglePerCabinetRad: number;
  anglePerCabinetDeg: number;
  isFlexibleProduct: boolean;
  rigidLimitDeg: number | null;
  exceedsFacetAngleLimit: boolean;
}

/**
 * Computes apparent elliptical rim openness k in [0.06, 0.35] from screen vertical placement in the photo.
 * Bounded at 0.18 initially so shape switching stays smoothly inside +/-25% apparent height.
 */
export function defaultEllipseOpennessFromPhoto(
  corners: CornerPoints,
  imageHeightPx: number = 900
): number {
  const cy =
    (corners.topLeft.y +
      corners.topRight.y +
      corners.bottomLeft.y +
      corners.bottomRight.y) /
    4;
  const normOffset = Math.abs(cy / Math.max(1, imageHeightPx) - 0.5);
  const raw = 0.08 + normOffset * 0.24;
  return Number(Math.max(0.06, Math.min(0.18, raw)).toFixed(3));
}

export function clampEllipseOpenness(openness?: number): number {
  if (typeof openness !== "number" || !Number.isFinite(openness)) return 0.14;
  return Math.max(0, Math.min(MAX_COLUMN_OPENNESS, openness));
}

/**
 * Snaps desired circumference or diameter (mm) cleanly to whole cabinets around the column.
 */
export function snapCircumferenceToCabinets(
  targetCircumferenceMm: number,
  cabW: number,
  minCols: number = 3
): { cols: number; snappedCircumferenceMm: number; snappedDiameterMm: number } {
  const safeCabW = Math.max(50, cabW);
  const cols = Math.max(minCols, Math.round(Math.max(safeCabW, targetCircumferenceMm) / safeCabW));
  const snappedCircumferenceMm = cols * safeCabW;
  const snappedDiameterMm = snappedCircumferenceMm / Math.PI;
  return {
    cols,
    snappedCircumferenceMm: Math.round(snappedCircumferenceMm),
    snappedDiameterMm: Math.round(snappedDiameterMm),
  };
}

export function snapDiameterToCabinets(
  targetDiameterMm: number,
  cabW: number,
  minCols: number = 3
): { cols: number; snappedCircumferenceMm: number; snappedDiameterMm: number } {
  return snapCircumferenceToCabinets(Math.PI * Math.max(50, targetDiameterMm), cabW, minCols);
}

/**
 * Closed-form column hardware & facet polygon geometry.
 */
export function computeColumnPhysicalModel(
  cols: number,
  cabW: number,
  product: Pick<Product, "environment" | "maxLockAngleDeg">
): ColumnPhysicalSpec {
  const safeCols = Math.max(1, Math.round(cols));
  const safeCabW = Math.max(50, cabW);
  const circumferenceMm = safeCols * safeCabW;
  const diameterMm = circumferenceMm / Math.PI;
  const radiusMm = diameterMm / 2;
  const anglePerCabinetRad = safeCabW / Math.max(1, radiusMm);
  const anglePerCabinetDeg = (anglePerCabinetRad * 180) / Math.PI;
  const isFlexibleProduct = product.environment === "flexible";
  const rigidLimitDeg = isFlexibleProduct ? null : DEFAULT_RIGID_COLUMN_MAX_ANGLE_DEG;
  const exceedsFacetAngleLimit =
    rigidLimitDeg !== null && anglePerCabinetDeg > rigidLimitDeg + 1e-6;

  return {
    cols: safeCols,
    cabW: safeCabW,
    circumferenceMm: Number(circumferenceMm.toFixed(2)),
    diameterMm: Number(diameterMm.toFixed(2)),
    radiusMm: Number(radiusMm.toFixed(2)),
    anglePerCabinetRad: Number(anglePerCabinetRad.toFixed(6)),
    anglePerCabinetDeg: Number(anglePerCabinetDeg.toFixed(2)),
    isFlexibleProduct,
    rigidLimitDeg,
    exceedsFacetAngleLimit,
  };
}

/**
 * Builds ascending phi sample angles in [-90°, +90°] such that:
 * 1. Every cabinet boundary angle around 360° ((phi + spin) mod (360/cols) == 0) is an exact vertex.
 * 2. Every angular segment delta is strictly <= 12° (<= 11.9°).
 */
export function buildColumnSubdivisionAnglesDeg(
  cols: number,
  spinDeg: number = 0
): { phisDeg: number[]; cabinetSeamAnglesDeg: number[] } {
  const safeCols = Math.max(1, Math.round(cols));
  const stepPerColDeg = 360 / safeCols;
  const spinNorm = ((spinDeg % stepPerColDeg) + stepPerColDeg) % stepPerColDeg;

  const boundaries = new Set<number>([-90, 90]);
  const seamList: number[] = [];

  // Include all k * stepPerColDeg - spinNorm intersecting [-90, 90]
  const kMin = Math.floor((-90 + spinNorm) / stepPerColDeg) - 1;
  const kMax = Math.ceil((90 + spinNorm) / stepPerColDeg) + 1;
  for (let k = kMin; k <= kMax; k++) {
    const phi = k * stepPerColDeg - spinNorm;
    if (phi > -90 + 1e-4 && phi < 90 - 1e-4) {
      const cleanPhi = Number(phi.toFixed(6));
      boundaries.add(cleanPhi);
      seamList.push(cleanPhi);
    }
  }

  const sortedBounds = Array.from(boundaries).sort((a, b) => a - b);
  const phisDeg: number[] = [sortedBounds[0]];
  const maxStepDeg = 11.9;

  for (let i = 0; i < sortedBounds.length - 1; i++) {
    const a = sortedBounds[i];
    const b = sortedBounds[i + 1];
    const span = b - a;
    if (span <= 1e-5) continue;
    const subCount = Math.max(1, Math.ceil(span / maxStepDeg));
    for (let s = 1; s <= subCount; s++) {
      phisDeg.push(Number((a + (span * s) / subCount).toFixed(6)));
    }
  }

  return { phisDeg, cabinetSeamAnglesDeg: seamList.sort((a, b) => a - b) };
}

/**
 * Evaluates closed-form front-half cylinder silhouette point at angle phiDeg in [-90, 90]
 * and normalized height v in [0, 1] (0 = top edge, 1 = bottom edge):
 * - Upright silhouette: x(phi) = cx + r*sin(phi), y(phi) = y_center(v) - k*r*cos(phi)
 * - Handles arbitrary perspective/tilted 4 silhouette handles continuously (TL, TR, BL, BR at phi = +/-90°).
 */
export function evaluateColumnSilhouettePoint(
  corners: CornerPoints,
  openness: number,
  phiDeg: number,
  v: number
): Point {
  const k = clampEllipseOpenness(openness);
  const phiRad = (phiDeg * Math.PI) / 180;
  const sinPhi = Math.sin(phiRad);
  const cosPhi = Math.cos(phiRad);

  const cxTop = (corners.topLeft.x + corners.topRight.x) / 2;
  const cyTop = (corners.topLeft.y + corners.topRight.y) / 2;
  const dxTop = corners.topRight.x - corners.topLeft.x;
  const dyTop = corners.topRight.y - corners.topLeft.y;
  const wTop = Math.max(1, Math.hypot(dxTop, dyTop));
  const rTop = wTop / 2;

  const cxBot = (corners.bottomLeft.x + corners.bottomRight.x) / 2;
  const cyBot = (corners.bottomLeft.y + corners.bottomRight.y) / 2;
  const dxBot = corners.bottomRight.x - corners.bottomLeft.x;
  const dyBot = corners.bottomRight.y - corners.bottomLeft.y;
  const wBot = Math.max(1, Math.hypot(dxBot, dyBot));
  const rBot = wBot / 2;

  const cx = cxTop * (1 - v) + cxBot * v;
  const cy = cyTop * (1 - v) + cyBot * v;
  const r = rTop * (1 - v) + rBot * v;

  // Unit horizontal tangent across silhouette (1,0 when upright)
  const ux = (dxTop / wTop) * (1 - v) + (dxBot / wBot) * v;
  const uy = (dyTop / wTop) * (1 - v) + (dyBot / wBot) * v;
  const uLen = Math.hypot(ux, uy) || 1;
  const tx = ux / uLen;
  const ty = uy / uLen;

  // Unit vertical rim axis pointing toward -Y when upright: eUp = (ty, -tx)
  const ex = ty;
  const ey = -tx;

  return {
    x: cx + r * sinPhi * tx + k * r * cosPhi * ex,
    y: cy + r * sinPhi * ty + k * r * cosPhi * ey,
  };
}

export interface ColumnAspectCheck {
  isOff: boolean;
  silhouetteAspect: number;
  physicalAspect: number;
  mismatchRatio: number;
}

/**
 * Compares the dragged silhouette width:height ratio against physical Diameter:Height.
 */
export function checkColumnSilhouetteAspectMismatch(
  corners: CornerPoints,
  diameterMm: number,
  heightMm: number,
  threshold: number = 0.15
): ColumnAspectCheck {
  const wTop = Math.hypot(corners.topRight.x - corners.topLeft.x, corners.topRight.y - corners.topLeft.y);
  const wBot = Math.hypot(corners.bottomRight.x - corners.bottomLeft.x, corners.bottomRight.y - corners.bottomLeft.y);
  const hLeft = Math.hypot(corners.bottomLeft.x - corners.topLeft.x, corners.bottomLeft.y - corners.topLeft.y);
  const hRight = Math.hypot(corners.bottomRight.x - corners.topRight.x, corners.bottomRight.y - corners.topRight.y);

  const silW = Math.max(1, (wTop + wBot) / 2);
  const silH = Math.max(1, (hLeft + hRight) / 2);
  const silhouetteAspect = silW / silH;
  const physicalAspect = Math.max(1, diameterMm) / Math.max(1, heightMm);
  const mismatchRatio = Math.abs(silhouetteAspect - physicalAspect) / Math.max(0.01, physicalAspect);

  return {
    isOff: mismatchRatio > threshold,
    silhouetteAspect: Number(silhouetteAspect.toFixed(4)),
    physicalAspect: Number(physicalAspect.toFixed(4)),
    mismatchRatio: Number(mismatchRatio.toFixed(4)),
  };
}

/**
 * Adjusts column silhouette corners around their center so width:height equals Diameter:Height,
 * preserving silhouette height (or preserving area if preserveArea is true).
 */
export function matchColumnCornersToRatio(
  corners: CornerPoints,
  diameterMm: number,
  heightMm: number,
  preserveArea: boolean = false
): CornerPoints {
  const cx = (corners.topLeft.x + corners.topRight.x + corners.bottomLeft.x + corners.bottomRight.x) / 4;
  const cy = (corners.topLeft.y + corners.topRight.y + corners.bottomLeft.y + corners.bottomRight.y) / 4;

  const wTop = Math.hypot(corners.topRight.x - corners.topLeft.x, corners.topRight.y - corners.topLeft.y);
  const wBot = Math.hypot(corners.bottomRight.x - corners.bottomLeft.x, corners.bottomRight.y - corners.bottomLeft.y);
  const hLeft = Math.hypot(corners.bottomLeft.x - corners.topLeft.x, corners.bottomLeft.y - corners.topLeft.y);
  const hRight = Math.hypot(corners.bottomRight.x - corners.topRight.x, corners.bottomRight.y - corners.topRight.y);

  const curW = Math.max(8, (wTop + wBot) / 2);
  const curH = Math.max(8, (hLeft + hRight) / 2);
  const targetRatio = Math.max(1, diameterMm) / Math.max(1, heightMm);

  let nextW: number;
  let nextH: number;
  if (preserveArea) {
    const area = curW * curH;
    nextH = Math.max(16, Math.sqrt(area / targetRatio));
    nextW = Math.max(16, nextH * targetRatio);
  } else {
    nextH = curH;
    nextW = Math.max(16, curH * targetRatio);
  }

  return {
    topLeft: { x: cx - nextW / 2, y: cy - nextH / 2 },
    topRight: { x: cx + nextW / 2, y: cy - nextH / 2 },
    bottomLeft: { x: cx - nextW / 2, y: cy + nextH / 2 },
    bottomRight: { x: cx + nextW / 2, y: cy + nextH / 2 },
  };
}
