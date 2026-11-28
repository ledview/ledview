import type { Point, CornerPoints } from "@/types/editor";
import {
  renderAffineTriangle,
  renderDeformableMesh,
} from "@/lib/geometry/mesh";
import {
  interpolateQuad,
  generateQuadMesh,
  createQuadGeometry,
  getScreenCorners,
  translateCorners,
  createDefaultCorners,
  getQuadBounds,
  getQuadCenter,
  rotateCornersAroundCenter,
  scaleCornersAroundCenter,
  getQuadPolygonPoints,
  getPerspectiveGridLines,
} from "@/lib/geometry/quad";
import {
  generateCurvedMesh,
  getCurvedArcHandles,
  calculateCurvatureFromHandleDrag,
} from "@/lib/geometry/curved";
import { generateCylindricalMesh } from "@/lib/geometry/cylindrical";
import { generateLShapeMesh, getLShapeBounds, translateLShapePoints } from "@/lib/geometry/lshape";
import { convertScreenGeometry } from "@/lib/geometry/convert";
import { scaleGeometry, scaleGeometryAxes, rotateGeometry } from "@/lib/geometry/transform";
import {
  generateMeshForGeometry,
  getGeometryPolygonPoints,
  getGeometryBounds,
  getGeometryCenter,
  getGeometryGridLines,
} from "@/lib/geometry/meshEngine";
import {
  addPointToCustomPolygon,
  removePointFromCustomPolygon,
  createTrianglePreset,
  createQuadPreset,
  createChevronPreset,
  createHexagonPreset,
  getCustomPolygonBounds,
} from "@/lib/geometry/custom";
import { getGeometryShapeType } from "@/types/geometry";

export type { Point, CornerPoints };
export {
  renderAffineTriangle,
  renderDeformableMesh,
  interpolateQuad,
  generateQuadMesh,
  createQuadGeometry,
  getScreenCorners,
  translateCorners,
  createDefaultCorners,
  getQuadBounds,
  getQuadCenter,
  rotateCornersAroundCenter,
  scaleCornersAroundCenter,
  scaleGeometry,
  scaleGeometryAxes,
  rotateGeometry,
  getQuadPolygonPoints,
  getPerspectiveGridLines,
  generateCurvedMesh,
  getCurvedArcHandles,
  calculateCurvatureFromHandleDrag,
  generateCylindricalMesh,
  generateLShapeMesh,
  getLShapeBounds,
  translateLShapePoints,
  convertScreenGeometry,
  generateMeshForGeometry,
  getGeometryPolygonPoints,
  getGeometryBounds,
  getGeometryCenter,
  getGeometryGridLines,
  getGeometryShapeType,
  addPointToCustomPolygon,
  removePointFromCustomPolygon,
  createTrianglePreset,
  createQuadPreset,
  createChevronPreset,
  createHexagonPreset,
  getCustomPolygonBounds,
};

export interface BoxDimensions {
  width: number;
  height: number;
}

/**
 * Calculates a scaled dimension that fits within container dimensions
 * while strictly preserving original aspect ratio.
 */
export function calculateContainedDimensions(
  sourceWidth: number,
  sourceHeight: number,
  containerWidth: number,
  containerHeight: number,
  padding: number = 32
): { width: number; height: number; scale: number; offsetX: number; offsetY: number } {
  if (sourceWidth <= 0 || sourceHeight <= 0 || containerWidth <= 0 || containerHeight <= 0) {
    return { width: 0, height: 0, scale: 1, offsetX: 0, offsetY: 0 };
  }

  const availWidth = Math.max(containerWidth - padding * 2, 100);
  const availHeight = Math.max(containerHeight - padding * 2, 100);

  const scale = Math.min(availWidth / sourceWidth, availHeight / sourceHeight);

  const width = Math.round(sourceWidth * scale);
  const height = Math.round(sourceHeight * scale);

  const offsetX = Math.round((containerWidth - width) / 2);
  const offsetY = Math.round((containerHeight - height) / 2);

  return { width, height, scale, offsetX, offsetY };
}

/**
 * Calculates euclidean distance between two 2D points
 */
export function getDistance(p1: Point, p2: Point): number {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Backward-compatible wrapper for rendering warped textures across a quadrilateral.
 * Translates corners into a DeformableMesh and delegates to the generalized renderDeformableMesh.
 */
export function renderWarpedTexture(
  ctx: CanvasRenderingContext2D,
  element: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  corners: CornerPoints,
  gridResolution: number = 6
): void {
  const mesh = generateQuadMesh(corners, gridResolution);
  renderDeformableMesh(ctx, element, sourceWidth, sourceHeight, mesh);
}
