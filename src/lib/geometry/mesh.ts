import type { DeformableMesh } from "@/types/geometry";

/**
 * Draws a source triangle (u0, v0), (u1, v1), (u2, v2) in image pixel coordinates
 * mapped to destination triangle (x0, y0), (x1, y1), (x2, y2) on the canvas.
 * Uses closed-form 2D affine matrix transformation with canvas clipping.
 */
export function renderAffineTriangle(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  u2: number,
  v2: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): void {
  const delta = u0 * (v1 - v2) - v0 * (u1 - u2) + (u1 * v2 - u2 * v1);
  if (Math.abs(delta) < 1e-6) return;

  const a = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / delta;
  const b = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / delta;
  const c = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / delta;
  const d = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / delta;
  const e =
    (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / delta;
  const f =
    (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / delta;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.closePath();
  ctx.clip();

  ctx.transform(a, b, c, d, e, f);
  const iw = (image as HTMLImageElement).naturalWidth || (image as HTMLCanvasElement).width || 0;
  if (iw > 0) {
    const minU = Math.min(u0, u1, u2);
    const maxU = Math.max(u0, u1, u2);
    const minTile = Math.floor(minU / iw);
    const maxTile = Math.floor(maxU / iw);
    for (let tile = minTile; tile <= maxTile; tile++) {
      ctx.drawImage(image, tile * iw, 0);
    }
  } else {
    ctx.drawImage(image, 0, 0);
  }
  ctx.restore();
}

/**
 * Generalized mesh rendering engine.
 * Renders any DeformableMesh onto the 2D canvas context using triangular piecewise affine mapping.
 * Automatically clips to boundaryPath for clean anti-aliased perimeter edges.
 */
export function renderDeformableMesh(
  ctx: CanvasRenderingContext2D,
  element: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  mesh: DeformableMesh
): void {
  if (sourceWidth <= 0 || sourceHeight <= 0) return;
  if (mesh.vertices.length === 0 || mesh.indices.length === 0) return;

  ctx.save();

  // 1. Clip outer boundary perimeter if defined
  if (mesh.boundaryPath.length >= 3) {
    ctx.beginPath();
    ctx.moveTo(mesh.boundaryPath[0].x, mesh.boundaryPath[0].y);
    for (let i = 1; i < mesh.boundaryPath.length; i++) {
      ctx.lineTo(mesh.boundaryPath[i].x, mesh.boundaryPath[i].y);
    }
    ctx.closePath();
    ctx.clip();
  }

  // 2. Render each triangular patch
  for (let i = 0; i < mesh.indices.length; i++) {
    const [i0, i1, i2] = mesh.indices[i];
    const p0 = mesh.vertices[i0];
    const p1 = mesh.vertices[i1];
    const p2 = mesh.vertices[i2];

    const uv0 = mesh.uvs[i0];
    const uv1 = mesh.uvs[i1];
    const uv2 = mesh.uvs[i2];

    renderAffineTriangle(
      ctx,
      element,
      uv0.x * sourceWidth,
      uv0.y * sourceHeight,
      uv1.x * sourceWidth,
      uv1.y * sourceHeight,
      uv2.x * sourceWidth,
      uv2.y * sourceHeight,
      p0.x,
      p0.y,
      p1.x,
      p1.y,
      p2.x,
      p2.y
    );
  }

  ctx.restore();
}
