import type { Point } from "@/types/editor";
import type { DeformableMesh, LShapeCornerPoints } from "@/types/geometry";
import { interpolateQuad } from "./quad";

/**
 * Generates a DeformableMesh for an L-Shape / Corner-Wrap screen.
 * Continuously subdivides content across Left Facet (panel A) and Right Facet (panel B).
 */
export function generateLShapeMesh(
  points: LShapeCornerPoints,
  splitRatio: number = 0.5,
  resolution: number = 6
): DeformableMesh {
  const N = Math.max(2, Math.round(resolution));
  const vertices: Point[] = [];
  const uvs: Point[] = [];
  const indices: [number, number, number][] = [];

  const leftQuad = {
    topLeft: points.topLeft,
    topRight: points.spineTop,
    bottomRight: points.spineBottom,
    bottomLeft: points.bottomLeft,
  };

  const rightQuad = {
    topLeft: points.spineTop,
    topRight: points.topRight,
    bottomRight: points.bottomRight,
    bottomLeft: points.spineBottom,
  };

  const ratio = Math.max(0.1, Math.min(0.9, splitRatio));

  // 1. Generate Left Panel Mesh (u: 0 -> ratio, v: 0 -> 1)
  const leftBaseIndex = 0;
  for (let j = 0; j <= N; j++) {
    const v = j / N;
    for (let i = 0; i <= N; i++) {
      const uLocal = i / N;
      const pt = interpolateQuad(leftQuad, uLocal, v);
      vertices.push(pt);
      uvs.push({ x: uLocal * ratio, y: v });
    }
  }

  const stride = N + 1;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const v00 = leftBaseIndex + j * stride + i;
      const v10 = leftBaseIndex + j * stride + (i + 1);
      const v01 = leftBaseIndex + (j + 1) * stride + i;
      const v11 = leftBaseIndex + (j + 1) * stride + (i + 1);

      indices.push([v00, v10, v01]);
      indices.push([v10, v11, v01]);
    }
  }

  // 2. Generate Right Panel Mesh (u: ratio -> 1, v: 0 -> 1)
  const rightBaseIndex = vertices.length;
  for (let j = 0; j <= N; j++) {
    const v = j / N;
    for (let i = 0; i <= N; i++) {
      const uLocal = i / N;
      const pt = interpolateQuad(rightQuad, uLocal, v);
      vertices.push(pt);
      uvs.push({ x: ratio + uLocal * (1 - ratio), y: v });
    }
  }

  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const v00 = rightBaseIndex + j * stride + i;
      const v10 = rightBaseIndex + j * stride + (i + 1);
      const v01 = rightBaseIndex + (j + 1) * stride + i;
      const v11 = rightBaseIndex + (j + 1) * stride + (i + 1);

      indices.push([v00, v10, v01]);
      indices.push([v10, v11, v01]);
    }
  }

  // 6-point perimeter boundary path
  const boundaryPath: Point[] = [
    points.topLeft,
    points.spineTop,
    points.topRight,
    points.bottomRight,
    points.spineBottom,
    points.bottomLeft,
  ];

  return {
    vertices,
    uvs,
    indices,
    boundaryPath,
  };
}

/**
 * Calculates bounding box of an L-shape screen
 */
export function getLShapeBounds(points: LShapeCornerPoints): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
} {
  const allX = [
    points.topLeft.x,
    points.spineTop.x,
    points.topRight.x,
    points.bottomRight.x,
    points.spineBottom.x,
    points.bottomLeft.x,
  ];
  const allY = [
    points.topLeft.y,
    points.spineTop.y,
    points.topRight.y,
    points.bottomRight.y,
    points.spineBottom.y,
    points.bottomLeft.y,
  ];

  const minX = Math.min(...allX);
  const maxX = Math.max(...allX);
  const minY = Math.min(...allY);
  const maxY = Math.max(...allY);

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
 * Translates all 6 points by (dx, dy)
 */
export function translateLShapePoints(
  points: LShapeCornerPoints,
  dx: number,
  dy: number
): LShapeCornerPoints {
  return {
    topLeft: { x: Math.round(points.topLeft.x + dx), y: Math.round(points.topLeft.y + dy) },
    spineTop: { x: Math.round(points.spineTop.x + dx), y: Math.round(points.spineTop.y + dy) },
    topRight: { x: Math.round(points.topRight.x + dx), y: Math.round(points.topRight.y + dy) },
    bottomRight: {
      x: Math.round(points.bottomRight.x + dx),
      y: Math.round(points.bottomRight.y + dy),
    },
    spineBottom: {
      x: Math.round(points.spineBottom.x + dx),
      y: Math.round(points.spineBottom.y + dy),
    },
    bottomLeft: {
      x: Math.round(points.bottomLeft.x + dx),
      y: Math.round(points.bottomLeft.y + dy),
    },
  };
}
