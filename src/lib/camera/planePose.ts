import type {
  CornerPoints,
  Point,
  CameraConfidence,
  LShapeCornerPoints,
} from "../../types/editor";
import { computeIntrinsics, type CameraIntrinsics } from "./intrinsics";
import { projectPoint, type Point3D, type RotationMatrix, type Vec3 } from "./project";
import {
  recoverAspectFromQuad,
  snapCabinetLayoutToAspect,
  type SnappedCabinetLayout,
} from "./aspectRecovery";

export type CornerResidualKey = "TL" | "TR" | "BR" | "BL" | "ST" | "SB";

export interface CornerResidual {
  key: CornerResidualKey;
  observed: Point;
  projected: Point;
  dx: number;
  dy: number;
  errPx: number;
}

export interface PlanePoseResult {
  K: CameraIntrinsics;
  R: RotationMatrix;
  t: Vec3;
  reprojectionRmsPx: number;
  formattedError: string;
  confidence: CameraConfidence;
  orthogonalityError: number;
  aspectError: number;
  recoveredAspect: number;
  buildableAspect?: number;
  snappedLayout?: SnappedCabinetLayout;
  cornerResiduals: CornerResidual[];
  worstCorner: CornerResidual;
  hasExtraPoints: boolean;
  refWidthMm: number;
  refHeightMm: number;
}

export interface SolvePlanePoseOptions {
  /** When true, builds reference rectangle using recovered quad aspect rather than forcing caller's W/H ratio. */
  useRecoveredAspect?: boolean;
  /** True when independent points (vanishing lines, reference ruler, shared spine) verify camera K/pose. */
  hasExtraPoints?: boolean;
  /** Optional extra 3D-to-2D correspondences in wall-local mm -> px included in independent error evaluation. */
  extraObservations?: { p3d: Point3D; p2d: Point; label?: CornerResidualKey }[];
  /** Optional cabinet dimensions to compute snapped buildable layout & buildableAspect. */
  cabinetMm?: { w: number; h: number };
  /** Disable +/-40% focal sweep when lens focal length is pinned (e.g. EXIF or vanishing lines). */
  lockFocal?: boolean;
}

export interface LCornerPoseResult {
  left: PlanePoseResult;
  right: PlanePoseResult;
  reprojectionRmsPx: number;
  formattedError: string;
  spineResidualPx: number;
  cornerAngleDeg: number;
  confidence: CameraConfidence;
  recoveredAspectLeft: number;
  recoveredAspectRight: number;
  worstCorner: CornerResidual;
  cornerResiduals: CornerResidual[];
}

function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const v = Math.abs(M[row][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = row;
      }
    }
    if (maxVal < 1e-12) return null;

    if (pivotRow !== col) {
      [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
    }

    const pivot = M[col][col];
    for (let j = col; j <= n; j++) {
      M[col][j] /= pivot;
    }

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

function vecLen(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z);
}

function vecDot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function vecCross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function vecScale(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

function vecAdd(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function matMul3(A: number[][], B: number[][]): number[][] {
  const out = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      out[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
    }
  }
  return out;
}

function rodriguesMatrix(wx: number, wy: number, wz: number): number[][] {
  const theta = Math.hypot(wx, wy, wz);
  if (theta < 1e-10) {
    return [
      [1, -wz, wy],
      [wz, 1, -wx],
      [-wy, wx, 1],
    ];
  }
  const kx = wx / theta;
  const ky = wy / theta;
  const kz = wz / theta;
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const v = 1 - c;
  return [
    [kx * kx * v + c, kx * ky * v - kz * s, kx * kz * v + ky * s],
    [ky * kx * v + kz * s, ky * ky * v + c, ky * kz * v - kx * s],
    [kz * kx * v - ky * s, kz * ky * v + kx * s, kz * kz * v + c],
  ];
}

function rotateMatrix(dW: [number, number, number], R: RotationMatrix): RotationMatrix {
  const dR = rodriguesMatrix(dW[0], dW[1], dW[2]);
  const Rarr = [
    [R.r1.x, R.r2.x, R.r3.x],
    [R.r1.y, R.r2.y, R.r3.y],
    [R.r1.z, R.r2.z, R.r3.z],
  ];
  const next = matMul3(dR, Rarr);
  return orthonormalizeRotation(
    { x: next[0][0], y: next[1][0], z: next[2][0] },
    { x: next[0][1], y: next[1][1], z: next[2][1] },
    { x: next[0][2], y: next[1][2], z: next[2][2] }
  );
}

/**
 * Orthonormalizes 3x3 matrix [c0, c1, c2] to nearest SO(3) rotation via Jacobi polar decomposition.
 */
function orthonormalizeRotation(c0: Vec3, c1: Vec3, c2: Vec3): RotationMatrix {
  const G: number[][] = [
    [vecDot(c0, c0), vecDot(c0, c1), vecDot(c0, c2)],
    [vecDot(c1, c0), vecDot(c1, c1), vecDot(c1, c2)],
    [vecDot(c2, c0), vecDot(c2, c1), vecDot(c2, c2)],
  ];
  const V: number[][] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];

  for (let sweep = 0; sweep < 15; sweep++) {
    for (let p = 0; p < 3; p++) {
      for (let q = p + 1; q < 3; q++) {
        const gpq = G[p][q];
        if (Math.abs(gpq) < 1e-14) continue;
        const tau = (G[q][q] - G[p][p]) / (2 * gpq);
        const t =
          tau >= 0
            ? 1 / (tau + Math.sqrt(1 + tau * tau))
            : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;

        const gpp = G[p][p];
        const gqq = G[q][q];
        G[p][p] = gpp - t * gpq;
        G[q][q] = gqq + t * gpq;
        G[p][q] = 0;
        G[q][p] = 0;

        for (let r = 0; r < 3; r++) {
          if (r !== p && r !== q) {
            const grp = G[r][p];
            const grq = G[r][q];
            G[r][p] = G[p][r] = c * grp - s * grq;
            G[r][q] = G[q][r] = s * grp + c * grq;
          }
          const vrp = V[r][p];
          const vrq = V[r][q];
          V[r][p] = c * vrp - s * vrq;
          V[r][q] = s * vrp + c * vrq;
        }
      }
    }
  }

  const invSqrt = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let k = 0; k < 3; k++) {
    const invS = 1 / Math.sqrt(Math.max(1e-12, G[k][k]));
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        invSqrt[i][j] += V[i][k] * invS * V[j][k];
      }
    }
  }

  const Mrows = [
    [c0.x, c1.x, c2.x],
    [c0.y, c1.y, c2.y],
    [c0.z, c1.z, c2.z],
  ];
  const Rmat = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      Rmat[i][j] =
        Mrows[i][0] * invSqrt[0][j] +
        Mrows[i][1] * invSqrt[1][j] +
        Mrows[i][2] * invSqrt[2][j];
    }
  }

  const r1: Vec3 = { x: Rmat[0][0], y: Rmat[1][0], z: Rmat[2][0] };
  const r2: Vec3 = { x: Rmat[0][1], y: Rmat[1][1], z: Rmat[2][1] };
  const r3: Vec3 = vecCross(r1, r2);
  return { r1, r2, r3 };
}

/**
 * Optimal linear least-squares translation t for known rotation R and 3D->2D correspondences.
 */
function solveTranslationForR(
  worldPts: Point3D[],
  obsPts: Point[],
  K: CameraIntrinsics,
  R: RotationMatrix
): Vec3 | null {
  const AtA = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const Atb = [0, 0, 0];

  for (let i = 0; i < worldPts.length; i++) {
    const P = worldPts[i];
    const qx = R.r1.x * P.x + R.r2.x * P.y + R.r3.x * P.z;
    const qy = R.r1.y * P.x + R.r2.y * P.y + R.r3.y * P.z;
    const qz = R.r1.z * P.x + R.r2.z * P.y + R.r3.z * P.z;
    const xn = (obsPts[i].x - K.cx) / K.fx;
    const yn = (obsPts[i].y - K.cy) / K.fy;

    // Equation 1: tx - xn*tz = xn*qz - qx
    const rA1 = [1, 0, -xn];
    const b1 = xn * qz - qx;
    // Equation 2: ty - yn*tz = yn*qz - qy
    const rA2 = [0, 1, -yn];
    const b2 = yn * qz - qy;

    for (let r = 0; r < 3; r++) {
      Atb[r] += rA1[r] * b1 + rA2[r] * b2;
      for (let c = 0; c < 3; c++) {
        AtA[r][c] += rA1[r] * rA1[c] + rA2[r] * rA2[c];
      }
    }
  }

  const sol = solveLinearSystem(AtA, Atb);
  if (!sol || !Number.isFinite(sol[2]) || sol[2] <= 10) return null;
  return { x: sol[0], y: sol[1], z: sol[2] };
}

/**
 * 6-DoF Levenberg-Marquardt PnP refinement minimizing symmetric reprojection RMS.
 */
function refinePoseLM(
  worldPts: Point3D[],
  obsPts: Point[],
  K: CameraIntrinsics,
  initR: RotationMatrix,
  initT: Vec3
): { R: RotationMatrix; t: Vec3; rmsPx: number } {
  let R = initR;
  let t = solveTranslationForR(worldPts, obsPts, K, initR) ?? initT;

  const evalRms = (curR: RotationMatrix, curT: Vec3): number => {
    let sumSq = 0;
    for (let i = 0; i < worldPts.length; i++) {
      const p = projectPoint(worldPts[i], K, curR, curT);
      const dx = p.x - obsPts[i].x;
      const dy = p.y - obsPts[i].y;
      sumSq += dx * dx + dy * dy;
    }
    return Math.sqrt(sumSq / Math.max(1, worldPts.length));
  };

  let curRms = evalRms(R, t);
  let lambda = 1e-3;

  for (let iter = 0; iter < 15; iter++) {
    if (curRms < 1e-4) break;
    const H = Array.from({ length: 6 }, () => Array(6).fill(0));
    const g = Array(6).fill(0);

    for (let i = 0; i < worldPts.length; i++) {
      const P = worldPts[i];
      const q = {
        x: R.r1.x * P.x + R.r2.x * P.y + R.r3.x * P.z,
        y: R.r1.y * P.x + R.r2.y * P.y + R.r3.y * P.z,
        z: R.r1.z * P.x + R.r2.z * P.y + R.r3.z * P.z,
      };
      const c = vecAdd(q, t);
      const z = Math.abs(c.z) < 1e-3 ? 1e-3 : c.z;
      const z2 = z * z;
      const uPred = K.fx * (c.x / z) + K.cx;
      const vPred = K.fy * (c.y / z) + K.cy;
      const rx = uPred - obsPts[i].x;
      const ry = vPred - obsPts[i].y;

      // dC/d[dwx, dwy, dwz, dtx, dty, dtz] = [-[q]_x | I_3]
      // q x d? d = dw x q -> [dwy*qz - dwz*qy, dwz*qx - dwx*qz, dwx*qy - dwy*qx]
      const dCx = [0, q.z, -q.y, 1, 0, 0];
      const dCy = [-q.z, 0, q.x, 0, 1, 0];
      const dCz = [q.y, -q.x, 0, 0, 0, 1];

      const Ju = Array(6);
      const Jv = Array(6);
      for (let k = 0; k < 6; k++) {
        Ju[k] = (K.fx / z) * dCx[k] - ((K.fx * c.x) / z2) * dCz[k];
        Jv[k] = (K.fy / z) * dCy[k] - ((K.fy * c.y) / z2) * dCz[k];
      }

      for (let r = 0; r < 6; r++) {
        g[r] += Ju[r] * rx + Jv[r] * ry;
        for (let col = 0; col < 6; col++) {
          H[r][col] += Ju[r] * Ju[col] + Jv[r] * Jv[col];
        }
      }
    }

    const damped = H.map((row, rIdx) =>
      row.map((val, cIdx) => (rIdx === cIdx ? val + lambda * Math.max(1e-6, val) : val))
    );
    const rhs = g.map((v) => -v);
    const delta = solveLinearSystem(damped, rhs);
    if (!delta) {
      lambda *= 10;
      continue;
    }

    const candR = rotateMatrix([delta[0], delta[1], delta[2]], R);
    const candT = { x: t.x + delta[3], y: t.y + delta[4], z: t.z + delta[5] };
    const candRms = evalRms(candR, candT);
    if (candRms < curRms) {
      R = candR;
      t = candT;
      curRms = candRms;
      lambda = Math.max(1e-6, lambda * 0.5);
    } else {
      lambda *= 5;
    }
  }

  return { R, t, rmsPx: curRms };
}

export function classifyConfidenceByDiag(
  rmsPx: number,
  imageWidthPx: number,
  imageHeightPx: number,
  orthogonalityError: number,
  hasExtraPoints: boolean
): { confidence: CameraConfidence; formattedError: string } {
  const diagPx = Math.max(1, Math.hypot(imageWidthPx, imageHeightPx));
  const rel = rmsPx / diagPx;

  let confidence: CameraConfidence = "low";
  if (rel < 0.0015 && orthogonalityError < 0.2) {
    confidence = "high";
  } else if (rel < 0.004 && orthogonalityError < 0.35) {
    confidence = "medium";
  }

  // A4: Never print 0.00 px; cap at "medium" when < 0.05 px without extra independent points
  if (rmsPx < 0.05) {
    if (!hasExtraPoints) {
      if (confidence === "high") confidence = "medium";
      return {
        confidence,
        formattedError: "< 0.05 px (4 points define the fit)",
      };
    }
    return {
      confidence,
      formattedError: "< 0.05 px",
    };
  }

  return {
    confidence,
    formattedError: `${rmsPx.toFixed(2)} px`,
  };
}

function decomposeWithK(
  h1: Vec3,
  h2: Vec3,
  h3: Vec3,
  K: CameraIntrinsics,
  refW: number,
  refH: number,
  corners: CornerPoints,
  recoveredAspect: number,
  hasExtraPoints: boolean,
  extraObservations?: { p3d: Point3D; p2d: Point; label?: CornerResidualKey }[],
  cabinetMm?: { w: number; h: number }
): PlanePoseResult {
  const kInv = (v: Vec3): Vec3 => ({
    x: (v.x - K.cx * v.z) / K.fx,
    y: (v.y - K.cy * v.z) / K.fy,
    z: v.z,
  });

  let r1Raw = kInv(h1);
  let r2Raw = kInv(h2);
  let tRaw = kInv(h3);

  // Wall origin (0,0,0) must sit in front of the camera (t.z > 0)
  if (tRaw.z < 0) {
    r1Raw = vecScale(r1Raw, -1);
    r2Raw = vecScale(r2Raw, -1);
    tRaw = vecScale(tRaw, -1);
  }

  const norm1 = Math.max(1e-12, vecLen(r1Raw));
  const norm2 = Math.max(1e-12, vecLen(r2Raw));
  const r1Unit = vecScale(r1Raw, 1 / norm1);
  const r2Unit = vecScale(r2Raw, 1 / norm2);

  const orthogonalityError = Math.abs(vecDot(r1Unit, r2Unit));
  const aspectError = Math.abs(norm1 / norm2 - 1);

  const lambda = 1 / Math.sqrt(norm1 * norm2);
  const r1 = vecScale(r1Raw, lambda);
  const r2 = vecScale(r2Raw, lambda);
  const r3 = vecCross(r1, r2);
  const initT = vecScale(tRaw, lambda);
  const initR = orthonormalizeRotation(r1, r2, r3);

  const worldCorners: { key: CornerResidualKey; p3d: Point3D; obs: Point }[] = [
    { key: "TL", p3d: { x: 0, y: refH, z: 0 }, obs: corners.topLeft },
    { key: "TR", p3d: { x: refW, y: refH, z: 0 }, obs: corners.topRight },
    { key: "BR", p3d: { x: refW, y: 0, z: 0 }, obs: corners.bottomRight },
    { key: "BL", p3d: { x: 0, y: 0, z: 0 }, obs: corners.bottomLeft },
  ];

  const allWorld = [
    ...worldCorners.map((c) => c.p3d),
    ...(extraObservations ?? []).map((e) => e.p3d),
  ];
  const allObs = [
    ...worldCorners.map((c) => c.obs),
    ...(extraObservations ?? []).map((e) => e.p2d),
  ];

  const refined = refinePoseLM(allWorld, allObs, K, initR, initT);

  const cornerResiduals: CornerResidual[] = worldCorners.map((c) => {
    const projected = projectPoint(c.p3d, K, refined.R, refined.t);
    const dx = projected.x - c.obs.x;
    const dy = projected.y - c.obs.y;
    const errPx = Math.hypot(dx, dy);
    return {
      key: c.key,
      observed: c.obs,
      projected,
      dx: Number(dx.toFixed(2)),
      dy: Number(dy.toFixed(2)),
      errPx: Number(errPx.toFixed(3)),
    };
  });

  let worstCorner = cornerResiduals[0];
  for (const cr of cornerResiduals) {
    if (cr.errPx > worstCorner.errPx) worstCorner = cr;
  }

  let sumSq = 0;
  for (const cr of cornerResiduals) {
    sumSq += cr.dx * cr.dx + cr.dy * cr.dy;
  }
  for (const ex of extraObservations ?? []) {
    const p = projectPoint(ex.p3d, K, refined.R, refined.t);
    const dx = p.x - ex.p2d.x;
    const dy = p.y - ex.p2d.y;
    sumSq += dx * dx + dy * dy;
  }
  const totalCount = cornerResiduals.length + (extraObservations?.length ?? 0);
  const reprojectionRmsPx = Number(Math.sqrt(sumSq / Math.max(1, totalCount)).toFixed(3));

  const effectiveExtra = hasExtraPoints || (extraObservations?.length ?? 0) > 0;
  const { confidence, formattedError } = classifyConfidenceByDiag(
    reprojectionRmsPx,
    K.imageWidthPx,
    K.imageHeightPx,
    orthogonalityError,
    effectiveExtra
  );

  const snappedLayout = cabinetMm
    ? snapCabinetLayoutToAspect(recoveredAspect, refW, cabinetMm.w, cabinetMm.h)
    : undefined;

  return {
    K,
    R: refined.R,
    t: refined.t,
    reprojectionRmsPx,
    formattedError,
    confidence,
    orthogonalityError: Number(orthogonalityError.toFixed(4)),
    aspectError: Number(aspectError.toFixed(4)),
    recoveredAspect: Number(recoveredAspect.toFixed(4)),
    buildableAspect: snappedLayout?.buildableAspect,
    snappedLayout,
    cornerResiduals,
    worstCorner,
    hasExtraPoints: effectiveExtra,
    refWidthMm: refW,
    refHeightMm: refH,
  };
}

/**
 * Computes planar camera pose (K, R, t) from a 4-corner quad.
 * Step A2/A4: recovers true rectangle aspect from the quad directly when physical size is uncalibrated
 * (`useRecoveredAspect`), refines symmetric 6-DoF rigid pose (R, t), and reports honest residuals + A5 confidence.
 */
export function solvePlanePose(
  corners: CornerPoints,
  widthMm: number,
  heightMm: number,
  intrinsics: CameraIntrinsics,
  options: SolvePlanePoseOptions = {}
): PlanePoseResult {
  const safeW = Math.max(1, widthMm);
  const aspectRes = recoverAspectFromQuad(corners, intrinsics);
  const recoveredAspect = aspectRes.aspect;

  const refW = safeW;
  const refH = options.useRecoveredAspect
    ? Math.max(10, safeW / recoveredAspect)
    : Math.max(1, heightMm);

  const normScale = Math.max(refW, refH);
  const src: Point[] = [
    { x: 0, y: refH / normScale },
    { x: refW / normScale, y: refH / normScale },
    { x: refW / normScale, y: 0 },
    { x: 0, y: 0 },
  ];
  const dst: Point[] = [
    corners.topLeft,
    corners.topRight,
    corners.bottomRight,
    corners.bottomLeft,
  ];

  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const X = src[i].x;
    const Y = src[i].y;
    const u = dst[i].x;
    const v = dst[i].y;
    A.push([X, Y, 1, 0, 0, 0, -X * u, -Y * u]);
    b.push(u);
    A.push([0, 0, 0, X, Y, 1, -X * v, -Y * v]);
    b.push(v);
  }

  const h = solveLinearSystem(A, b);
  if (!h) {
    const fallbackR: RotationMatrix = {
      r1: { x: 1, y: 0, z: 0 },
      r2: { x: 0, y: -1, z: 0 },
      r3: { x: 0, y: 0, z: -1 },
    };
    const zeroResiduals: CornerResidual[] = [
      { key: "TL", observed: corners.topLeft, projected: corners.topLeft, dx: 0, dy: 0, errPx: 999 },
      { key: "TR", observed: corners.topRight, projected: corners.topRight, dx: 0, dy: 0, errPx: 999 },
      { key: "BR", observed: corners.bottomRight, projected: corners.bottomRight, dx: 0, dy: 0, errPx: 999 },
      { key: "BL", observed: corners.bottomLeft, projected: corners.bottomLeft, dx: 0, dy: 0, errPx: 999 },
    ];
    return {
      K: intrinsics,
      R: fallbackR,
      t: { x: -refW / 2, y: refH / 2, z: refW * 2 },
      reprojectionRmsPx: 999,
      formattedError: "999.00 px",
      confidence: "low",
      orthogonalityError: 1,
      aspectError: 1,
      recoveredAspect: Number(recoveredAspect.toFixed(4)),
      cornerResiduals: zeroResiduals,
      worstCorner: zeroResiduals[0],
      hasExtraPoints: false,
      refWidthMm: refW,
      refHeightMm: refH,
    };
  }

  const h1: Vec3 = { x: h[0] / normScale, y: h[3] / normScale, z: h[6] / normScale };
  const h2: Vec3 = { x: h[1] / normScale, y: h[4] / normScale, z: h[7] / normScale };
  const h3: Vec3 = { x: h[2], y: h[5], z: 1 };

  const hasExtra = Boolean(
    options.hasExtraPoints ||
      intrinsics.lensSource === "vanishing_lines" ||
      intrinsics.lensSource === "exif" && (options.extraObservations?.length ?? 0) > 0
  );

  const initial = decomposeWithK(
    h1,
    h2,
    h3,
    intrinsics,
    refW,
    refH,
    corners,
    recoveredAspect,
    hasExtra,
    options.extraObservations,
    options.cabinetMm
  );

  const lockFocal =
    options.lockFocal ??
    (intrinsics.lensSource === "exif" || intrinsics.lensSource === "vanishing_lines");

  if (lockFocal || (initial.orthogonalityError < 0.08 && initial.aspectError < 0.08)) {
    return initial;
  }

  // Focal length sweep ±40% only when lens is uncalibrated ("assumed")
  let best = initial;
  let bestScore = initial.orthogonalityError + initial.aspectError + initial.reprojectionRmsPx / 1000;

  for (let step = 0; step <= 20; step++) {
    const factor = 0.6 + (0.8 * step) / 20;
    const candidateFocal = intrinsics.focal35mm * factor;
    const candidateK = computeIntrinsics(
      intrinsics.imageWidthPx,
      intrinsics.imageHeightPx,
      candidateFocal,
      "estimated"
    );
    const candAsp = options.useRecoveredAspect
      ? recoverAspectFromQuad(corners, candidateK).aspect
      : recoveredAspect;
    const candH = options.useRecoveredAspect ? Math.max(10, safeW / candAsp) : refH;
    const candNorm = Math.max(safeW, candH);
    const candH1: Vec3 = { x: (h[0] / normScale) * (normScale / candNorm) * (candNorm / safeW) * (safeW / refW), y: 0, z: 0 };
    void candH1;

    // Recompute exact homography for candidate aspect when useRecoveredAspect is enabled
    let curH1 = h1;
    let curH2 = h2;
    let curH3 = h3;
    if (options.useRecoveredAspect && Math.abs(candH - refH) > 1e-3) {
      const cSrc: Point[] = [
        { x: 0, y: candH / candNorm },
        { x: refW / candNorm, y: candH / candNorm },
        { x: refW / candNorm, y: 0 },
        { x: 0, y: 0 },
      ];
      const cA: number[][] = [];
      const cb: number[] = [];
      for (let i = 0; i < 4; i++) {
        const X = cSrc[i].x;
        const Y = cSrc[i].y;
        const u = dst[i].x;
        const v = dst[i].y;
        cA.push([X, Y, 1, 0, 0, 0, -X * u, -Y * u]);
        cb.push(u);
        cA.push([0, 0, 0, X, Y, 1, -X * v, -Y * v]);
        cb.push(v);
      }
      const ch = solveLinearSystem(cA, cb);
      if (ch) {
        curH1 = { x: ch[0] / candNorm, y: ch[3] / candNorm, z: ch[6] / candNorm };
        curH2 = { x: ch[1] / candNorm, y: ch[4] / candNorm, z: ch[7] / candNorm };
        curH3 = { x: ch[2], y: ch[5], z: 1 };
      }
    }

    const candidate = decomposeWithK(
      curH1,
      curH2,
      curH3,
      candidateK,
      refW,
      candH,
      corners,
      candAsp,
      hasExtra,
      options.extraObservations,
      options.cabinetMm
    );
    const score =
      candidate.orthogonalityError + candidate.aspectError + candidate.reprojectionRmsPx / 1000;
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return best;
}

/**
 * Step A4 & A6: Solves both planes of an L-corner wrap and reports the residual
 * of the shared spine edge plus corner normals angle.
 */
export function solveLCornerPose(
  points: LShapeCornerPoints,
  widthMm: number,
  heightMm: number,
  splitRatio: number,
  K: CameraIntrinsics,
  cabinetMm?: { w: number; h: number }
): LCornerPoseResult {
  const safeH = Math.max(100, heightMm);
  const leftCorners: CornerPoints = {
    topLeft: points.topLeft,
    topRight: points.spineTop,
    bottomRight: points.spineBottom,
    bottomLeft: points.bottomLeft,
  };
  const rightCorners: CornerPoints = {
    topLeft: points.spineTop,
    topRight: points.topRight,
    bottomRight: points.bottomRight,
    bottomLeft: points.spineBottom,
  };

  const aspL = recoverAspectFromQuad(leftCorners, K).aspect;
  const aspR = recoverAspectFromQuad(rightCorners, K).aspect;
  const nomW_L = Math.max(100, widthMm * splitRatio);
  const nomW_R = Math.max(100, widthMm * (1 - splitRatio));

  const left = solvePlanePose(leftCorners, nomW_L, safeH, K, {
    useRecoveredAspect: true,
    hasExtraPoints: true,
    lockFocal: true,
    cabinetMm,
  });
  const right = solvePlanePose(rightCorners, nomW_R, safeH, K, {
    useRecoveredAspect: true,
    hasExtraPoints: true,
    lockFocal: true,
    cabinetMm,
  });

  // Left plane's right edge (x = refWidthMm, y in {refHeightMm, 0}) vs Right plane's left edge (x = 0, y in {refHeightMm, 0})
  const stL = projectPoint({ x: left.refWidthMm, y: left.refHeightMm, z: 0 }, K, left.R, left.t);
  const sbL = projectPoint({ x: left.refWidthMm, y: 0, z: 0 }, K, left.R, left.t);
  const stR = projectPoint({ x: 0, y: right.refHeightMm, z: 0 }, K, right.R, right.t);
  const sbR = projectPoint({ x: 0, y: 0, z: 0 }, K, right.R, right.t);

  const spineTopDisagree = Math.hypot(stL.x - stR.x, stL.y - stR.y);
  const spineBotDisagree = Math.hypot(sbL.x - sbR.x, sbL.y - sbR.y);
  const stObsErrL = Math.hypot(stL.x - points.spineTop.x, stL.y - points.spineTop.y);
  const stObsErrR = Math.hypot(stR.x - points.spineTop.x, stR.y - points.spineTop.y);
  const sbObsErrL = Math.hypot(sbL.x - points.spineBottom.x, sbL.y - points.spineBottom.y);
  const sbObsErrR = Math.hypot(sbR.x - points.spineBottom.x, sbR.y - points.spineBottom.y);

  const spineResidualPx = Number(
    Math.sqrt(
      (spineTopDisagree * spineTopDisagree +
        spineBotDisagree * spineBotDisagree +
        stObsErrL * stObsErrL +
        stObsErrR * stObsErrR +
        sbObsErrL * sbObsErrL +
        sbObsErrR * sbObsErrR) /
        6
    ).toFixed(3)
  );

  // Corner angle between Left and Right surface normals
  const nDot = Math.max(-1, Math.min(1, vecDot(left.R.r3, right.R.r3)));
  const cornerAngleDeg = Number(((Math.acos(nDot) * 180) / Math.PI).toFixed(2));

  // Combined 6-vertex + shared-spine RMS
  const allResiduals: CornerResidual[] = [
    ...left.cornerResiduals.filter((c) => c.key === "TL" || c.key === "BL"),
    {
      key: "ST",
      observed: points.spineTop,
      projected: { x: (stL.x + stR.x) / 2, y: (stL.y + stR.y) / 2 },
      dx: Number(((stL.x + stR.x) / 2 - points.spineTop.x).toFixed(2)),
      dy: Number(((stL.y + stR.y) / 2 - points.spineTop.y).toFixed(2)),
      errPx: Number(Math.max(stObsErrL, stObsErrR, spineTopDisagree).toFixed(3)),
    },
    {
      key: "SB",
      observed: points.spineBottom,
      projected: { x: (sbL.x + sbR.x) / 2, y: (sbL.y + sbR.y) / 2 },
      dx: Number(((sbL.x + sbR.x) / 2 - points.spineBottom.x).toFixed(2)),
      dy: Number(((sbL.y + sbR.y) / 2 - points.spineBottom.y).toFixed(2)),
      errPx: Number(Math.max(sbObsErrL, sbObsErrR, spineBotDisagree).toFixed(3)),
    },
    ...right.cornerResiduals.filter((c) => c.key === "TR" || c.key === "BR"),
  ];

  let worstCorner = allResiduals[0];
  let sumSq = 0;
  for (const r of allResiduals) {
    if (r.errPx > worstCorner.errPx) worstCorner = r;
    sumSq += r.errPx * r.errPx;
  }
  const combinedRms = Number(Math.sqrt(sumSq / allResiduals.length).toFixed(3));
  const combinedOrtho = Math.max(left.orthogonalityError, right.orthogonalityError);
  const { confidence, formattedError } = classifyConfidenceByDiag(
    combinedRms,
    K.imageWidthPx,
    K.imageHeightPx,
    combinedOrtho,
    true
  );

  return {
    left,
    right,
    reprojectionRmsPx: combinedRms,
    formattedError,
    spineResidualPx,
    cornerAngleDeg,
    confidence,
    recoveredAspectLeft: Number(aspL.toFixed(4)),
    recoveredAspectRight: Number(aspR.toFixed(4)),
    worstCorner,
    cornerResiduals: allResiduals,
  };
}

/**
 * Backward-compatible aspect recovery helper using projective quad formula from Step A2.
 */
export function recoverAspectRatioWithK(
  corners: CornerPoints,
  K: CameraIntrinsics
): number | null {
  return recoverAspectFromQuad(corners, K).aspect;
}
