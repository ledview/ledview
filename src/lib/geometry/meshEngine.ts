import type { Point, LensSource } from "@/types/editor";
import type { DeformableMesh, ScreenGeometry } from "@/types/geometry";
import { generateQuadMesh, getQuadBounds, getPerspectiveGridLines, getQuadPolygonPoints } from "./quad";
import { generateCurvedMesh } from "./curved";
import { generateCylindricalMesh } from "./cylindrical";
import { generateLShapeMesh, getLShapeBounds } from "./lshape";
import { generateCustomPolygonMesh, getCustomPolygonBounds } from "./custom";
import {
  buildColumnSubdivisionAnglesDeg,
  clampEllipseOpenness,
  defaultEllipseOpennessFromPhoto,
  evaluateColumnSilhouettePoint,
} from "./columnMath";

export interface MeshCameraContext {
  imageWidthPx?: number;
  imageHeightPx?: number;
  focal35mm?: number;
  lensSource?: LensSource;
  cabW?: number;
  cabH?: number;
}

/**
 * High-level engine function: generates the complete DeformableMesh
 * for any supported ScreenGeometry shape.
 */
export function generateMeshForGeometry(
  geom: ScreenGeometry,
  cols?: number,
  rows?: number,
  cabW?: number,
  cabH?: number,
  camCtx?: MeshCameraContext
): DeformableMesh {
  switch (geom.type) {
    case "flat":
    case "quadrilateral":
      return generateQuadMesh(geom.corners, 6);

    case "custom": {
      const pts = geom.points || (geom.corners ? [
        geom.corners.topLeft,
        geom.corners.topRight,
        geom.corners.bottomRight,
        geom.corners.bottomLeft,
      ] : []);
      return generateCustomPolygonMesh(pts);
    }

    case "curved":
      return generateCurvedMesh(
        geom.corners,
        geom.curveIntensity,
        12,
        geom.curveMode,
        geom.topCurveIntensity,
        geom.bottomCurveIntensity,
        geom.radiusMm,
        cols,
        rows,
        cabW ?? camCtx?.cabW,
        cabH ?? camCtx?.cabH,
        camCtx?.imageWidthPx,
        camCtx?.imageHeightPx,
        camCtx?.focal35mm,
        camCtx?.lensSource
      );

    case "cylindrical": {
      const cylH = rows && (cabH ?? camCtx?.cabH) ? rows * (cabH ?? camCtx?.cabH ?? 500) : 3000;
      return generateCylindricalMesh(
        geom.corners,
        geom.curveIntensity,
        8,
        geom.radiusMm,
        cylH,
        geom.wrapAngleDeg ?? 0,
        camCtx?.imageWidthPx,
        camCtx?.imageHeightPx,
        camCtx?.focal35mm,
        camCtx?.lensSource,
        cols ?? 8,
        rows ?? 5,
        geom.ellipseOpenness
      );
    }

    case "l-shape":
      return generateLShapeMesh(geom.points, geom.splitRatio ?? 0.5, 6);
  }
}

/**
 * Flattens the boundary perimeter path of the geometry into an array of numbers [x1, y1, x2, y2, ...]
 * for Konva.Line rendering.
 */
export function getGeometryPolygonPoints(
  geom: ScreenGeometry,
  cols?: number,
  rows?: number,
  camCtx?: MeshCameraContext
): number[] {
  if (geom.type === "flat" || geom.type === "quadrilateral") {
    return getQuadPolygonPoints(geom.corners);
  }

  if (geom.type === "custom") {
    const pts = geom.points || (geom.corners ? [
      geom.corners.topLeft,
      geom.corners.topRight,
      geom.corners.bottomRight,
      geom.corners.bottomLeft,
    ] : []);
    const res: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      res.push(pts[i].x, pts[i].y);
    }
    return res;
  }

  if (geom.type === "l-shape") {
    const { points: p } = geom;
    return [
      p.topLeft.x,
      p.topLeft.y,
      p.spineTop.x,
      p.spineTop.y,
      p.topRight.x,
      p.topRight.y,
      p.bottomRight.x,
      p.bottomRight.y,
      p.spineBottom.x,
      p.spineBottom.y,
      p.bottomLeft.x,
      p.bottomLeft.y,
    ];
  }

  // For curved and cylindrical, extract smooth boundary path points from mesh
  const mesh = generateMeshForGeometry(geom, cols, rows, camCtx?.cabW, camCtx?.cabH, camCtx);
  const pts: number[] = [];
  for (let i = 0; i < mesh.boundaryPath.length; i++) {
    pts.push(mesh.boundaryPath[i].x, mesh.boundaryPath[i].y);
  }
  return pts;
}

/**
 * Calculates the bounding box of any ScreenGeometry.
 */
export function getGeometryBounds(
  geom: ScreenGeometry,
  cols?: number,
  rows?: number,
  camCtx?: MeshCameraContext
): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
} {
  if (geom.type === "l-shape") {
    return getLShapeBounds(geom.points);
  }

  if (geom.type === "custom") {
    const pts = geom.points || (geom.corners ? [
      geom.corners.topLeft,
      geom.corners.topRight,
      geom.corners.bottomRight,
      geom.corners.bottomLeft,
    ] : []);
    return getCustomPolygonBounds(pts);
  }

  if (geom.type === "flat" || geom.type === "quadrilateral") {
    return getQuadBounds(geom.corners);
  }

  // For curved or cylindrical, compute from boundary vertices with real context
  const mesh = generateMeshForGeometry(geom, cols, rows, camCtx?.cabW, camCtx?.cabH, camCtx);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < mesh.boundaryPath.length; i++) {
    const p = mesh.boundaryPath[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
}

/**
 * Calculates the center of any ScreenGeometry.
 */
export function getGeometryCenter(geom: ScreenGeometry): Point {
  const bounds = getGeometryBounds(geom);
  return {
    x: Math.round(bounds.minX + bounds.width / 2),
    y: Math.round(bounds.minY + bounds.height / 2),
  };
}

/**
 * Bilinearly samples a point (u, v in [0,1]) inside an (uSegs+1)x(vSegs+1) DeformableMesh vertex grid.
 */
function sampleMeshUV(
  vertices: { x: number; y: number }[],
  uSegs: number,
  vSegs: number,
  u: number,
  v: number
): { x: number; y: number } {
  const gx = Math.max(0, Math.min(uSegs - 0.0001, u * uSegs));
  const gy = Math.max(0, Math.min(vSegs - 0.0001, v * vSegs));
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const stride = uSegs + 1;

  const p00 = vertices[iy * stride + ix];
  const p10 = vertices[iy * stride + (ix + 1)];
  const p01 = vertices[(iy + 1) * stride + ix];
  const p11 = vertices[(iy + 1) * stride + (ix + 1)];

  if (!p00 || !p10 || !p01 || !p11) {
    return vertices[0] ?? { x: 0, y: 0 };
  }

  const topX = p00.x + (p10.x - p00.x) * fx;
  const topY = p00.y + (p10.y - p00.y) * fx;
  const botX = p01.x + (p11.x - p01.x) * fx;
  const botY = p01.y + (p11.y - p01.y) * fx;

  return {
    x: topX + (botX - topX) * fy,
    y: topY + (botY - topY) * fy,
  };
}

/**
 * Generates real modular LED cabinet division grid lines (cols x rows) for Konva rendering.
 */
export function getGeometryGridLines(
  geom: ScreenGeometry,
  cols = 4,
  rows = 4,
  camCtx?: MeshCameraContext
): number[][] {
  const safeCols = Math.max(1, Math.min(64, Math.round(cols)));
  const safeRows = Math.max(1, Math.min(64, Math.round(rows)));

  if (geom.type === "flat" || geom.type === "quadrilateral") {
    return getPerspectiveGridLines(geom.corners, safeCols, safeRows);
  }

  if (geom.type === "custom") {
    const pts = geom.points || (geom.corners ? [
      geom.corners.topLeft,
      geom.corners.topRight,
      geom.corners.bottomRight,
      geom.corners.bottomLeft,
    ] : []);
    if (pts.length === 4) {
      return getPerspectiveGridLines(
        {
          topLeft: pts[0],
          topRight: pts[1],
          bottomRight: pts[2],
          bottomLeft: pts[3],
        },
        safeCols,
        safeRows
      );
    }
    // Arbitrary polygon: project bounding-box grid lines clipped roughly by bounds
    const lines: number[][] = [];
    if (pts.length >= 3) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      for (let c = 1; c < safeCols; c++) {
        const x = minX + ((maxX - minX) * c) / safeCols;
        lines.push([x, minY, x, maxY]);
      }
      for (let r = 1; r < safeRows; r++) {
        const y = minY + ((maxY - minY) * r) / safeRows;
        lines.push([minX, y, maxX, y]);
      }
    }
    return lines;
  }

  if (geom.type === "l-shape") {
    const lines: number[][] = [];
    const { points: p } = geom;

    // Spine seam fold line
    lines.push([p.spineTop.x, p.spineTop.y, p.spineBottom.x, p.spineBottom.y]);

    const leftWidth = Math.hypot(p.spineTop.x - p.topLeft.x, p.spineTop.y - p.topLeft.y);
    const rightWidth = Math.hypot(p.topRight.x - p.spineTop.x, p.topRight.y - p.spineTop.y);
    const totalW = Math.max(1, leftWidth + rightWidth);
    const leftCols = Math.max(1, Math.round((leftWidth / totalW) * safeCols));
    const rightCols = Math.max(1, safeCols - leftCols);

    for (let c = 1; c < leftCols; c++) {
      const t = c / leftCols;
      lines.push([
        p.topLeft.x + (p.spineTop.x - p.topLeft.x) * t,
        p.topLeft.y + (p.spineTop.y - p.topLeft.y) * t,
        p.bottomLeft.x + (p.spineBottom.x - p.bottomLeft.x) * t,
        p.bottomLeft.y + (p.spineBottom.y - p.bottomLeft.y) * t,
      ]);
    }
    for (let c = 1; c < rightCols; c++) {
      const t = c / rightCols;
      lines.push([
        p.spineTop.x + (p.topRight.x - p.spineTop.x) * t,
        p.spineTop.y + (p.topRight.y - p.spineTop.y) * t,
        p.spineBottom.x + (p.bottomRight.x - p.spineBottom.x) * t,
        p.spineBottom.y + (p.bottomRight.y - p.spineBottom.y) * t,
      ]);
    }
    for (let r = 1; r < safeRows; r++) {
      const t = r / safeRows;
      const lx = p.topLeft.x + (p.bottomLeft.x - p.topLeft.x) * t;
      const ly = p.topLeft.y + (p.bottomLeft.y - p.topLeft.y) * t;
      const sx = p.spineTop.x + (p.spineBottom.x - p.spineTop.x) * t;
      const sy = p.spineTop.y + (p.spineBottom.y - p.spineTop.y) * t;
      const rx = p.topRight.x + (p.bottomRight.x - p.topRight.x) * t;
      const ry = p.topRight.y + (p.bottomRight.y - p.topRight.y) * t;
      lines.push([lx, ly, sx, sy]);
      lines.push([sx, sy, rx, ry]);
    }

    return lines;
  }

  if (geom.type === "cylindrical") {
    const lines: number[][] = [];
    const openness = clampEllipseOpenness(
      geom.ellipseOpenness ?? defaultEllipseOpennessFromPhoto(geom.corners, camCtx?.imageHeightPx ?? 900)
    );
    const { phisDeg, cabinetSeamAnglesDeg } = buildColumnSubdivisionAnglesDeg(
      safeCols,
      geom.wrapAngleDeg ?? 0
    );

    // Vertical column seam lines at exact cylinder meridian angles (follow spin & cosine compression)
    for (const seamPhi of cabinetSeamAnglesDeg) {
      const pTop = evaluateColumnSilhouettePoint(geom.corners, openness, seamPhi, 0);
      const pBot = evaluateColumnSilhouettePoint(geom.corners, openness, seamPhi, 1);
      lines.push([pTop.x, pTop.y, pBot.x, pBot.y]);
    }

    // Horizontal row seam arcs matching elliptical column curvature
    for (let r = 1; r < safeRows; r++) {
      const v = r / safeRows;
      const pts: number[] = [];
      for (const phiDeg of phisDeg) {
        const pt = evaluateColumnSilhouettePoint(geom.corners, openness, phiDeg, v);
        pts.push(pt.x, pt.y);
      }
      lines.push(pts);
    }
    return lines;
  }

  // For curved, sample real cols x rows division polylines across the 3D mesh
  const mesh = generateMeshForGeometry(geom, safeCols, safeRows, camCtx?.cabW, camCtx?.cabH, camCtx);
  const lines: number[][] = [];
  const firstRowEnd = mesh.uvs.findIndex((uv) => uv.y > 0);
  const uSegs = firstRowEnd > 1 ? firstRowEnd - 1 : 8;
  const vSegs = Math.max(1, Math.round(mesh.vertices.length / (uSegs + 1)) - 1);
  const vSteps = Math.max(12, vSegs);
  const uSteps = Math.max(24, uSegs);

  for (let c = 1; c < safeCols; c++) {
    const u = c / safeCols;
    const pts: number[] = [];
    for (let s = 0; s <= vSteps; s++) {
      const p = sampleMeshUV(mesh.vertices, uSegs, vSegs, u, s / vSteps);
      pts.push(p.x, p.y);
    }
    lines.push(pts);
  }

  for (let r = 1; r < safeRows; r++) {
    const v = r / safeRows;
    const pts: number[] = [];
    for (let s = 0; s <= uSteps; s++) {
      const p = sampleMeshUV(mesh.vertices, uSegs, vSegs, s / uSteps, v);
      pts.push(p.x, p.y);
    }
    lines.push(pts);
  }

  return lines;
}
