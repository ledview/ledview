import type { LensSource } from "@/types/editor";

export const DEFAULT_ASSUMED_FOCAL_35MM = 26;

export interface CameraIntrinsics {
  fx: number;
  fy: number;
  cx: number;
  cy: number;
  focal35mm: number;
  imageWidthPx: number;
  imageHeightPx: number;
  lensSource: LensSource;
}

/**
 * Computes pinhole camera intrinsics K from image dimensions and 35mm-equivalent focal length.
 * Landscape: f = (focal35mm / 36) * imageWidthPx
 * Portrait:  f = (focal35mm / 36) * imageHeightPx
 * Principal point at image center, square pixels.
 */
export function computeIntrinsics(
  imageWidthPx: number,
  imageHeightPx: number,
  focal35mm: number = DEFAULT_ASSUMED_FOCAL_35MM,
  lensSource: LensSource = "assumed"
): CameraIntrinsics {
  const safeW = Math.max(1, imageWidthPx);
  const safeH = Math.max(1, imageHeightPx);
  const safeFocal = Number.isFinite(focal35mm) && focal35mm > 4 ? focal35mm : DEFAULT_ASSUMED_FOCAL_35MM;

  const isPortrait = safeH > safeW;
  const f = (safeFocal / 36) * (isPortrait ? safeH : safeW);

  return {
    fx: f,
    fy: f,
    cx: safeW / 2,
    cy: safeH / 2,
    focal35mm: safeFocal,
    imageWidthPx: safeW,
    imageHeightPx: safeH,
    lensSource,
  };
}

export interface ExifFocalResult {
  focal35mm: number;
  lensSource: "exif" | "assumed";
}

/**
 * Reads FocalLengthIn35mmFilm from EXIF metadata when present.
 * Falls back to 26 mm equivalent ("assumed") if stripped or unavailable.
 */
export async function readFocalLength35mm(
  input: File | ArrayBuffer | Uint8Array
): Promise<ExifFocalResult> {
  try {
    const exifrMod = await import("exifr");
    const exifr = exifrMod.default ?? exifrMod;
    const parsed = (await exifr.parse(input, [
      "FocalLengthIn35mmFilm",
      "FocalLength",
    ])) as { FocalLengthIn35mmFilm?: number; FocalLength?: number } | null;

    if (
      parsed &&
      typeof parsed.FocalLengthIn35mmFilm === "number" &&
      Number.isFinite(parsed.FocalLengthIn35mmFilm) &&
      parsed.FocalLengthIn35mmFilm > 4 &&
      parsed.FocalLengthIn35mmFilm < 500
    ) {
      return {
        focal35mm: Math.round(parsed.FocalLengthIn35mmFilm),
        lensSource: "exif",
      };
    }
  } catch {
    // Strip / unsupported format -> fall back to assumed 26mm
  }
  return {
    focal35mm: DEFAULT_ASSUMED_FOCAL_35MM,
    lensSource: "assumed",
  };
}
