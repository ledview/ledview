import type { OcclusionMask, Point } from "../../types/editor";

export interface OcclusionBounds {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

export function clampFeatherPx(featherPx: number): number {
  if (!Number.isFinite(featherPx)) return 0;
  return Math.max(0, Math.min(4, featherPx));
}

/**
 * Renders a screen layer into an offscreen canvas, punches out the union of
 * occlusion masks using `destination-out` (with 0-4 px feather), and composites
 * the masked layer onto `ctx`.
 * When `masks` is empty or has no valid >=3-point polygons, draws directly to `ctx`.
 */
export function applyOcclusionMasks(
  ctx: CanvasRenderingContext2D,
  masks: OcclusionMask[] | undefined,
  bounds: OcclusionBounds,
  drawScreenFn: (targetCtx: CanvasRenderingContext2D) => void
): void {
  const validMasks = (masks ?? []).filter((m) => m.points && m.points.length >= 3);
  if (validMasks.length === 0 || typeof document === "undefined") {
    drawScreenFn(ctx);
    return;
  }

  const pad = 16;
  const offX = Math.floor(bounds.minX - pad);
  const offY = Math.floor(bounds.minY - pad);
  const offW = Math.max(1, Math.ceil(bounds.width + pad * 2));
  const offH = Math.max(1, Math.ceil(bounds.height + pad * 2));

  const offscreen = document.createElement("canvas");
  offscreen.width = offW;
  offscreen.height = offH;
  const offCtx = offscreen.getContext("2d");
  if (!offCtx) {
    drawScreenFn(ctx);
    return;
  }

  // 1. Draw the screen layer in offscreen coordinates
  offCtx.save();
  offCtx.translate(-offX, -offY);
  drawScreenFn(offCtx);
  offCtx.restore();

  // 2. Punch out the union of all occlusion polygons
  offCtx.save();
  offCtx.translate(-offX, -offY);
  offCtx.globalCompositeOperation = "destination-out";
  offCtx.fillStyle = "#000000";

  for (const mask of validMasks) {
    const feather = clampFeatherPx(mask.featherPx ?? 0);
    offCtx.save();
    if (feather > 0) {
      offCtx.filter = `blur(${feather}px)`;
    }
    offCtx.beginPath();
    offCtx.moveTo(mask.points[0].x, mask.points[0].y);
    for (let i = 1; i < mask.points.length; i++) {
      offCtx.lineTo(mask.points[i].x, mask.points[i].y);
    }
    offCtx.closePath();
    offCtx.fill();
    offCtx.restore();
  }

  offCtx.restore();

  // 3. Composite masked screen back onto target canvas
  ctx.drawImage(offscreen, offX, offY);
}

/**
 * Ray-casting point-in-polygon check (useful for tests and hit-testing).
 */
export function isPointInPolygon(pt: Point, polygon: Point[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
