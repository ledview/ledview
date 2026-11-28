import type { Point, CornerPoints } from "@/types/editor";

export type ScreenShapeType =
  | "flat"
  | "curved"
  | "cylindrical"
  | "l-shape"
  | "custom"
  // Legacy alias
  | "quadrilateral";

/**
 * Generalized triangular mesh representation for deformable LED surface rendering.
 * - vertices: 2D target points in screen/photo coordinates.
 * - uvs: Normalized texture coordinates [0, 1] for each vertex.
 * - indices: Array of vertex index triplets forming triangles [v0, v1, v2].
 * - boundaryPath: Ordered 2D points defining the outer boundary perimeter for clipping.
 */
export interface DeformableMesh {
  vertices: Point[];
  uvs: Point[];
  indices: [number, number, number][];
  boundaryPath: Point[];
}

/**
 * Standard 4-corner planar perspective geometry.
 */
export interface FlatGeometry {
  type: "flat";
  corners: CornerPoints;
}

export type CurveMode = "inside" | "outside" | "arch";

/**
 * Curved screen geometry with horizontal/vertical arc curvature.
 * Supports:
 * - "inside": Concave stage backdrop / cyclorama (top dips down, bottom curves up, center recedes into depth)
 * - "outside": Convex column / exterior wall (top curves up, bottom curves down, center bulges forward)
 * - "arch": Flat floor with curved ceiling/proscenium arch
 */
export interface CurvedGeometry {
  type: "curved";
  corners: CornerPoints;
  curveIntensity: number; // -100 to 100 (legacy / fallback)
  curveMode?: CurveMode;
  curveDirection?: "horizontal" | "vertical";
  topCurveIntensity?: number;
  bottomCurveIntensity?: number;
  /** Physical arc radius in mm (Part 3 real arc geometry) */
  radiusMm?: number;
  /** Physical central angle in degrees (derived or specified) */
  centralAngleDeg?: number;
  /** Concave (edges toward viewer) or Convex (center toward viewer) */
  arcDirection?: "concave" | "convex";
}

/**
 * Cylindrical column-wrapped screen geometry with perspective cosine compression.
 */
export interface CylindricalGeometry {
  type: "cylindrical";
  corners: CornerPoints;
  curveIntensity: number; // 0 to 100, legacy / visual scale
  radiusMm?: number;
  wrapAngleDeg?: number;
  /** Elliptical rim openness k in [0, 0.35] governing top/bottom curve height relative to half-width r */
  ellipseOpenness?: number;
}

/**
 * 6-point corner wrap / anamorphic L-shape geometry.
 * Consists of Left Panel (topLeft, spineTop, spineBottom, bottomLeft)
 * and Right Panel (spineTop, topRight, bottomRight, spineBottom).
 */
export interface LShapeCornerPoints {
  topLeft: Point;
  spineTop: Point;
  topRight: Point;
  bottomRight: Point;
  spineBottom: Point;
  bottomLeft: Point;
}

export type LShapeCornerKey = keyof LShapeCornerPoints;

export interface LShapeGeometry {
  type: "l-shape";
  points: LShapeCornerPoints;
  splitRatio?: number; // Texture split fraction between left and right panel, default 0.5
}

/**
 * Custom free-form multi-point polygon screen geometry.
 * Supports arbitrary polygon vertices (3 to 12+ points) with custom triangulation.
 */
export interface CustomGeometry {
  type: "custom";
  points: Point[];
  corners?: CornerPoints;
}

// Backward-compatibility alias for quadrilateral
export type QuadrilateralGeometry = FlatGeometry | { type: "quadrilateral"; corners: CornerPoints };

/**
 * Discriminated union of all supported screen geometries.
 */
export type ScreenGeometry =
  | FlatGeometry
  | CurvedGeometry
  | CylindricalGeometry
  | LShapeGeometry
  | CustomGeometry
  | { type: "quadrilateral"; corners: CornerPoints };

/**
 * Physical cabinet hardware specifications (dimensions in millimeters).
 */
export interface PhysicalCabinetSpec {
  widthMm: number;
  heightMm: number;
  pitchMm: number;
  cabinetWidthMm?: number;
  cabinetHeightMm?: number;
}

/**
 * Helper to get the canonical shape type string.
 */
export function getGeometryShapeType(geom: ScreenGeometry): ScreenShapeType {
  if (geom.type === "quadrilateral") return "flat";
  return geom.type;
}
