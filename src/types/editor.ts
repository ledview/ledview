import type {
  ScreenGeometry,
  ScreenShapeType,
  DeformableMesh,
  FlatGeometry,
  CurvedGeometry,
  CylindricalGeometry,
  LShapeGeometry,
  LShapeCornerPoints,
  LShapeCornerKey,
  CustomGeometry,
  QuadrilateralGeometry,
  PhysicalCabinetSpec,
  CurveMode,
} from "./geometry";
import type { LightingEnvironment } from "@/lib/hardware/build";

export type {
  ScreenGeometry,
  ScreenShapeType,
  DeformableMesh,
  FlatGeometry,
  CurvedGeometry,
  CurveMode,
  CylindricalGeometry,
  LShapeGeometry,
  LShapeCornerPoints,
  LShapeCornerKey,
  CustomGeometry,
  QuadrilateralGeometry,
  PhysicalCabinetSpec,
};

export interface Point {
  x: number;
  y: number;
}

export interface CornerPoints {
  topLeft: Point;
  topRight: Point;
  bottomRight: Point;
  bottomLeft: Point;
}

export type CornerKey = keyof CornerPoints;

export type AnyCornerKey = CornerKey | LShapeCornerKey | `custom-${number}` | string;

export type MediaType = "image" | "video";

export interface MediaAsset {
  id: string;
  type: MediaType;
  file: File;
  url: string;
  name: string;
  width: number;
  height: number;
  aspectRatio: number;
  element: HTMLImageElement | HTMLVideoElement;
  /** Optional worker-decoded interactive preview bitmap (downscaled <= 2560px long side) */
  previewBitmap?: ImageBitmap;
  isPlaying?: boolean;
  focal35mm?: number;
  lensSource?: LensSource;
}

// Backward-compatibility alias
export type PhotoData = MediaAsset;

export interface StageDimensions {
  width: number;
  height: number;
  scale: number;
  offsetX: number;
  offsetY: number;
}

export type TransformMode = "move" | "rotate" | "scale";

export interface OcclusionMask {
  id: string;
  name: string;
  points: Point[];
  featherPx: number;
}

export type ScaleSource = "reference" | "quick" | "none";
export type LensSource = "exif" | "assumed" | "estimated" | "vanishing_lines";
export type CameraConfidence = "high" | "medium" | "low";

export interface VanishingLinesData {
  pairA: [{ p1: Point; p2: Point }, { p1: Point; p2: Point }];
  pairB: [{ p1: Point; p2: Point }, { p1: Point; p2: Point }];
}

export interface LedScreenConfig {
  id: string;
  name: string;
  geometry: ScreenGeometry;
  brightness: number; // 50 to 160 (default 100) - Calibrated LED luminance
  blackLevel: number; // 0 to 100 (default 20) - Ambient daylight diode washout & contrast
  rotation?: number; // 0 to 360 degrees (spin / yaw)
  tilt?: number; // -45 to 45 degrees (pitch)
  glow?: number; // Legacy compatibility
  pitchMm: number; // e.g. 2.5
  physicalSpec?: PhysicalCabinetSpec;
  productId?: string;
  showCabinetGrid?: boolean;
  lightingEnv?: LightingEnvironment;
  scaleBadge?: string;
  scaleSource?: ScaleSource;
  statedViewingDistanceM?: number;
  occlusionMasks?: OcclusionMask[];
  focal35mm?: number;
  lensSource?: LensSource;
  vanishingLines?: VanishingLinesData;
  referencePoints?: [Point, Point];
  cameraConfidence?: CameraConfidence;
  reprojectionRmsPx?: number;
  visible: boolean;
  opacity: number;
  content: MediaAsset | null;
}

export interface EditorState {
  background: MediaAsset | null;
  stageDimensions: StageDimensions;
  screens: LedScreenConfig[];
  selectedId: string | null;
  isUploading: boolean;
}

export interface SerializedMediaAsset {
  id: string;
  type: MediaType;
  name: string;
  width: number;
  height: number;
  aspectRatio: number;
  dataUrl?: string;
}

export interface SerializedLedScreenConfig {
  id: string;
  name: string;
  geometry: ScreenGeometry;
  brightness: number;
  blackLevel: number;
  rotation?: number;
  tilt?: number;
  glow?: number;
  pitchMm: number;
  physicalSpec?: PhysicalCabinetSpec;
  productId?: string;
  showCabinetGrid?: boolean;
  lightingEnv?: LightingEnvironment;
  scaleBadge?: string;
  scaleSource?: ScaleSource;
  statedViewingDistanceM?: number;
  occlusionMasks?: OcclusionMask[];
  focal35mm?: number;
  lensSource?: LensSource;
  vanishingLines?: VanishingLinesData;
  referencePoints?: [Point, Point];
  cameraConfidence?: CameraConfidence;
  reprojectionRmsPx?: number;
  visible: boolean;
  opacity: number;
  content: SerializedMediaAsset | null;
}

export interface LedViewProject {
  schemaVersion?: number;
  ledviewVersion: string;
  name: string;
  savedAt: string;
  background: SerializedMediaAsset | null;
  screens: SerializedLedScreenConfig[];
}
