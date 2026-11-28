export type ArcDirection = "concave" | "convex";

export interface ArcSpecInput {
  arcLengthMm: number;
  rows: number;
  cabW: number;
  cabH: number;
  radiusMm: number;
  direction: ArcDirection;
}

export interface ArcSpecResult {
  arcLengthMm: number;
  radiusMm: number;
  centralAngleRad: number;
  centralAngleDeg: number;
  chordWidthMm: number;
  sagittaMm: number;
  anglePerCabinetDeg: number;
  wallHeightMm: number;
  direction: ArcDirection;
}

/**
 * Closed-form 3D circular arc geometry for curved LED walls.
 * - arcLengthMm = cols * cabW
 * - centralAngleRad = arcLengthMm / radiusMm (clamped to <= 2*PI)
 * - chordWidthMm = 2 * R * sin(theta / 2)
 * - sagittaMm = R * (1 - cos(theta / 2))
 * - anglePerCabinetDeg = (cabW / R) * (180 / PI)
 */
export function computeArcSpec(input: ArcSpecInput): ArcSpecResult {
  const safeArc = Math.max(10, input.arcLengthMm);
  // Single curved wall spans at most 180 deg (PI rad) so chord never folds backward
  const safeR = Math.max(safeArc / Math.PI + 1, input.radiusMm);
  const centralAngleRad = Math.min(Math.PI, safeArc / safeR);
  const centralAngleDeg = (centralAngleRad * 180) / Math.PI;
  const chordWidthMm = 2 * safeR * Math.sin(centralAngleRad / 2);
  const sagittaMm = safeR * (1 - Math.cos(centralAngleRad / 2));
  const anglePerCabinetDeg = ((input.cabW / safeR) * 180) / Math.PI;
  const wallHeightMm = Math.max(10, input.rows * input.cabH);

  return {
    arcLengthMm: Number(safeArc.toFixed(2)),
    radiusMm: Number(safeR.toFixed(2)),
    centralAngleRad,
    centralAngleDeg: Number(centralAngleDeg.toFixed(3)),
    chordWidthMm: Number(chordWidthMm.toFixed(2)),
    sagittaMm: Number(sagittaMm.toFixed(2)),
    anglePerCabinetDeg: Number(anglePerCabinetDeg.toFixed(3)),
    wallHeightMm: Number(wallHeightMm.toFixed(2)),
    direction: input.direction,
  };
}
