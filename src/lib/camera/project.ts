import type { Point } from "@/types/editor";
import type { CameraIntrinsics } from "./intrinsics";

/**
 * 3D point in wall-local coordinates (mm):
 * - X: along the wall to the right (mm)
 * - Y: up (mm)
 * - Z: toward the viewer (mm)
 */
export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 3x3 column-major rotation matrix stored as columns [r1, r2, r3] */
export interface RotationMatrix {
  r1: Vec3;
  r2: Vec3;
  r3: Vec3;
}

/**
 * Projects a 3D wall-space point (mm) into 2D image pixel coordinates using K[R|t].
 */
export function projectPoint(
  P3d: Point3D,
  K: CameraIntrinsics,
  R: RotationMatrix,
  t: Vec3
): Point {
  const xc = R.r1.x * P3d.x + R.r2.x * P3d.y + R.r3.x * P3d.z + t.x;
  const yc = R.r1.y * P3d.x + R.r2.y * P3d.y + R.r3.y * P3d.z + t.y;
  const zc = R.r1.z * P3d.x + R.r2.z * P3d.y + R.r3.z * P3d.z + t.z;

  const safeZ = Math.abs(zc) < 1e-4 ? (zc >= 0 ? 1e-4 : -1e-4) : zc;
  return {
    x: K.fx * (xc / safeZ) + K.cx,
    y: K.fy * (yc / safeZ) + K.cy,
  };
}
