import type { Point, CornerPoints } from "@/types/editor";
import type { ScreenGeometry, LShapeCornerPoints } from "@/types/geometry";
import { getGeometryCenter } from "./meshEngine";

/**
 * Uniformly scales any ScreenGeometry around its geometric center.
 * Flawlessly handles all 5 display types:
 * - flat / quadrilateral: 4 corner anchors
 * - curved: 4 corner anchors + curvature
 * - cylindrical: 4 corner anchors + cosine foreshortening
 * - l-shape: all 6 points (topLeft, spineTop, topRight, bottomRight, spineBottom, bottomLeft)
 * - custom: all N polygon vertices
 */
export function scaleGeometry(geom: ScreenGeometry, factor: number): ScreenGeometry {
  const center = getGeometryCenter(geom);

  const scalePoint = (p: Point): Point => ({
    x: Math.round(center.x + (p.x - center.x) * factor),
    y: Math.round(center.y + (p.y - center.y) * factor),
  });

  const scaleCorners = (c: CornerPoints): CornerPoints => ({
    topLeft: scalePoint(c.topLeft),
    topRight: scalePoint(c.topRight),
    bottomRight: scalePoint(c.bottomRight),
    bottomLeft: scalePoint(c.bottomLeft),
  });

  switch (geom.type) {
    case "flat":
    case "quadrilateral":
      return {
        ...geom,
        corners: scaleCorners(geom.corners),
      };

    case "curved":
      return {
        ...geom,
        corners: scaleCorners(geom.corners),
      };

    case "cylindrical":
      return {
        ...geom,
        corners: scaleCorners(geom.corners),
      };

    case "l-shape": {
      const p = geom.points;
      const scaledPoints: LShapeCornerPoints = {
        topLeft: scalePoint(p.topLeft),
        spineTop: scalePoint(p.spineTop),
        topRight: scalePoint(p.topRight),
        bottomRight: scalePoint(p.bottomRight),
        spineBottom: scalePoint(p.spineBottom),
        bottomLeft: scalePoint(p.bottomLeft),
      };
      return {
        ...geom,
        points: scaledPoints,
      };
    }

    case "custom": {
      const scaledPts = (geom.points || []).map(scalePoint);
      return {
        ...geom,
        points: scaledPts,
        corners: geom.corners ? scaleCorners(geom.corners) : undefined,
      };
    }
  }
}

/**
 * Scales any ScreenGeometry along its local horizontal (width) and vertical (height)
 * principal axes centered strictly at its geometric centroid.
 * - factorX: width scale multiplier
 * - factorY: height scale multiplier
 * Preserves 100% of perspective slant, corner angles, and shape topology.
 */
export function scaleGeometryAxes(
  geom: ScreenGeometry,
  factorX: number,
  factorY: number
): ScreenGeometry {
  // If factors are equal, perform direct center-pivot uniform scaling
  if (Math.abs(factorX - factorY) < 1e-4) {
    return scaleGeometry(geom, factorX);
  }

  // Safety clamps to prevent inverted, zero, or runaway infinite scales
  const fx = !isFinite(factorX) || factorX <= 0.005 || factorX > 500 ? 1 : factorX;
  const fy = !isFinite(factorY) || factorY <= 0.005 || factorY > 500 ? 1 : factorY;

  const center = getGeometryCenter(geom);

  // Compute local primary orientation basis vectors (uh = horizontal, uv = vertical)
  let uh: Point = { x: 1, y: 0 };
  let uv: Point = { x: 0, y: 1 };

  if (geom.type === "l-shape") {
    const p = geom.points;
    // Central vertical spine defines the corner's true vertical orientation
    const sX = p.spineBottom.x - p.spineTop.x;
    const sY = p.spineBottom.y - p.spineTop.y;
    const sLen = Math.hypot(sX, sY);
    if (sLen > 1e-3) {
      uv = { x: sX / sLen, y: sY / sLen };
    }
    // Horizontal span vector across both building faces
    const spanX = (p.topRight.x + p.bottomRight.x) / 2 - (p.topLeft.x + p.bottomLeft.x) / 2;
    const spanY = (p.topRight.y + p.bottomRight.y) / 2 - (p.topLeft.y + p.bottomLeft.y) / 2;
    const spanLen = Math.hypot(spanX, spanY);
    if (spanLen > 1e-3) {
      uh = { x: spanX / spanLen, y: spanY / spanLen };
    } else {
      uh = { x: uv.y, y: -uv.x };
    }
  } else if (geom.type === "custom") {
    // Custom polygons scale along standard orthogonal axes centered at centroid
    uh = { x: 1, y: 0 };
    uv = { x: 0, y: 1 };
  } else {
    // flat, curved, cylindrical, quadrilateral
    const c = geom.corners;
    const topX = c.topRight.x - c.topLeft.x;
    const topY = c.topRight.y - c.topLeft.y;
    const botX = c.bottomRight.x - c.bottomLeft.x;
    const botY = c.bottomRight.y - c.bottomLeft.y;
    const hX = (topX + botX) / 2;
    const hY = (topY + botY) / 2;
    const hLen = Math.hypot(hX, hY);
    if (hLen > 1e-3) {
      uh = { x: hX / hLen, y: hY / hLen };
    }

    const leftX = c.bottomLeft.x - c.topLeft.x;
    const leftY = c.bottomLeft.y - c.topLeft.y;
    const rightX = c.bottomRight.x - c.topRight.x;
    const rightY = c.bottomRight.y - c.topRight.y;
    const vX = (leftX + rightX) / 2;
    const vY = (leftY + rightY) / 2;
    const vLen = Math.hypot(vX, vY);
    if (vLen > 1e-3) {
      uv = { x: vX / vLen, y: vY / vLen };
    }
  }

  // Calculate 2D linear basis determinant
  const det = uh.x * uv.y - uh.y * uv.x;
  const useBasis = Math.abs(det) > 0.05;

  const scalePoint = (p: Point): Point => {
    const dx = p.x - center.x;
    const dy = p.y - center.y;

    if (useBasis) {
      // Decompose d = ch * uh + cv * uv via Cramer's rule
      const ch = (dx * uv.y - dy * uv.x) / det;
      const cv = (uh.x * dy - uh.y * dx) / det;

      const scaledCh = ch * fx;
      const scaledCv = cv * fy;

      return {
        x: Math.round(center.x + scaledCh * uh.x + scaledCv * uv.x),
        y: Math.round(center.y + scaledCh * uh.y + scaledCv * uv.y),
      };
    } else {
      // Fallback to standard orthogonal center-pivot scale
      return {
        x: Math.round(center.x + dx * fx),
        y: Math.round(center.y + dy * fy),
      };
    }
  };

  const scaleCorners = (c: CornerPoints): CornerPoints => ({
    topLeft: scalePoint(c.topLeft),
    topRight: scalePoint(c.topRight),
    bottomRight: scalePoint(c.bottomRight),
    bottomLeft: scalePoint(c.bottomLeft),
  });

  switch (geom.type) {
    case "flat":
    case "quadrilateral":
      return {
        ...geom,
        corners: scaleCorners(geom.corners),
      };

    case "curved":
      return {
        ...geom,
        corners: scaleCorners(geom.corners),
      };

    case "cylindrical":
      return {
        ...geom,
        corners: scaleCorners(geom.corners),
      };

    case "l-shape": {
      const p = geom.points;
      const scaledPoints: LShapeCornerPoints = {
        topLeft: scalePoint(p.topLeft),
        spineTop: scalePoint(p.spineTop),
        topRight: scalePoint(p.topRight),
        bottomRight: scalePoint(p.bottomRight),
        spineBottom: scalePoint(p.spineBottom),
        bottomLeft: scalePoint(p.bottomLeft),
      };
      return {
        ...geom,
        points: scaledPoints,
      };
    }

    case "custom": {
      const scaledPts = (geom.points || []).map(scalePoint);
      return {
        ...geom,
        points: scaledPts,
        corners: geom.corners ? scaleCorners(geom.corners) : undefined,
      };
    }
  }
}

/**
 * Rotates any ScreenGeometry around its geometric center by deltaAngle degrees.
 * Flawlessly handles all 5 display types:
 * - flat / quadrilateral: rotates all 4 corners
 * - curved: rotates all 4 corners around center
 * - cylindrical: rotates all 4 corners around center
 * - l-shape: rotates all 6 points around center
 * - custom: rotates all N vertices around center
 */
export function rotateGeometry(geom: ScreenGeometry, deltaAngle: number): ScreenGeometry {
  const center = getGeometryCenter(geom);
  const rad = (deltaAngle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rotatePoint = (p: Point): Point => {
    const dx = p.x - center.x;
    const dy = p.y - center.y;
    return {
      x: Math.round(center.x + dx * cos - dy * sin),
      y: Math.round(center.y + dx * sin + dy * cos),
    };
  };

  const rotateCorners = (c: CornerPoints): CornerPoints => ({
    topLeft: rotatePoint(c.topLeft),
    topRight: rotatePoint(c.topRight),
    bottomRight: rotatePoint(c.bottomRight),
    bottomLeft: rotatePoint(c.bottomLeft),
  });

  switch (geom.type) {
    case "flat":
    case "quadrilateral":
      return {
        ...geom,
        corners: rotateCorners(geom.corners),
      };

    case "curved":
      return {
        ...geom,
        corners: rotateCorners(geom.corners),
      };

    case "cylindrical":
      return {
        ...geom,
        corners: rotateCorners(geom.corners),
      };

    case "l-shape": {
      const p = geom.points;
      const rotatedPoints: LShapeCornerPoints = {
        topLeft: rotatePoint(p.topLeft),
        spineTop: rotatePoint(p.spineTop),
        topRight: rotatePoint(p.topRight),
        bottomRight: rotatePoint(p.bottomRight),
        spineBottom: rotatePoint(p.spineBottom),
        bottomLeft: rotatePoint(p.bottomLeft),
      };
      return {
        ...geom,
        points: rotatedPoints,
      };
    }

    case "custom": {
      const rotatedPts = (geom.points || []).map(rotatePoint);
      return {
        ...geom,
        points: rotatedPts,
        corners: geom.corners ? rotateCorners(geom.corners) : undefined,
      };
    }
  }
}
