import type { MediaAsset, LedScreenConfig } from "@/types/editor";
import { renderDeformableMesh } from "@/lib/geometry/mesh";
import {
  generateMeshForGeometry,
  getGeometryBounds,
  getGeometryGridLines,
} from "@/lib/geometry/meshEngine";
import { loadCatalog, getProductById } from "@/lib/hardware/catalog";
import { computeLightingSimulation } from "@/lib/hardware/lighting";
import { applyOcclusionMasks } from "@/lib/geometry/occlusion";
import { computeReliabilitySummary } from "@/lib/geometry/guards";
import { isWebGL2Supported, shouldForceCanvas2D } from "@/lib/render/webgl/detect";
import { WebGL2SceneRenderer } from "@/lib/render/webgl/renderer";
import { acquireFullResolutionImageSource } from "@/lib/render/worker/mediaWorkerClient";
import { muxH264ToMp4, type Mp4EncodedSample } from "./mp4Muxer";

export type ExportVideoResolution = "1080p" | "4k";
export type ExportVideoFps = 30 | 60;

export interface ExportFrameResult {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  width: number;
  height: number;
  rendererUsed: "webgl2" | "canvas2d";
  cleanup: () => void;
}

/**
 * Checks if the scene contains any animated video media
 * (either the backdrop is a video, or any visible LED screen has a video source).
 */
export function isSceneAnimated(
  background: MediaAsset | null,
  screens: LedScreenConfig[]
): boolean {
  if (!background) return false;
  if (background.type === "video") return true;
  return screens.some((s) => s.visible && s.content?.type === "video");
}

/**
 * Generates the standardized production filename:
 * LedView-Export-YYYYMMDD-HHMM.{png|jpg|mp4|webm}
 */
export function generateExportFileName(
  extension: "png" | "jpg" | "mp4" | "webm" | "pdf" = "png",
  date: Date = new Date()
): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `LedView-Export-${yyyy}${mm}${dd}-${hh}${min}.${extension}`;
}

/**
 * Detects the best available high-quality video MIME type and file extension supported by MediaRecorder.
 */
export function getBestVideoMimeType(): { mimeType: string; extension: "mp4" | "webm" } {
  const candidates: { mime: string; ext: "mp4" | "webm" }[] = [
    { mime: "video/webm;codecs=vp9", ext: "webm" },
    { mime: "video/webm;codecs=vp8", ext: "webm" },
    { mime: "video/webm", ext: "webm" },
    { mime: "video/mp4;codecs=avc1.4d002a", ext: "mp4" },
    { mime: "video/mp4", ext: "mp4" },
  ];

  if (typeof MediaRecorder !== "undefined") {
    for (const c of candidates) {
      if (MediaRecorder.isTypeSupported(c.mime)) {
        return { mimeType: c.mime, extension: c.ext };
      }
    }
  }

  return { mimeType: "video/webm", extension: "webm" };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export function drawIndicativeBanner(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number
): void {
  const label = "Indicative: size not verified";
  const fontSize = Math.max(12, Math.round(canvasWidth * 0.011));
  ctx.save();
  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const metrics = ctx.measureText(label);
  const padX = Math.round(fontSize * 0.8);
  const padY = Math.round(fontSize * 0.5);
  const boxW = Math.ceil(metrics.width + padX * 2);
  const boxH = Math.ceil(fontSize + padY * 2);
  const bx = Math.round(canvasWidth * 0.015);
  const by = Math.round(canvasHeight - boxH - canvasHeight * 0.015);
  ctx.fillStyle = "rgba(18, 16, 19, 0.82)";
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeStyle = "rgba(255, 171, 61, 0.85)";
  ctx.lineWidth = Math.max(1, Math.round(fontSize / 10));
  ctx.strokeRect(bx, by, boxW, boxH);
  ctx.fillStyle = "#ffab3d";
  ctx.textBaseline = "middle";
  ctx.fillText(label, bx + padX, by + boxH / 2);
  ctx.restore();
}

/**
 * Canvas 2D scene renderer (serves as fallback when WebGL2 is unavailable or ?renderer=2d is active).
 */
export function renderSceneFrame(
  ctx: CanvasRenderingContext2D,
  background: MediaAsset,
  screens: LedScreenConfig[],
  targetWidth: number,
  targetHeight: number
): void {
  ctx.save();

  if (targetWidth !== background.width || targetHeight !== background.height) {
    const scaleX = targetWidth / Math.max(1, background.width);
    const scaleY = targetHeight / Math.max(1, background.height);
    ctx.scale(scaleX, scaleY);
  }

  ctx.drawImage(background.element, 0, 0, background.width, background.height);

  const visibleScreens = screens.filter((s) => s.visible);
  const catalog = loadCatalog();

  for (const screen of visibleScreens) {
    const activeProduct = getProductById(catalog, screen.productId);
    const cols = Math.max(
      1,
      Math.round((screen.physicalSpec?.widthMm ?? 4000) / activeProduct.cabinetMm.w)
    );
    const rows = Math.max(
      1,
      Math.round((screen.physicalSpec?.heightMm ?? 2250) / activeProduct.cabinetMm.h)
    );
    const camCtx = {
      imageWidthPx: background.width,
      imageHeightPx: background.height,
      focal35mm: screen.focal35mm,
      lensSource: screen.lensSource,
      cabW: activeProduct.cabinetMm.w,
      cabH: activeProduct.cabinetMm.h,
    };
    const mesh = generateMeshForGeometry(
      screen.geometry,
      cols,
      rows,
      activeProduct.cabinetMm.w,
      activeProduct.cabinetMm.h,
      camCtx
    );
    const curBounds = getGeometryBounds(screen.geometry);
    const lightingSim = computeLightingSimulation(
      activeProduct.nits,
      screen.lightingEnv ?? "indoor_windows",
      screen.brightness ?? 100,
      screen.blackLevel
    );

    applyOcclusionMasks(ctx, screen.occlusionMasks, curBounds, (targetCtx) => {
      if (screen.content && screen.content.element) {
        targetCtx.save();
        targetCtx.globalAlpha = screen.opacity ?? 1.0;
        if (lightingSim.cssFilter) {
          targetCtx.filter = lightingSim.cssFilter;
        }

        const srcW = screen.content.previewBitmap
          ? screen.content.previewBitmap.width
          : screen.content.width;
        const srcH = screen.content.previewBitmap
          ? screen.content.previewBitmap.height
          : screen.content.height;

        renderDeformableMesh(targetCtx, screen.content.element, srcW, srcH, mesh);
        targetCtx.restore();

        if (lightingSim.washoutAlpha > 0 && mesh.boundaryPath.length >= 3) {
          targetCtx.save();
          targetCtx.beginPath();
          targetCtx.moveTo(mesh.boundaryPath[0].x, mesh.boundaryPath[0].y);
          for (let i = 1; i < mesh.boundaryPath.length; i++) {
            targetCtx.lineTo(mesh.boundaryPath[i].x, mesh.boundaryPath[i].y);
          }
          targetCtx.closePath();
          targetCtx.clip();

          targetCtx.globalCompositeOperation = "screen";
          const daylightAlpha = lightingSim.washoutAlpha;
          const grad = targetCtx.createLinearGradient(
            curBounds.minX,
            curBounds.minY,
            curBounds.minX,
            curBounds.minY + curBounds.height
          );
          grad.addColorStop(0, `rgba(225, 236, 250, ${Math.min(0.85, daylightAlpha * 1.2)})`);
          grad.addColorStop(1, `rgba(195, 210, 230, ${Math.min(0.75, daylightAlpha * 0.8)})`);
          targetCtx.fillStyle = grad;
          targetCtx.fillRect(
            curBounds.minX - 5,
            curBounds.minY - 5,
            curBounds.width + 10,
            curBounds.height + 10
          );
          targetCtx.restore();
        }

        if (mesh.boundaryPath.length >= 3) {
          targetCtx.save();
          targetCtx.beginPath();
          targetCtx.moveTo(mesh.boundaryPath[0].x, mesh.boundaryPath[0].y);
          for (let i = 1; i < mesh.boundaryPath.length; i++) {
            targetCtx.lineTo(mesh.boundaryPath[i].x, mesh.boundaryPath[i].y);
          }
          targetCtx.closePath();
          targetCtx.strokeStyle = "rgba(0, 0, 0, 0.4)";
          targetCtx.lineWidth = 1;
          targetCtx.stroke();
          targetCtx.restore();
        }
      } else {
        if (mesh.boundaryPath.length >= 3) {
          targetCtx.save();
          targetCtx.beginPath();
          targetCtx.moveTo(mesh.boundaryPath[0].x, mesh.boundaryPath[0].y);
          for (let i = 1; i < mesh.boundaryPath.length; i++) {
            targetCtx.lineTo(mesh.boundaryPath[i].x, mesh.boundaryPath[i].y);
          }
          targetCtx.closePath();
          targetCtx.fillStyle = "rgba(15, 23, 42, 0.75)";
          targetCtx.fill();
          targetCtx.strokeStyle = "rgba(255, 255, 255, 0.25)";
          targetCtx.lineWidth = 1;
          targetCtx.stroke();
          targetCtx.restore();
        }
      }

      if (screen.showCabinetGrid) {
        const gridLines = getGeometryGridLines(screen.geometry, cols, rows, camCtx);
        targetCtx.save();
        targetCtx.strokeStyle = "rgba(56, 225, 255, 0.45)";
        targetCtx.lineWidth = 1;
        for (const pts of gridLines) {
          if (pts.length >= 4) {
            targetCtx.beginPath();
            targetCtx.moveTo(pts[0], pts[1]);
            for (let k = 2; k < pts.length; k += 2) {
              targetCtx.lineTo(pts[k], pts[k + 1]);
            }
            targetCtx.stroke();
          }
        }
        targetCtx.restore();
      }
    });
  }

  const needsIndicativeBanner = visibleScreens.some(
    (s) => computeReliabilitySummary(s, background.width, background.height).showIndicativeBanner
  );
  if (needsIndicativeBanner) {
    drawIndicativeBanner(ctx, background.width, background.height);
  }

  ctx.restore();
}

function createExportCanvas(width: number, height: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(width, height);
  }
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}

export async function canvasToBlob(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  mimeType: string,
  quality: number
): Promise<Blob> {
  if ("convertToBlob" in canvas && typeof canvas.convertToBlob === "function") {
    return canvas.convertToBlob({ type: mimeType, quality });
  }
  return new Promise<Blob>((resolve, reject) => {
    (canvas as HTMLCanvasElement).toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`Canvas toBlob failed for ${mimeType}`));
      },
      mimeType,
      quality
    );
  });
}

async function prepareNativeResolutionAssets(
  background: MediaAsset,
  screens: LedScreenConfig[]
): Promise<{
  nativeBg: MediaAsset;
  nativeScreens: LedScreenConfig[];
  releaseBitmaps: () => void;
}> {
  const disposable: ImageBitmap[] = [];
  const bgResolved = await acquireFullResolutionImageSource(background);
  if (bgResolved.disposableBitmap) disposable.push(bgResolved.disposableBitmap);

  const nativeBg: MediaAsset = {
    ...background,
    element: bgResolved.source as HTMLImageElement,
    previewBitmap: undefined,
  };

  const nativeScreens = await Promise.all(
    screens.map(async (s) => {
      if (!s.content) return s;
      const contentRes = await acquireFullResolutionImageSource(s.content);
      if (contentRes.disposableBitmap) disposable.push(contentRes.disposableBitmap);
      return {
        ...s,
        content: {
          ...s.content,
          element: contentRes.source as HTMLImageElement,
          previewBitmap: undefined,
        },
      };
    })
  );

  return {
    nativeBg,
    nativeScreens,
    releaseBitmaps: () => {
      for (const bmp of disposable) {
        try {
          bmp.close();
        } catch {
          // ignore
        }
      }
    },
  };
}

/**
 * Renders a deterministic single frame at target resolution using the WebGL2 shader
 * (with automatic OffscreenCanvas execution when available, or Canvas 2D fallback).
 */
export async function renderMockupFrameForExport(
  background: MediaAsset,
  screens: LedScreenConfig[],
  targetWidth: number,
  targetHeight: number,
  opts?: { forceCanvas2d?: boolean; drawBorders?: boolean; bloomEnabled?: boolean }
): Promise<ExportFrameResult> {
  const { nativeBg, nativeScreens, releaseBitmaps } = await prepareNativeResolutionAssets(
    background,
    screens
  );
  const useWebGL = !opts?.forceCanvas2d && !shouldForceCanvas2D() && isWebGL2Supported();
  const visibleScreens = nativeScreens.filter((s) => s.visible);
  const needsIndicativeBanner = visibleScreens.some(
    (s) => computeReliabilitySummary(s, background.width, background.height).showIndicativeBanner
  );

  if (useWebGL) {
    try {
      const glCanvas = createExportCanvas(targetWidth, targetHeight);
      const renderer = new WebGL2SceneRenderer(glCanvas);
      renderer.setState({
        background: nativeBg,
        screens: nativeScreens,
        viewScale: targetWidth / Math.max(1, background.width),
        panOffset: { x: 0, y: 0 },
        cssViewportWidth: targetWidth,
        cssViewportHeight: targetHeight,
        drawBorders: opts?.drawBorders ?? true,
        bloomEnabled: opts?.bloomEnabled ?? true,
        immediateRebuild: true,
      });
      renderer.renderNow();

      if (needsIndicativeBanner) {
        const outCanvas = createExportCanvas(targetWidth, targetHeight);
        const outCtx = outCanvas.getContext("2d") as
          | CanvasRenderingContext2D
          | OffscreenCanvasRenderingContext2D
          | null;
        if (outCtx) {
          outCtx.drawImage(glCanvas as CanvasImageSource, 0, 0);
          outCtx.save();
          const sx = targetWidth / Math.max(1, background.width);
          const sy = targetHeight / Math.max(1, background.height);
          outCtx.scale(sx, sy);
          drawIndicativeBanner(outCtx, background.width, background.height);
          outCtx.restore();
          renderer.dispose();
          return {
            canvas: outCanvas,
            width: targetWidth,
            height: targetHeight,
            rendererUsed: "webgl2",
            cleanup: releaseBitmaps,
          };
        }
      }

      return {
        canvas: glCanvas,
        width: targetWidth,
        height: targetHeight,
        rendererUsed: "webgl2",
        cleanup: () => {
          renderer.dispose();
          releaseBitmaps();
        },
      };
    } catch {
      // Fallback to Canvas 2D cleanly if offscreen WebGL2 fails
    }
  }

  const canvas2d = document.createElement("canvas");
  canvas2d.width = targetWidth;
  canvas2d.height = targetHeight;
  const ctx = canvas2d.getContext("2d", { willReadFrequently: false });
  if (!ctx) {
    releaseBitmaps();
    throw new Error("Unable to initialize 2D rendering context for export canvas.");
  }
  renderSceneFrame(ctx, nativeBg, nativeScreens, targetWidth, targetHeight);
  return {
    canvas: canvas2d,
    width: targetWidth,
    height: targetHeight,
    rendererUsed: "canvas2d",
    cleanup: releaseBitmaps,
  };
}

/**
 * Exports a native-resolution static snapshot as PNG or JPG Blob using the WebGL2 shader / OffscreenCanvas.
 */
export async function exportMockupToBlob(
  background: MediaAsset,
  screens: LedScreenConfig[],
  format: "png" | "jpg" = "png",
  forceCanvas2d?: boolean
): Promise<Blob> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const width = Math.max(1, background.width);
  const height = Math.max(1, background.height);
  const rendered = await renderMockupFrameForExport(background, screens, width, height, {
    forceCanvas2d,
  });

  try {
    const mimeType = format === "jpg" ? "image/jpeg" : "image/png";
    const quality = format === "jpg" ? 0.94 : 1.0;
    return await canvasToBlob(rendered.canvas, mimeType, quality);
  } finally {
    rendered.cleanup();
  }
}

export interface VideoExportOptions {
  durationSeconds?: number;
  fps?: ExportVideoFps;
  resolution?: ExportVideoResolution;
  videoBitsPerSecond?: number;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
  forceCanvas2d?: boolean;
}

async function seekVideoDeterministic(video: HTMLVideoElement, targetTimeSec: number): Promise<void> {
  if (!Number.isFinite(targetTimeSec) || targetTimeSec < 0) return;
  const dur = video.duration;
  const t = Number.isFinite(dur) && dur > 0 ? targetTimeSec % dur : targetTimeSec;
  if (Math.abs(video.currentTime - t) < 0.004 && video.readyState >= 2) {
    return;
  }
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener("seeked", done);
      resolve();
    };
    const timer = setTimeout(done, 350);
    video.addEventListener(
      "seeked",
      () => {
        clearTimeout(timer);
        done();
      },
      { once: true }
    );
    try {
      video.currentTime = t;
    } catch {
      clearTimeout(timer);
      done();
    }
  });
}

async function findSupportedH264Codec(
  width: number,
  height: number,
  bitrate: number,
  fps: number
): Promise<string | null> {
  if (typeof VideoEncoder === "undefined") return null;
  const candidates =
    width > 1920 || height > 1080
      ? ["avc1.4d0033", "avc1.640033", "avc1.42E033", "avc1.42E028"]
      : ["avc1.4d002a", "avc1.64002a", "avc1.4d0033", "avc1.42E028"];

  for (const codec of candidates) {
    try {
      const sup = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        latencyMode: "realtime",
      });
      if (sup.supported) return codec;
    } catch {
      // try next profile
    }
  }
  return null;
}

/**
 * Exports synchronized animated video:
 * - Primary path: WebCodecs `VideoEncoder` (H.264, 1080p or 4K, 30 or 60 FPS) muxed via `muxH264ToMp4`.
 * - Fallback path: `MediaRecorder` WebM when WebCodecs H.264 is unavailable.
 * Supports live progress reporting & clean abort cancellation.
 */
export async function exportMockupToVideoBlob(
  background: MediaAsset,
  screens: LedScreenConfig[],
  options: VideoExportOptions = {}
): Promise<{ blob: Blob; extension: "mp4" | "webm" }> {
  const resPreset: ExportVideoResolution = options.resolution ?? "1080p";
  const fps: ExportVideoFps = options.fps ?? 30;
  const maxW = resPreset === "4k" ? 3840 : 1920;
  const maxH = resPreset === "4k" ? 2160 : 1080;

  const fitScale = Math.min(maxW / Math.max(1, background.width), maxH / Math.max(1, background.height));
  let targetWidth = Math.max(2, Math.round(background.width * fitScale));
  let targetHeight = Math.max(2, Math.round(background.height * fitScale));
  targetWidth -= targetWidth % 2;
  targetHeight -= targetHeight % 2;

  const videoElements: HTMLVideoElement[] = [];
  if (background.type === "video" && background.element instanceof HTMLVideoElement) {
    videoElements.push(background.element);
  }
  for (const s of screens) {
    if (s.visible && s.content?.type === "video" && s.content.element instanceof HTMLVideoElement) {
      videoElements.push(s.content.element);
    }
  }

  let durationSec = options.durationSeconds;
  if (!durationSec) {
    const durations = videoElements
      .map((v) => v.duration)
      .filter((d) => Number.isFinite(d) && d > 0);
    const maxDuration = durations.length > 0 ? Math.max(...durations) : 5;
    durationSec = Math.min(10, Math.max(3, Math.round(maxDuration)));
  }

  const bitrate = options.videoBitsPerSecond ?? (resPreset === "4k" ? 24_000_000 : 12_000_000);
  const h264Codec = await findSupportedH264Codec(targetWidth, targetHeight, bitrate, fps);

  const { nativeBg, nativeScreens, releaseBitmaps } = await prepareNativeResolutionAssets(
    background,
    screens
  );
  const useWebGL = !options.forceCanvas2d && !shouldForceCanvas2D() && isWebGL2Supported();
  const visibleScreens = nativeScreens.filter((s) => s.visible);
  const needsIndicativeBanner = visibleScreens.some(
    (s) => computeReliabilitySummary(s, background.width, background.height).showIndicativeBanner
  );

  // 1. Primary path: WebCodecs H.264 -> MP4
  if (h264Codec && typeof VideoFrame !== "undefined") {
    const exportCanvas = createExportCanvas(targetWidth, targetHeight);
    let glRenderer: WebGL2SceneRenderer | null = null;
    let compositeCanvas: HTMLCanvasElement | OffscreenCanvas | null = null;
    let compositeCtx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null = null;
    let fallbackCtx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null = null;

    if (useWebGL) {
      try {
        glRenderer = new WebGL2SceneRenderer(exportCanvas);
        glRenderer.setState({
          background: nativeBg,
          screens: nativeScreens,
          viewScale: targetWidth / Math.max(1, background.width),
          panOffset: { x: 0, y: 0 },
          cssViewportWidth: targetWidth,
          cssViewportHeight: targetHeight,
          drawBorders: true,
          bloomEnabled: true,
          immediateRebuild: true,
        });
        if (needsIndicativeBanner) {
          compositeCanvas = createExportCanvas(targetWidth, targetHeight);
          compositeCtx = compositeCanvas.getContext("2d") as
            | CanvasRenderingContext2D
            | OffscreenCanvasRenderingContext2D
            | null;
        }
      } catch {
        glRenderer?.dispose();
        glRenderer = null;
      }
    }

    if (!glRenderer) {
      fallbackCtx = exportCanvas.getContext("2d") as
        | CanvasRenderingContext2D
        | OffscreenCanvasRenderingContext2D
        | null;
    }

    const totalFrames = Math.max(1, Math.round(durationSec * fps));
    const frameDurUs = Math.round(1_000_000 / fps);
    const samples: Mp4EncodedSample[] = [];
    let avcC: Uint8Array = new Uint8Array(0);
    let encoderErr: Error | null = null;

    const encoder = new VideoEncoder({
      output: (chunk, meta) => {
        if (meta?.decoderConfig?.description && avcC.byteLength === 0) {
          avcC = new Uint8Array(meta.decoderConfig.description as ArrayBuffer);
        }
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        samples.push({
          data,
          durationUs: chunk.duration ?? frameDurUs,
          isKey: chunk.type === "key",
        });
      },
      error: (err) => {
        encoderErr = err instanceof Error ? err : new Error("H.264 encoder error.");
      },
    });

    encoder.configure({
      codec: h264Codec,
      width: targetWidth,
      height: targetHeight,
      bitrate,
      framerate: fps,
      latencyMode: "realtime",
    });

    const wasPaused = videoElements.map((v) => v.paused);
    videoElements.forEach((v) => v.pause());

    try {
      for (let i = 0; i < totalFrames; i++) {
        if (options.signal?.aborted) {
          throw new DOMException("Video export cancelled by user.", "AbortError");
        }
        if (encoderErr) throw encoderErr;

        const tSec = i / fps;
        for (const v of videoElements) {
          await seekVideoDeterministic(v, tSec);
        }
        if (options.signal?.aborted) {
          throw new DOMException("Video export cancelled by user.", "AbortError");
        }

        let frameSource: HTMLCanvasElement | OffscreenCanvas = exportCanvas;
        if (glRenderer) {
          glRenderer.markAllVideosDirty();
          glRenderer.renderNow();
          if (needsIndicativeBanner && compositeCanvas && compositeCtx) {
            compositeCtx.drawImage(exportCanvas as CanvasImageSource, 0, 0);
            compositeCtx.save();
            compositeCtx.scale(
              targetWidth / Math.max(1, background.width),
              targetHeight / Math.max(1, background.height)
            );
            drawIndicativeBanner(compositeCtx, background.width, background.height);
            compositeCtx.restore();
            frameSource = compositeCanvas;
          }
        } else if (fallbackCtx && "font" in fallbackCtx) {
          renderSceneFrame(
            fallbackCtx as CanvasRenderingContext2D,
            nativeBg,
            nativeScreens,
            targetWidth,
            targetHeight
          );
        }

        while (encoder.encodeQueueSize > 6) {
          if (options.signal?.aborted) {
            throw new DOMException("Video export cancelled by user.", "AbortError");
          }
          await new Promise((r) => setTimeout(r, 4));
        }

        const vf = new VideoFrame(frameSource, {
          timestamp: i * frameDurUs,
          duration: frameDurUs,
        });
        encoder.encode(vf, { keyFrame: i % fps === 0 });
        vf.close();

        options.onProgress?.(Math.min(96, Math.round(((i + 1) / totalFrames) * 95)));
        if (i % 4 === 0) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      if (options.signal?.aborted) {
        throw new DOMException("Video export cancelled by user.", "AbortError");
      }

      await encoder.flush();
      if (encoderErr) throw encoderErr;

      const mp4Bytes = muxH264ToMp4({
        width: targetWidth,
        height: targetHeight,
        fps,
        avcC,
        samples,
      });
      options.onProgress?.(100);
      return {
        blob: new Blob([mp4Bytes.buffer as ArrayBuffer], { type: "video/mp4" }),
        extension: "mp4",
      };
    } finally {
      try {
        if (encoder.state !== "closed") encoder.close();
      } catch {
        // ignore
      }
      glRenderer?.dispose();
      releaseBitmaps();
      videoElements.forEach((v, idx) => {
        if (!wasPaused[idx]) v.play().catch(() => {});
      });
    }
  }

  // 2. Fallback path: MediaRecorder WebM
  const recCanvas = document.createElement("canvas");
  recCanvas.width = targetWidth;
  recCanvas.height = targetHeight;

  let glRec: WebGL2SceneRenderer | null = null;
  const ctx2d = !useWebGL ? recCanvas.getContext("2d", { willReadFrequently: false }) : null;
  if (useWebGL) {
    try {
      glRec = new WebGL2SceneRenderer(recCanvas);
      glRec.setState({
        background: nativeBg,
        screens: nativeScreens,
        viewScale: targetWidth / Math.max(1, background.width),
        panOffset: { x: 0, y: 0 },
        cssViewportWidth: targetWidth,
        cssViewportHeight: targetHeight,
        drawBorders: true,
        bloomEnabled: true,
        immediateRebuild: true,
      });
    } catch {
      glRec = null;
    }
  }

  videoElements.forEach((v) => {
    try {
      v.currentTime = 0;
      v.play().catch(() => {});
    } catch {
      // ignore
    }
  });

  const stream = recCanvas.captureStream(fps);
  const { mimeType, extension } = getBestVideoMimeType();
  const mediaRecorder = new MediaRecorder(stream, {
    mimeType: mimeType || undefined,
    videoBitsPerSecond: bitrate,
  });

  const chunks: Blob[] = [];
  mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  return new Promise<{ blob: Blob; extension: "mp4" | "webm" }>((resolve, reject) => {
    let animId = 0;
    let isFinished = false;
    const startTime = performance.now();

    const cleanupAll = () => {
      isFinished = true;
      cancelAnimationFrame(animId);
      glRec?.dispose();
      releaseBitmaps();
    };

    const onAbort = () => {
      cleanupAll();
      if (mediaRecorder.state !== "inactive") {
        try {
          mediaRecorder.stop();
        } catch {
          // ignore
        }
      }
      reject(new DOMException("Video export cancelled by user.", "AbortError"));
    };

    options.signal?.addEventListener("abort", onAbort, { once: true });

    mediaRecorder.onerror = () => {
      options.signal?.removeEventListener("abort", onAbort);
      cleanupAll();
      reject(new Error("Video recording failed during capture."));
    };

    mediaRecorder.onstop = () => {
      options.signal?.removeEventListener("abort", onAbort);
      if (options.signal?.aborted) return;
      cleanupAll();
      resolve({ blob: new Blob(chunks, { type: mimeType }), extension });
    };

    const renderLoop = () => {
      if (isFinished) return;
      const elapsedSec = (performance.now() - startTime) / 1000;
      options.onProgress?.(Math.min(100, Math.round((elapsedSec / durationSec!) * 100)));

      if (glRec) {
        glRec.markAllVideosDirty();
        glRec.renderNow();
      } else if (ctx2d) {
        renderSceneFrame(ctx2d, nativeBg, nativeScreens, targetWidth, targetHeight);
      }

      if (elapsedSec >= durationSec!) {
        isFinished = true;
        cancelAnimationFrame(animId);
        if (mediaRecorder.state !== "inactive") {
          mediaRecorder.stop();
        }
        return;
      }
      animId = requestAnimationFrame(renderLoop);
    };

    mediaRecorder.start(200);
    animId = requestAnimationFrame(renderLoop);
  });
}

export interface SmartExportOptions extends VideoExportOptions {
  mode?: "auto" | "video" | "image" | "jpg";
}

export async function smartExportMockup(
  background: MediaAsset,
  screens: LedScreenConfig[],
  options: SmartExportOptions = {}
): Promise<{ fileName: string; format: "video" | "image" }> {
  const animated = isSceneAnimated(background, screens);
  const shouldExportVideo =
    options.mode === "video" ||
    (options.mode !== "image" && options.mode !== "jpg" && animated);

  if (shouldExportVideo) {
    const { blob, extension } = await exportMockupToVideoBlob(background, screens, options);
    const fileName = generateExportFileName(extension);
    downloadBlob(blob, fileName);
    return { fileName, format: "video" };
  }

  const imgFormat = options.mode === "jpg" ? "jpg" : "png";
  const blob = await exportMockupToBlob(background, screens, imgFormat, options.forceCanvas2d);
  const fileName = generateExportFileName(imgFormat);
  downloadBlob(blob, fileName);
  return { fileName, format: "image" };
}
