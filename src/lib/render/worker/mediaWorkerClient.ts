import type { MediaAsset } from "@/types/editor";
import { markContentStage } from "@/lib/perf/contentMarks";
import { getMediaBlob } from "@/lib/storage/mediaStore";

export const MAX_INTERACTIVE_TEXTURE_DIM = 2560;
export const MAX_CONTENT_TEXTURE_DIM = 4096;

export function computeContentTargetDim(wallNativeW?: number, wallNativeH?: number): number {
  const maxNative = Math.max(wallNativeW ?? 0, wallNativeH ?? 0);
  if (maxNative <= 0) return MAX_INTERACTIVE_TEXTURE_DIM;
  return Math.min(MAX_CONTENT_TEXTURE_DIM, Math.max(512, Math.round(maxNative * 1.25)));
}

export interface DecodedBitmapResult {
  width: number;
  height: number;
  previewWidth: number;
  previewHeight: number;
  bitmap: ImageBitmap;
}

interface PendingJob {
  resolve: (res: DecodedBitmapResult) => void;
  reject: (err: Error) => void;
}

let workerInstance: Worker | null = null;
let jobCounter = 1;
const pendingJobs = new Map<number, PendingJob>();

function getDecodeWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined") {
    return null;
  }
  if (!workerInstance) {
    try {
      workerInstance = new Worker(
        new URL("./mediaDecodeWorker.ts", import.meta.url),
        { type: "module" }
      );
      workerInstance.onmessage = (
        ev: MessageEvent<{
          id: number;
          ok: boolean;
          width?: number;
          height?: number;
          previewWidth?: number;
          previewHeight?: number;
          bitmap?: ImageBitmap;
          error?: string;
        }>
      ) => {
        const msg = ev.data;
        const job = pendingJobs.get(msg.id);
        if (!job) {
          if (msg.bitmap) msg.bitmap.close();
          return;
        }
        pendingJobs.delete(msg.id);
        if (msg.ok && msg.bitmap && msg.width && msg.height) {
          markContentStage("decode", `${msg.width}x${msg.height}`);
          markContentStage("resize", `${msg.previewWidth ?? msg.bitmap.width}x${msg.previewHeight ?? msg.bitmap.height}`);
          job.resolve({
            width: msg.width,
            height: msg.height,
            previewWidth: msg.previewWidth ?? msg.bitmap.width,
            previewHeight: msg.previewHeight ?? msg.bitmap.height,
            bitmap: msg.bitmap,
          });
        } else {
          job.reject(new Error(msg.error || "Worker decode failed"));
        }
      };
      workerInstance.onerror = () => {
        for (const job of pendingJobs.values()) {
          job.reject(new Error("Media decode worker terminated."));
        }
        pendingJobs.clear();
        workerInstance = null;
      };
    } catch {
      workerInstance = null;
    }
  }
  return workerInstance;
}

/**
 * Decodes and optionally downscales an image Blob/File off the main thread
 * using `createImageBitmap` inside a dedicated Web Worker.
 */
export async function decodeImageBitmapInWorker(
  blob: Blob,
  maxInteractiveDim: number = MAX_INTERACTIVE_TEXTURE_DIM
): Promise<DecodedBitmapResult | null> {
  if (typeof createImageBitmap === "undefined") return null;

  const worker = getDecodeWorker();
  if (worker) {
    try {
      return await new Promise<DecodedBitmapResult>((resolve, reject) => {
        const id = jobCounter++;
        pendingJobs.set(id, { resolve, reject });
        worker.postMessage({ id, blob, maxInteractiveDim });
      });
    } catch {
      // Fall through cleanly to main-thread createImageBitmap
    }
  }

  try {
    const full = await createImageBitmap(blob);
    const width = full.width;
    const height = full.height;
    const longSide = Math.max(width, height);
    if (maxInteractiveDim > 0 && longSide > maxInteractiveDim) {
      const scale = maxInteractiveDim / longSide;
      const previewWidth = Math.max(1, Math.round(width * scale));
      const previewHeight = Math.max(1, Math.round(height * scale));
      const preview = await createImageBitmap(full, {
        resizeWidth: previewWidth,
        resizeHeight: previewHeight,
        resizeQuality: longSide > 3000 ? "low" : "medium",
      });
      full.close();
      return {
        width,
        height,
        previewWidth,
        previewHeight,
        bitmap: preview,
      };
    }
    return {
      width,
      height,
      previewWidth: width,
      previewHeight: height,
      bitmap: full,
    };
  } catch {
    return null;
  }
}

/**
 * Decodes a full-resolution temporary ImageBitmap for native-resolution export
 * when the interactive texture was downscaled to `<= 2560px`.
 * Caller MUST call `.close()` on the returned bitmap when finished if newly created.
 */
export async function acquireFullResolutionImageSource(
  asset: MediaAsset
): Promise<{ source: CanvasImageSource; width: number; height: number; disposableBitmap?: ImageBitmap }> {
  if (asset.type === "video") {
    return { source: asset.element, width: asset.width, height: asset.height };
  }

  const interactiveLong = asset.previewBitmap
    ? Math.max(asset.previewBitmap.width, asset.previewBitmap.height)
    : Math.max(asset.width, asset.height);
  const nativeLong = Math.max(asset.width, asset.height);

  // If element is already native HTMLImageElement (or interactive was not downscaled), reuse it
  if (
    typeof Image !== "undefined" &&
    asset.element instanceof HTMLImageElement &&
    asset.element.naturalWidth === asset.width &&
    asset.element.naturalHeight === asset.height
  ) {
    return { source: asset.element, width: asset.width, height: asset.height };
  }

  if (interactiveLong >= nativeLong && asset.previewBitmap) {
    return { source: asset.previewBitmap, width: asset.width, height: asset.height };
  }

  if (typeof createImageBitmap !== "undefined") {
    let blob: Blob | null = asset.file && asset.file.size > 0 ? asset.file : null;
    if (!blob && asset.id) {
      blob = await getMediaBlob(asset.id);
    }
    if (!blob && asset.url) {
      try {
        const res = await fetch(asset.url);
        if (res.ok) blob = await res.blob();
      } catch {
        blob = null;
      }
    }
    if (blob) {
      const fullRes = await decodeImageBitmapInWorker(blob, 0);
      if (fullRes) {
        return {
          source: fullRes.bitmap,
          width: fullRes.width,
          height: fullRes.height,
          disposableBitmap: fullRes.bitmap,
        };
      }
    }
  }

  return { source: asset.element, width: asset.width, height: asset.height };
}
