import type {
  MediaAsset,
  LedScreenConfig,
  SerializedMediaAsset,
  SerializedLedScreenConfig,
  LedViewProject,
} from "@/types/editor";
import { getMediaBlob } from "@/lib/storage/mediaStore";

const AUTOSAVE_KEY = "ledview_autosave_project";
export const CURRENT_PROJECT_SCHEMA_VERSION = 2;

/**
 * Migrates v0 (unversioned) or v1 .ledview project documents forward to schemaVersion 2.
 */
export function migrateProjectDocument(raw: unknown): LedViewProject {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid LedView project file format: expected object.");
  }
  const doc = raw as Partial<LedViewProject> & Record<string, unknown>;
  if (!Array.isArray(doc.screens)) {
    throw new Error("Invalid LedView project file format: missing screens list.");
  }

  const rawVersion =
    typeof doc.schemaVersion === "number"
      ? doc.schemaVersion
      : typeof doc.ledviewVersion === "string" && doc.ledviewVersion.startsWith("2.")
      ? 2
      : 0;

  if (rawVersion > CURRENT_PROJECT_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported .ledview schemaVersion ${rawVersion}. Update LedView to open this file.`
    );
  }

  const migratedScreens: SerializedLedScreenConfig[] = doc.screens.map((rawScreen, idx) => {
    const s = rawScreen as Partial<SerializedLedScreenConfig>;
    return {
      id: typeof s.id === "string" && s.id.trim() ? s.id : `screen-${idx + 1}`,
      name: typeof s.name === "string" && s.name.trim() ? s.name : `Screen ${idx + 1}`,
      geometry: s.geometry as SerializedLedScreenConfig["geometry"],
      brightness: typeof s.brightness === "number" ? s.brightness : 100,
      blackLevel: typeof s.blackLevel === "number" ? s.blackLevel : 20,
      rotation: typeof s.rotation === "number" ? s.rotation : 0,
      tilt: typeof s.tilt === "number" ? s.tilt : 0,
      glow: typeof s.glow === "number" ? s.glow : 15,
      pitchMm: typeof s.pitchMm === "number" ? s.pitchMm : 1.9531,
      physicalSpec: s.physicalSpec,
      productId: typeof s.productId === "string" && s.productId ? s.productId : "typical-indoor-p195",
      showCabinetGrid: s.showCabinetGrid ?? true,
      lightingEnv: s.lightingEnv ?? "indoor_windows",
      scaleBadge: s.scaleBadge ?? "Scale: not set",
      scaleSource: s.scaleSource ?? "none",
      statedViewingDistanceM: s.statedViewingDistanceM,
      occlusionMasks: Array.isArray(s.occlusionMasks) ? s.occlusionMasks : [],
      focal35mm: s.focal35mm,
      lensSource: s.lensSource,
      vanishingLines: s.vanishingLines,
      referencePoints: s.referencePoints,
      cameraConfidence: s.cameraConfidence ?? (rawVersion < 2 ? "medium" : undefined),
      reprojectionRmsPx: s.reprojectionRmsPx,
      visible: s.visible !== false,
      opacity: typeof s.opacity === "number" ? s.opacity : 1.0,
      content: s.content ?? null,
    };
  });

  return {
    schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION,
    ledviewVersion: "2.0.0",
    name: typeof doc.name === "string" && doc.name.trim() ? doc.name : "LedView-Project",
    savedAt: typeof doc.savedAt === "string" ? doc.savedAt : new Date().toISOString(),
    background: (doc.background as SerializedMediaAsset | null) ?? null,
    screens: migratedScreens,
  };
}

/**
 * Converts a MediaAsset into a lightweight serialized object with base64 dataUrl.
 */
export async function serializeMediaAsset(
  asset: MediaAsset | null,
  options?: { compactForStorage?: boolean; metadataOnly?: boolean }
): Promise<SerializedMediaAsset | null> {
  if (!asset) return null;

  if (options?.metadataOnly) {
    return {
      id: asset.id,
      type: asset.type,
      name: asset.name,
      width: asset.width,
      height: asset.height,
      aspectRatio: asset.aspectRatio,
    };
  }

  let dataUrl: string | undefined = undefined;
  const compact = options?.compactForStorage ?? false;

  try {
    const rawBlob =
      asset.file && asset.file.size > 0
        ? asset.file
        : asset.id
        ? await getMediaBlob(asset.id)
        : null;
    if (!compact && rawBlob && rawBlob.size > 0) {
      dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(rawBlob);
      });
    } else if (
      typeof document !== "undefined" &&
      asset.element &&
      ((typeof HTMLImageElement !== "undefined" &&
        asset.element instanceof HTMLImageElement &&
        asset.element.complete) ||
        (typeof ImageBitmap !== "undefined" && asset.element instanceof ImageBitmap) ||
        (typeof HTMLCanvasElement !== "undefined" && asset.element instanceof HTMLCanvasElement))
    ) {
      const maxDim = compact ? 1600 : Math.max(asset.width, asset.height);
      const scale = Math.min(1, maxDim / Math.max(1, asset.width, asset.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(asset.width * scale));
      canvas.height = Math.max(1, Math.round(asset.height * scale));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(asset.element, 0, 0, canvas.width, canvas.height);
        dataUrl = compact
          ? canvas.toDataURL("image/jpeg", 0.82)
          : canvas.toDataURL("image/png");
      }
    } else if (asset.file) {
      dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(asset.file);
      });
    }
  } catch (err) {
    console.warn("Failed to encode media asset to dataUrl:", err);
  }

  return {
    id: asset.id,
    type: asset.type,
    name: asset.name,
    width: asset.width,
    height: asset.height,
    aspectRatio: asset.aspectRatio,
    dataUrl,
  };
}

/**
 * Reconstructs a full MediaAsset (including live HTMLImageElement or HTMLVideoElement)
 * from a SerializedMediaAsset.
 */
export async function deserializeMediaAsset(
  serialized: SerializedMediaAsset | null
): Promise<MediaAsset | null> {
  if (!serialized) return null;

  let srcUrl = serialized.dataUrl || "";
  if (!srcUrl && serialized.id) {
    const idbBlob = await getMediaBlob(serialized.id);
    if (idbBlob && typeof URL !== "undefined") {
      srcUrl = URL.createObjectURL(idbBlob);
    }
  }
  if (!srcUrl) return null;

  if (serialized.type === "video") {
    return new Promise<MediaAsset>((resolve, reject) => {
      const video = document.createElement("video");
      video.crossOrigin = "anonymous";
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;

      video.onloadeddata = () => {
        const width = video.videoWidth || serialized.width || 1280;
        const height = video.videoHeight || serialized.height || 720;
        const mediaAsset: MediaAsset = {
          id: serialized.id || `video-${Date.now()}`,
          type: "video",
          file: new File([], serialized.name || "video.mp4", { type: "video/mp4" }),
          url: srcUrl,
          name: serialized.name,
          width,
          height,
          aspectRatio: width / height,
          element: video,
          isPlaying: true,
        };
        video.play().catch(() => {});
        resolve(mediaAsset);
      };

      video.onerror = () => {
        reject(new Error(`Failed to load serialized video: ${serialized.name}`));
      };

      video.src = srcUrl;
    });
  }

  // Image restoration
  return new Promise<MediaAsset>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      const width = img.naturalWidth || serialized.width || 800;
      const height = img.naturalHeight || serialized.height || 600;
      const mediaAsset: MediaAsset = {
        id: serialized.id || `img-${Date.now()}`,
        type: "image",
        file: new File([], serialized.name || "image.png", { type: "image/png" }),
        url: srcUrl,
        name: serialized.name,
        width,
        height,
        aspectRatio: width / height,
        element: img,
      };
      resolve(mediaAsset);
    };

    img.onerror = () => {
      reject(new Error(`Failed to load serialized image: ${serialized.name}`));
    };

    img.src = srcUrl;
  });
}

/**
 * Serializes the complete active scene state into a LedViewProject document.
 */
export function serializeScreenConfig(
  s: LedScreenConfig,
  content: SerializedMediaAsset | null = null
): SerializedLedScreenConfig {
  return {
    id: s.id,
    name: s.name,
    geometry: s.geometry,
    brightness: s.brightness,
    blackLevel: s.blackLevel,
    rotation: s.rotation,
    tilt: s.tilt,
    glow: s.glow,
    pitchMm: s.pitchMm,
    physicalSpec: s.physicalSpec,
    productId: s.productId,
    showCabinetGrid: s.showCabinetGrid,
    lightingEnv: s.lightingEnv,
    scaleBadge: s.scaleBadge,
    scaleSource: s.scaleSource,
    statedViewingDistanceM: s.statedViewingDistanceM,
    occlusionMasks: s.occlusionMasks,
    focal35mm: s.focal35mm,
    lensSource: s.lensSource,
    vanishingLines: s.vanishingLines,
    referencePoints: s.referencePoints,
    cameraConfidence: s.cameraConfidence,
    reprojectionRmsPx: s.reprojectionRmsPx,
    visible: s.visible,
    opacity: s.opacity,
    content,
  };
}

export function deserializeScreenConfig(
  s: SerializedLedScreenConfig,
  content: MediaAsset | null = null
): LedScreenConfig {
  return {
    id: s.id,
    name: s.name,
    geometry: s.geometry,
    brightness: s.brightness ?? 100,
    blackLevel: s.blackLevel ?? 20,
    rotation: s.rotation ?? 0,
    tilt: s.tilt ?? 0,
    glow: s.glow ?? 15,
    pitchMm: s.pitchMm ?? 1.9531,
    physicalSpec: s.physicalSpec,
    productId: s.productId ?? "typical-indoor-p195",
    showCabinetGrid: s.showCabinetGrid ?? true,
    lightingEnv: s.lightingEnv ?? "indoor_windows",
    scaleBadge: s.scaleBadge ?? "Scale: not set",
    scaleSource: s.scaleSource ?? "none",
    statedViewingDistanceM: s.statedViewingDistanceM,
    occlusionMasks: s.occlusionMasks ?? [],
    focal35mm: s.focal35mm,
    lensSource: s.lensSource,
    vanishingLines: s.vanishingLines,
    referencePoints: s.referencePoints,
    cameraConfidence: s.cameraConfidence,
    reprojectionRmsPx: s.reprojectionRmsPx,
    visible: s.visible !== false,
    opacity: s.opacity ?? 1.0,
    content,
  };
}

export async function buildProjectDocument(
  background: MediaAsset | null,
  screens: LedScreenConfig[],
  projectName: string = "LedView-Project",
  options?: { compactForStorage?: boolean; metadataOnly?: boolean }
): Promise<LedViewProject> {
  const serializedBg = await serializeMediaAsset(background, options);

  const serializedScreens: SerializedLedScreenConfig[] = await Promise.all(
    screens.map(async (s) =>
      serializeScreenConfig(s, await serializeMediaAsset(s.content, options))
    )
  );

  return {
    schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION,
    ledviewVersion: "2.0.0",
    name: projectName,
    savedAt: new Date().toISOString(),
    background: serializedBg,
    screens: serializedScreens,
  };
}

/**
 * Downloads the project as an offline .ledview (JSON) file.
 */
export function downloadProjectFile(project: LedViewProject): void {
  const jsonStr = JSON.stringify(project, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  const cleanName = project.name.replace(/[^a-zA-Z0-9_-]/g, "_");
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  anchor.download = `${cleanName}-${dateStr}.ledview`;
  anchor.href = url;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Parses and validates an uploaded .ledview or .json project file.
 */
export async function parseProjectFile(file: File): Promise<LedViewProject> {
  const text = await file.text();
  const parsed = JSON.parse(text) as unknown;
  return migrateProjectDocument(parsed);
}

/**
 * Saves project state to browser localStorage for automatic session recovery.
 */
export function saveProjectToLocalStorage(project: LedViewProject): boolean {
  try {
    const jsonStr = JSON.stringify(project);
    // Guard against localStorage quota limits (usually ~5MB)
    if (jsonStr.length > 4.5 * 1024 * 1024) {
      console.warn("Project data size exceeds safe localStorage quota; skipping autosave.");
      return false;
    }
    localStorage.setItem(AUTOSAVE_KEY, jsonStr);
    return true;
  } catch (err) {
    console.warn("Failed to write to localStorage:", err);
    return false;
  }
}

/**
 * Reads any autosaved project from browser localStorage.
 */
export function loadProjectFromLocalStorage(): LedViewProject | null {
  try {
    const data = localStorage.getItem(AUTOSAVE_KEY);
    if (!data) return null;
    const parsed = JSON.parse(data) as unknown;
    return migrateProjectDocument(parsed);
  } catch (err) {
    console.warn("Failed to load from localStorage:", err);
  }
  return null;
}

/**
 * Clears the localStorage autosave entry.
 */
export function clearProjectFromLocalStorage(): void {
  try {
    localStorage.removeItem(AUTOSAVE_KEY);
  } catch {
    // Ignore
  }
}
