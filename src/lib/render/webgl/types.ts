import type { Point } from "@/types/editor";
import type { CameraIntrinsics } from "@/lib/camera/intrinsics";
import type { RotationMatrix, Vec3 } from "@/lib/camera/project";

export interface WebGLWingMesh {
  /** 3D vertices in wall-local mm [x0,y0,z0, ...] */
  positions3d: Float32Array;
  /** 3D outward surface normals in wall-local space [nx0,ny0,nz0, ...] */
  normals3d: Float32Array;
  /** Screen normalized UVs [u0,v0, ...] (u: 0..1 left-right, v: 0..1 top-bottom) */
  uvs: Float32Array;
  /** 2D corner-pin residual offset in photo px [dx0,dy0, ...] multiplied by Zc in vertex shader */
  pinOffsets: Float32Array;
  /** Triangle vertex indices */
  indices: Uint16Array;
  /** Pinhole intrinsics & extrinsic pose K[R|t] */
  K: CameraIntrinsics;
  R: RotationMatrix;
  t: Vec3;
  /** True when vertices already live in 2D photo space (custom free-form polygons) */
  isScreenSpace?: boolean;
}

export interface WebGLScreenGeometryData {
  wings: WebGLWingMesh[];
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  };
  borderPolygon: Point[];
  curveLimitedMessage?: string | null;
}
