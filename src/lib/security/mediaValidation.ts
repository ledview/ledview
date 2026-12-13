export type AllowedMediaKind = "image" | "video";

export type AllowedMediaMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/gif"
  | "video/mp4"
  | "video/webm";

export interface MediaValidationResult {
  ok: boolean;
  mime?: AllowedMediaMime;
  kind?: AllowedMediaKind;
  error?: string;
}

const DEFAULT_MAX_IMAGE_BYTES = 50 * 1024 * 1024;
const DEFAULT_MAX_VIDEO_BYTES = 300 * 1024 * 1024;

export function getMaxImageBytes(): number {
  const mb = Number(process.env.LEDVIEW_MAX_IMAGE_MB || 50);
  return Number.isFinite(mb) && mb > 0 ? Math.round(mb * 1024 * 1024) : DEFAULT_MAX_IMAGE_BYTES;
}

export function getMaxVideoBytes(): number {
  const mb = Number(process.env.LEDVIEW_MAX_VIDEO_MB || 300);
  return Number.isFinite(mb) && mb > 0 ? Math.round(mb * 1024 * 1024) : DEFAULT_MAX_VIDEO_BYTES;
}

function startsWithAscii(bytes: Uint8Array, text: string, offset = 0): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function looksLikeTextMarkup(bytes: Uint8Array): boolean {
  const sample = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.subarray(0, Math.min(bytes.length, 512)))
    .trimStart()
    .toLowerCase();
  return (
    sample.startsWith("<svg") ||
    sample.startsWith("<?xml") ||
    sample.startsWith("<!doctype html") ||
    sample.startsWith("<html") ||
    sample.startsWith("<script") ||
    sample.includes("<svg") ||
    sample.includes("<script")
  );
}

/**
 * Inspects actual magic bytes (file signature), never trusting filename extensions alone.
 * Rejects SVG, HTML, scripts, and any non-allowlisted format.
 */
export function detectMediaMimeFromBytes(bytes: Uint8Array): AllowedMediaMime | null {
  if (bytes.length < 4) return null;
  if (looksLikeTextMarkup(bytes)) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // GIF87a / GIF89a
  if (startsWithAscii(bytes, "GIF87a") || startsWithAscii(bytes, "GIF89a")) {
    return "image/gif";
  }

  // WebP: RIFF....WEBP
  if (bytes.length >= 12 && startsWithAscii(bytes, "RIFF", 0) && startsWithAscii(bytes, "WEBP", 8)) {
    return "image/webp";
  }

  // MP4 / ISO BMFF: ....ftyp
  if (bytes.length >= 12 && startsWithAscii(bytes, "ftyp", 4)) {
    return "video/mp4";
  }

  // WebM / Matroska EBML header: 1A 45 DF A3
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return "video/webm";
  }

  return null;
}

export function validateMediaUpload(
  bytes: Uint8Array,
  declaredMime?: string,
  fileName?: string
): MediaValidationResult {
  const lowerName = (fileName || "").toLowerCase();
  const lowerMime = (declaredMime || "").toLowerCase();

  if (
    lowerName.endsWith(".svg") ||
    lowerName.endsWith(".html") ||
    lowerName.endsWith(".htm") ||
    lowerMime.includes("svg") ||
    lowerMime.includes("html")
  ) {
    return { ok: false, error: "SVG and HTML files are rejected for security." };
  }

  const detected = detectMediaMimeFromBytes(bytes);
  if (!detected) {
    return {
      ok: false,
      error: "Unsupported or unrecognized file signature. Allowed: JPEG, PNG, WebP, GIF, MP4, WebM.",
    };
  }

  const kind: AllowedMediaKind = detected.startsWith("video/") ? "video" : "image";
  const maxBytes = kind === "video" ? getMaxVideoBytes() : getMaxImageBytes();
  if (bytes.byteLength > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      ok: false,
      error: `${kind === "video" ? "Video" : "Image"} exceeds the ${maxMb} MB maximum size limit.`,
    };
  }

  return { ok: true, mime: detected, kind };
}

/**
 * Strips EXIF APP1 metadata (which includes GPS coordinates, camera serials, etc.)
 * from JPEG buffers before storing/sharing. Non-JPEG inputs are returned untouched.
 */
export function stripExifMetadataFromJpeg(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    return bytes;
  }

  const chunks: Uint8Array[] = [bytes.subarray(0, 2)];
  let pos = 2;

  while (pos + 1 < bytes.length) {
    if (bytes[pos] !== 0xff) {
      chunks.push(bytes.subarray(pos));
      break;
    }

    const marker = bytes[pos + 1];
    // Start of Scan (FF DA) or EOI (FF D9): copy remainder verbatim
    if (marker === 0xda || marker === 0xd9) {
      chunks.push(bytes.subarray(pos));
      break;
    }

    // Standalone markers without length
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) {
      chunks.push(bytes.subarray(pos, pos + 2));
      pos += 2;
      continue;
    }

    if (pos + 3 >= bytes.length) {
      chunks.push(bytes.subarray(pos));
      break;
    }

    const segLen = (bytes[pos + 2] << 8) | bytes[pos + 3];
    const nextPos = pos + 2 + segLen;
    if (segLen < 2 || nextPos > bytes.length) {
      chunks.push(bytes.subarray(pos));
      break;
    }

    // Drop APP1 (0xE1) EXIF/XMP segments containing GPS/device metadata
    if (marker !== 0xe1) {
      chunks.push(bytes.subarray(pos, nextPos));
    }
    pos = nextPos;
  }

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
