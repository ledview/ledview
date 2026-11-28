import type { Point } from "@/types/editor";
import type { DeformableMesh } from "@/types/geometry";

interface BoxBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

/**
 * Calculates bounding box of a polygon point list
 */
export function getCustomPolygonBounds(points: Point[]): BoxBounds {
  if (points.length === 0) {
    return { minX: 0, minY: 0, maxX: 100, maxY: 100, width: 100, height: 100 };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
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
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

/**
 * 2D cross product of vector OA and OB
 */
function crossProduct(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/**
 * Checks if point P is inside triangle ABC
 */
function isPointInTriangle(p: Point, a: Point, b: Point, c: Point): boolean {
  const cp1 = crossProduct(a, b, p);
  const cp2 = crossProduct(b, c, p);
  const cp3 = crossProduct(c, a, p);

  const hasNeg = cp1 < -1e-4 || cp2 < -1e-4 || cp3 < -1e-4;
  const hasPos = cp1 > 1e-4 || cp2 > 1e-4 || cp3 > 1e-4;

  return !(hasNeg && hasPos);
}

/**
 * Ear-clipping polygon triangulation algorithm.
 * Decomposes any simple polygon (3+ points) into non-overlapping triangle index triplets.
 */
export function triangulatePolygon(points: Point[]): [number, number, number][] {
  const n = points.length;
  if (n < 3) return [];
  if (n === 3) return [[0, 1, 2]];
  if (n === 4) {
    // 4-point quad: 2 triangles
    return [
      [0, 1, 2],
      [0, 2, 3],
    ];
  }

  // Calculate polygon orientation / signed area
  let signedArea = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    signedArea += points[i].x * points[j].y - points[j].x * points[i].y;
  }
  const isClockwise = signedArea < 0;

  const indices: [number, number, number][] = [];
  const vertexIndices: number[] = points.map((_, i) => i);

  let attempts = 0;
  const maxAttempts = vertexIndices.length * 3;

  while (vertexIndices.length > 3 && attempts < maxAttempts) {
    let earFound = false;
    const len = vertexIndices.length;

    for (let i = 0; i < len; i++) {
      const prevIdx = vertexIndices[(i - 1 + len) % len];
      const currIdx = vertexIndices[i];
      const nextIdx = vertexIndices[(i + 1) % len];

      const prev = points[prevIdx];
      const curr = points[currIdx];
      const next = points[nextIdx];

      // Check convexity
      const cp = crossProduct(prev, curr, next);
      const isConvex = isClockwise ? cp <= 0 : cp >= 0;
      if (!isConvex) continue;

      // Check if any remaining vertex is inside triangle
      let hasVertexInside = false;
      for (let j = 0; j < len; j++) {
        const testIdx = vertexIndices[j];
        if (testIdx === prevIdx || testIdx === currIdx || testIdx === nextIdx) continue;
        if (isPointInTriangle(points[testIdx], prev, curr, next)) {
          hasVertexInside = true;
          break;
        }
      }

      if (!hasVertexInside) {
        // Cut the ear!
        indices.push([prevIdx, currIdx, nextIdx]);
        vertexIndices.splice(i, 1);
        earFound = true;
        break;
      }
    }

    attempts++;
    if (!earFound) {
      // Fallback: fan triangulation if ear clipping stalls on complex geometry
      break;
    }
  }

  // Final remaining triangle or fallback fan
  if (vertexIndices.length === 3) {
    indices.push([vertexIndices[0], vertexIndices[1], vertexIndices[2]]);
  } else if (vertexIndices.length > 3) {
    for (let i = 1; i < vertexIndices.length - 1; i++) {
      indices.push([vertexIndices[0], vertexIndices[i], vertexIndices[i + 1]]);
    }
  }

  return indices;
}

/**
 * Generates a DeformableMesh for an arbitrary custom polygon.
 */
export function generateCustomPolygonMesh(points: Point[]): DeformableMesh {
  if (points.length < 3) {
    // Fallback safe triangle
    points = [
      { x: 100, y: 100 },
      { x: 500, y: 100 },
      { x: 300, y: 400 },
    ];
  }

  const bounds = getCustomPolygonBounds(points);
  const uvs: Point[] = points.map((p) => ({
    x: Math.max(0, Math.min(1, (p.x - bounds.minX) / bounds.width)),
    y: Math.max(0, Math.min(1, (p.y - bounds.minY) / bounds.height)),
  }));

  const indices = triangulatePolygon(points);

  return {
    vertices: points.map((p) => ({ ...p })),
    uvs,
    indices,
    boundaryPath: points.map((p) => ({ ...p })),
  };
}

/**
 * Inserts a new point along the longest edge of the polygon.
 */
export function addPointToCustomPolygon(points: Point[]): Point[] {
  if (points.length === 0) return [{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 200, y: 300 }];
  if (points.length === 1) return [...points, { x: points[0].x + 100, y: points[0].y }, { x: points[0].x + 50, y: points[0].y + 100 }];
  if (points.length === 2) return [...points, { x: points[0].x, y: points[1].y + 100 }];

  let maxDist = -1;
  let longestEdgeIdx = 0;

  for (let i = 0; i < points.length; i++) {
    const nextIdx = (i + 1) % points.length;
    const dx = points[nextIdx].x - points[i].x;
    const dy = points[nextIdx].y - points[i].y;
    const distSq = dx * dx + dy * dy;
    if (distSq > maxDist) {
      maxDist = distSq;
      longestEdgeIdx = i;
    }
  }

  const p1 = points[longestEdgeIdx];
  const p2 = points[(longestEdgeIdx + 1) % points.length];
  const newPt: Point = {
    x: Math.round((p1.x + p2.x) / 2),
    y: Math.round((p1.y + p2.y) / 2),
  };

  const nextPoints = [...points];
  nextPoints.splice(longestEdgeIdx + 1, 0, newPt);
  return nextPoints;
}

/**
 * Removes the last point from the polygon (maintains at least 3 points).
 */
export function removePointFromCustomPolygon(points: Point[]): Point[] {
  if (points.length <= 3) return points;
  return points.slice(0, points.length - 1);
}

/**
 * Quick Preset Builders
 */
export function createTrianglePreset(bounds: BoxBounds): Point[] {
  return [
    { x: Math.round(bounds.minX + bounds.width / 2), y: bounds.minY },
    { x: bounds.maxX, y: bounds.maxY },
    { x: bounds.minX, y: bounds.maxY },
  ];
}

export function createQuadPreset(bounds: BoxBounds): Point[] {
  return [
    { x: bounds.minX, y: bounds.minY },
    { x: bounds.maxX, y: bounds.minY },
    { x: bounds.maxX, y: bounds.maxY },
    { x: bounds.minX, y: bounds.maxY },
  ];
}

export function createChevronPreset(bounds: BoxBounds): Point[] {
  const midX = Math.round(bounds.minX + bounds.width / 2);
  const midY = Math.round(bounds.minY + bounds.height / 2);
  return [
    { x: bounds.minX, y: bounds.minY },
    { x: midX, y: Math.round(bounds.minY + bounds.height * 0.25) },
    { x: bounds.maxX, y: bounds.minY },
    { x: bounds.maxX, y: midY },
    { x: midX, y: bounds.maxY },
    { x: bounds.minX, y: midY },
  ];
}

export function createHexagonPreset(bounds: BoxBounds): Point[] {
  const cx = bounds.minX + bounds.width / 2;
  const cy = bounds.minY + bounds.height / 2;
  const rx = bounds.width / 2;
  const ry = bounds.height / 2;

  const points: Point[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (i * 60 - 30) * (Math.PI / 180);
    points.push({
      x: Math.round(cx + rx * Math.cos(angle)),
      y: Math.round(cy + ry * Math.sin(angle)),
    });
  }
  return points;
}
