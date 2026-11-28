import type { Point, CornerPoints, LedScreenConfig } from "@/types/editor";
import type { DeformableMesh, FlatGeometry, ScreenGeometry } from "@/types/geometry";

/**
 * Creates default 4 corner points centered around (centerX, centerY)
 */
export function createDefaultCorners(
  centerX: number,
  centerY: number,
  width: number,
  height: number
): CornerPoints {
  const halfW = Math.round(width / 2);
  const halfH = Math.round(height / 2);

  return {
    topLeft: { x: Math.round(centerX - halfW), y: Math.round(centerY - halfH) },
    topRight: { x: Math.round(centerX + halfW), y: Math.round(centerY - halfH) },
    bottomRight: { x: Math.round(centerX + halfW), y: Math.round(centerY + halfH) },
    bottomLeft: { x: Math.round(centerX - halfW), y: Math.round(centerY + halfH) },
  };
}

/**
 * Translates all 4 corners by (dx, dy)
 */
export function translateCorners(corners: CornerPoints, dx: number, dy: number): CornerPoints {
  return {
    topLeft: { x: Math.round(corners.topLeft.x + dx), y: Math.round(corners.topLeft.y + dy) },
    topRight: { x: Math.round(corners.topRight.x + dx), y: Math.round(corners.topRight.y + dy) },
    bottomRight: {
      x: Math.round(corners.bottomRight.x + dx),
      y: Math.round(corners.bottomRight.y + dy),
    },
    bottomLeft: {
      x: Math.round(corners.bottomLeft.x + dx),
      y: Math.round(corners.bottomLeft.y + dy),
    },
  };
}

/**
 * Bilinear interpolation across a quadrilateral.
 * u in [0, 1] horizontally (left to right)
 * v in [0, 1] vertically (top to bottom)
 */
export function interpolateQuad(corners: CornerPoints, u: number, v: number): Point {
  const { topLeft: tl, topRight: tr, bottomRight: br, bottomLeft: bl } = corners;

  const x =
    (1 - u) * (1 - v) * tl.x +
    u * (1 - v) * tr.x +
    u * v * br.x +
    (1 - u) * v * bl.x;

  const y =
    (1 - u) * (1 - v) * tl.y +
    u * (1 - v) * tr.y +
    u * v * br.y +
    (1 - u) * v * bl.y;

  return { x: Math.round(x), y: Math.round(y) };
}

/**
 * Generates perspective grid line points inside the quadrilateral for exact cols x rows.
 */
export function getPerspectiveGridLines(
  corners: CornerPoints,
  cols = 4,
  rows = 4
): number[][] {
  const lines: number[][] = [];
  const safeCols = Math.max(1, cols);
  const safeRows = Math.max(1, rows);

  // Vertical perspective division lines
  for (let c = 1; c < safeCols; c++) {
    const u = c / safeCols;
    const topP = interpolateQuad(corners, u, 0);
    const bottomP = interpolateQuad(corners, u, 1);
    lines.push([topP.x, topP.y, bottomP.x, bottomP.y]);
  }

  // Horizontal perspective division lines
  for (let r = 1; r < safeRows; r++) {
    const v = r / safeRows;
    const leftP = interpolateQuad(corners, 0, v);
    const rightP = interpolateQuad(corners, 1, v);
    lines.push([leftP.x, leftP.y, rightP.x, rightP.y]);
  }

  return lines;
}

/**
 * Calculates the centroid (center of mass) of the 4 corners
 */
export function getQuadCenter(corners: CornerPoints): Point {
  const { topLeft: tl, topRight: tr, bottomRight: br, bottomLeft: bl } = corners;
  return {
    x: Math.round((tl.x + tr.x + br.x + bl.x) / 4),
    y: Math.round((tl.y + tr.y + br.y + bl.y) / 4),
  };
}

/**
 * Rotates all 4 corners around the geometric center of the quadrilateral.
 */
export function rotateCornersAroundCenter(corners: CornerPoints, angleDegrees: number): CornerPoints {
  const center = getQuadCenter(corners);
  const rad = (angleDegrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rotatePt = (p: Point): Point => {
    const dx = p.x - center.x;
    const dy = p.y - center.y;
    return {
      x: Math.round(center.x + dx * cos - dy * sin),
      y: Math.round(center.y + dx * sin + dy * cos),
    };
  };

  return {
    topLeft: rotatePt(corners.topLeft),
    topRight: rotatePt(corners.topRight),
    bottomRight: rotatePt(corners.bottomRight),
    bottomLeft: rotatePt(corners.bottomLeft),
  };
}

/**
 * Scales all 4 corners uniformly around the geometric center of the quadrilateral.
 */
export function scaleCornersAroundCenter(corners: CornerPoints, scaleFactor: number): CornerPoints {
  const center = getQuadCenter(corners);
  const scalePt = (p: Point): Point => {
    return {
      x: Math.round(center.x + (p.x - center.x) * scaleFactor),
      y: Math.round(center.y + (p.y - center.y) * scaleFactor),
    };
  };

  return {
    topLeft: scalePt(corners.topLeft),
    topRight: scalePt(corners.topRight),
    bottomRight: scalePt(corners.bottomRight),
    bottomLeft: scalePt(corners.bottomLeft),
  };
}

/**
 * Calculates the bounding box of the quadrilateral
 */
export function getQuadBounds(corners: CornerPoints): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
} {
  const { topLeft: tl, topRight: tr, bottomRight: br, bottomLeft: bl } = corners;
  const minX = Math.min(tl.x, tr.x, br.x, bl.x);
  const maxX = Math.max(tl.x, tr.x, br.x, bl.x);
  const minY = Math.min(tl.y, tr.y, br.y, bl.y);
  const maxY = Math.max(tl.y, tr.y, br.y, bl.y);

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/**
 * Flattens 4 corner points into an array [x1, y1, x2, y2, ...] for Konva.Line
 */
export function getQuadPolygonPoints(corners: CornerPoints): number[] {
  const { topLeft: tl, topRight: tr, bottomRight: br, bottomLeft: bl } = corners;
  return [tl.x, tl.y, tr.x, tr.y, br.x, br.y, bl.x, bl.y];
}

/**
 * Generates a DeformableMesh representation for a 4-corner quadrilateral.
 * Subdivides into resolution × resolution cells (2 × resolution² triangles).
 */
export function generateQuadMesh(
  corners: CornerPoints,
  resolution: number = 6
): DeformableMesh {
  const N = Math.max(1, Math.round(resolution));
  const vertices: Point[] = [];
  const uvs: Point[] = [];
  const indices: [number, number, number][] = [];

  // Generate grid vertices and normalized UV coordinates
  for (let j = 0; j <= N; j++) {
    const v = j / N;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const pt = interpolateQuad(corners, u, v);
      vertices.push(pt);
      uvs.push({ x: u, y: v });
    }
  }

  // Generate triangle indices for each quad cell
  const stride = N + 1;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const v00 = j * stride + i;
      const v10 = j * stride + (i + 1);
      const v01 = (j + 1) * stride + i;
      const v11 = (j + 1) * stride + (i + 1);

      // Triangle 1 (upper-left)
      indices.push([v00, v10, v01]);
      // Triangle 2 (lower-right)
      indices.push([v10, v11, v01]);
    }
  }

  const boundaryPath: Point[] = [
    corners.topLeft,
    corners.topRight,
    corners.bottomRight,
    corners.bottomLeft,
  ];

  return {
    vertices,
    uvs,
    indices,
    boundaryPath,
  };
}

/**
 * Creates a FlatGeometry object.
 */
export function createQuadGeometry(corners: CornerPoints): FlatGeometry {
  return {
    type: "flat",
    corners,
  };
}

/**
 * Extracts CornerPoints from a screen config, geometry, or legacy corners container.
 * Guaranteed safe accessor for quadrilateral corners.
 */
export function getScreenCorners(
  source: LedScreenConfig | ScreenGeometry | { corners: CornerPoints } | { geometry: ScreenGeometry }
): CornerPoints {
  // If directly passed a ScreenGeometry
  if ("type" in source) {
    if (source.type === "l-shape") {
      return {
        topLeft: source.points.topLeft,
        topRight: source.points.topRight,
        bottomRight: source.points.bottomRight,
        bottomLeft: source.points.bottomLeft,
      };
    }
    if ("corners" in source && source.corners) {
      return source.corners as CornerPoints;
    }
  }

  // If passed an object containing geometry
  if ("geometry" in source && source.geometry) {
    if (source.geometry.type === "l-shape") {
      return {
        topLeft: source.geometry.points.topLeft,
        topRight: source.geometry.points.topRight,
        bottomRight: source.geometry.points.bottomRight,
        bottomLeft: source.geometry.points.bottomLeft,
      };
    }
    if ("corners" in source.geometry && source.geometry.corners) {
      return source.geometry.corners as CornerPoints;
    }
  }

  // Fallback for legacy configs containing corners directly
  if ("corners" in source && source.corners) {
    return source.corners as CornerPoints;
  }

  // Safe fallback default
  return {
    topLeft: { x: 100, y: 100 },
    topRight: { x: 500, y: 100 },
    bottomRight: { x: 500, y: 350 },
    bottomLeft: { x: 100, y: 350 },
  };
}
