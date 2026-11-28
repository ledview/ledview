import type { Point, CornerPoints, LensSource } from "../../types/editor";
import type { DeformableMesh } from "../../types/geometry";
import {
  buildColumnSubdivisionAnglesDeg,
  clampEllipseOpenness,
  defaultEllipseOpennessFromPhoto,
  evaluateColumnSilhouettePoint,
} from "./columnMath";

/**
 * Generates closed-form front-half (-90°..+90°) cylinder DeformableMesh:
 * - x(phi) = cx + r*sin(phi)
 * - y_top(phi) = y_top_center - k*r*cos(phi)
 * - y_bottom(phi) = y_bottom_center - k*r*cos(phi)
 * - Texture u = (phi + spin) / 360° wrapping continuously around full circumference
 * - Back half hidden; each segment <= 12° and every cabinet seam falls on a column boundary.
 */
export function generateCylindricalMesh(
  corners: CornerPoints,
  _curveIntensity: number = 45,
  _resolution: number = 8,
  _radiusMm?: number,
  _heightMm: number = 3000,
  wrapAngleDeg: number = 0,
  _imageWidthPx?: number,
  imageHeightPx?: number,
  _focal35mm?: number,
  _lensSource?: LensSource,
  cols: number = 8,
  rows: number = 5,
  ellipseOpenness?: number
): DeformableMesh {
  void _curveIntensity;
  void _resolution;
  void _radiusMm;
  void _heightMm;
  void _imageWidthPx;
  void _focal35mm;
  void _lensSource;

  const openness = clampEllipseOpenness(
    ellipseOpenness ?? defaultEllipseOpennessFromPhoto(corners, imageHeightPx ?? 900)
  );
  const { phisDeg } = buildColumnSubdivisionAnglesDeg(cols, wrapAngleDeg);
  const uSegs = phisDeg.length - 1;
  const vSegs = Math.max(4, Math.min(24, rows * 2));
  const spinNorm = ((wrapAngleDeg % 360) + 360) % 360;

  const vertices: Point[] = [];
  const uvs: Point[] = [];
  const indices: [number, number, number][] = [];

  for (let j = 0; j <= vSegs; j++) {
    const v = j / vSegs;
    for (let i = 0; i <= uSegs; i++) {
      const phiDeg = phisDeg[i];
      const pt = evaluateColumnSilhouettePoint(corners, openness, phiDeg, v);
      const u = (phiDeg + spinNorm) / 360;
      vertices.push({
        x: Math.round(pt.x * 100) / 100,
        y: Math.round(pt.y * 100) / 100,
      });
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
