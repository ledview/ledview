import type { Point } from "@/types/editor";

export interface ViewTransform {
  viewScale: number;
  panOffset: Point;
  viewportW: number;
  viewportH: number;
  dpr: number;
}

export function clampDpr(rawDpr?: number): number {
  const val = typeof rawDpr === "number" && Number.isFinite(rawDpr) ? rawDpr : 1;
  return Math.max(1, Math.min(2, val));
}

export function createViewTransform(params: {
  containedScale: number;
  zoomLevel: number;
  panOffset: Point;
  viewportW: number;
  viewportH: number;
  dpr?: number;
}): ViewTransform {
  return {
    viewScale: Math.max(1e-4, params.containedScale * params.zoomLevel),
    panOffset: {
      x: Number.isFinite(params.panOffset.x) ? params.panOffset.x : 0,
      y: Number.isFinite(params.panOffset.y) ? params.panOffset.y : 0,
    },
    viewportW: Math.max(1, params.viewportW),
    viewportH: Math.max(1, params.viewportH),
    dpr: clampDpr(params.dpr),
  };
}

/**
 * Single source of truth for mapping image/photo pixels to CSS stage pixels
 * (used identically by Konva Stage and WebGL2 vertex shaders).
 */
export function photoToStagePx(photoPt: Point, vt: ViewTransform): Point {
  return {
    x: photoPt.x * vt.viewScale + vt.panOffset.x,
    y: photoPt.y * vt.viewScale + vt.panOffset.y,
  };
}

/**
 * Single source of truth for mapping CSS stage pixels to image/photo pixels.
 */
export function stageToPhotoPx(stagePt: Point, vt: ViewTransform): Point {
  const safeScale = Math.max(1e-4, vt.viewScale);
  return {
    x: (stagePt.x - vt.panOffset.x) / safeScale,
    y: (stagePt.y - vt.panOffset.y) / safeScale,
  };
}

/**
 * Computes WebGL physical backing dimensions matching exact CSS stage size and clamped DPR.
 */
export function getBackingCanvasSize(vt: ViewTransform): { width: number; height: number } {
  return {
    width: Math.max(1, Math.round(vt.viewportW * vt.dpr)),
    height: Math.max(1, Math.round(vt.viewportH * vt.dpr)),
  };
}
