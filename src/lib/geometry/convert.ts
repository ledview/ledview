import type { CornerPoints } from "@/types/editor";
import type { ScreenGeometry, ScreenShapeType } from "@/types/geometry";
import { getScreenCorners } from "./quad";
import { getCustomPolygonBounds } from "./custom";

/**
 * Intelligently converts a screen geometry to a new shape type
 * while strictly preserving its position, dimensions, and outer anchor points.
 */
export function convertScreenGeometry(
  current: ScreenGeometry,
  targetType: ScreenShapeType
): ScreenGeometry {
  const currentShape = current.type === "quadrilateral" ? "flat" : current.type;
  if (currentShape === targetType) {
    return current;
  }

  // Extract base 4 corners from current geometry
  let baseCorners: CornerPoints;
  if (current.type === "l-shape") {
    baseCorners = {
      topLeft: current.points.topLeft,
      topRight: current.points.topRight,
      bottomRight: current.points.bottomRight,
      bottomLeft: current.points.bottomLeft,
    };
  } else if (current.type === "custom") {
    const pts = current.points || (current.corners ? [
      current.corners.topLeft,
      current.corners.topRight,
      current.corners.bottomRight,
      current.corners.bottomLeft,
    ] : []);
    const b = getCustomPolygonBounds(pts);
    if (pts.length === 4) {
      baseCorners = {
        topLeft: pts[0],
        topRight: pts[1],
        bottomRight: pts[2],
        bottomLeft: pts[3],
      };
    } else {
      baseCorners = {
        topLeft: { x: b.minX, y: b.minY },
        topRight: { x: b.maxX, y: b.minY },
        bottomRight: { x: b.maxX, y: b.maxY },
        bottomLeft: { x: b.minX, y: b.maxY },
      };
    }
  } else {
    baseCorners = getScreenCorners(current);
  }

  switch (targetType) {
    case "flat":
      return {
        type: "flat",
        corners: baseCorners,
      };

    case "curved":
      return {
        type: "curved",
        corners: baseCorners,
        curveIntensity: -35,
        curveMode: "inside",
        curveDirection: "horizontal",
        radiusMm: 6000,
        centralAngleDeg: 38.2,
        arcDirection: "concave",
      };

    case "cylindrical":
      return {
        type: "cylindrical",
        corners: baseCorners,
        curveIntensity: 45,
        wrapAngleDeg: 0,
        ellipseOpenness: 0.14,
      };

    case "custom": {
      if (current.type === "custom" && current.points) {
        return current;
      }
      if (current.type === "l-shape") {
        return {
          type: "custom",
          points: [
            current.points.topLeft,
            current.points.spineTop,
            current.points.topRight,
            current.points.bottomRight,
            current.points.spineBottom,
            current.points.bottomLeft,
          ],
        };
      }
      return {
        type: "custom",
        points: [
          baseCorners.topLeft,
          baseCorners.topRight,
          baseCorners.bottomRight,
          baseCorners.bottomLeft,
        ],
      };
    }

    case "l-shape": {
      // Intelligently compute central vertical spine from the 4 corners
      const spineTop = {
        x: Math.round((baseCorners.topLeft.x + baseCorners.topRight.x) / 2),
        y: Math.round((baseCorners.topLeft.y + baseCorners.topRight.y) / 2),
      };
      const spineBottom = {
        x: Math.round((baseCorners.bottomLeft.x + baseCorners.bottomRight.x) / 2),
        y: Math.round((baseCorners.bottomLeft.y + baseCorners.bottomRight.y) / 2),
      };

      return {
        type: "l-shape",
        points: {
          topLeft: baseCorners.topLeft,
          spineTop,
          topRight: baseCorners.topRight,
          bottomRight: baseCorners.bottomRight,
          spineBottom,
          bottomLeft: baseCorners.bottomLeft,
        },
        splitRatio: 0.5,
      };
    }

    default:
      return {
        type: "flat",
        corners: baseCorners,
      };
  }
}
