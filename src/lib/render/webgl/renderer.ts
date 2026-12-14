import type { LedScreenConfig, MediaAsset, OcclusionMask, Point } from "../../../types/editor";
import type { ScreenGeometry } from "../../../types/geometry";
import { loadCatalog, getProductById, type Product } from "../../hardware/catalog";
import { markContentStage } from "../../perf/contentMarks";
import { computeLightingSimulation } from "../../hardware/lighting";
import { clampFeatherPx } from "../../geometry/occlusion";
import { buildWebGLScreenGeometry } from "./mesh3d";
import type { WebGLScreenGeometryData, WebGLWingMesh } from "./types";
import {
  PHOTO_VERTEX_SHADER,
  PHOTO_FRAGMENT_SHADER,
  SCREEN_VERTEX_SHADER,
  SCREEN_FRAGMENT_SHADER,
  FULLSCREEN_QUAD_VS,
  BLOOM_BLUR_FS,
  LINE_VERTEX_SHADER,
  LINE_FRAGMENT_SHADER,
} from "./shaders";

interface WingGpuBuffers {
  vao: WebGLVertexArrayObject;
  posBuf: WebGLBuffer;
  normBuf: WebGLBuffer;
  uvBuf: WebGLBuffer;
  pinBuf: WebGLBuffer;
  idxBuf: WebGLBuffer;
  indexCount: number;
  wing: WebGLWingMesh;
}

interface ScreenGpuRecord {
  geometryKey: string;
  structureKey: string;
  data: WebGLScreenGeometryData;
  wings: WingGpuBuffers[];
  contentTex: WebGLTexture | null;
  contentTexW: number;
  contentTexH: number;
  contentTexLevels: number;
  contentBytes: number;
  contentSource: TexImageSource | null;
  contentIsVideo: boolean;
  lastVideoUploadMs: number;
  lastVideoTime?: number;
  videoDownscaleCanvas?: OffscreenCanvas | HTMLCanvasElement;
  occTex: WebGLTexture | null;
  occSignature: string;
  borderBuf: WebGLBuffer | null;
  borderCount: number;
}

export interface WebGLRenderState {
  background: MediaAsset | null;
  screens: LedScreenConfig[];
  viewScale: number;
  panOffset: Point;
  cssViewportWidth: number;
  cssViewportHeight: number;
  drawBorders?: boolean;
  /** Optional explicit screen size ratio override for export canvas */
  bloomEnabled?: boolean;
  /** Disable debounced size/radius delay during offline exports */
  immediateRebuild?: boolean;
}

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Failed to allocate WebGL shader.");
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || "Unknown shader compile error";
    gl.deleteShader(shader);
    throw new Error(`WebGL shader compile failed: ${log}`);
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  if (!prog) throw new Error("Failed to create WebGL program.");
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || "Unknown program link error";
    gl.deleteProgram(prog);
    throw new Error(`WebGL program link failed: ${log}`);
  }
  return prog;
}

function serializeStructureKey(
  geom: ScreenGeometry,
  cols: number,
  rows: number,
  cabW: number,
  cabH: number
): string {
  const base = `${cols}x${rows}:${cabW}x${cabH}`;
  if (geom.type === "curved") {
    return `${base}:${geom.curveIntensity}:${geom.curveMode ?? ""}:${geom.radiusMm ?? ""}:${geom.arcDirection ?? ""}`;
  }
  if (geom.type === "cylindrical") {
    return `${base}:${geom.curveIntensity}:${geom.radiusMm ?? ""}:${geom.wrapAngleDeg ?? 0}:${geom.ellipseOpenness ?? ""}`;
  }
  if (geom.type === "l-shape") {
    return `${base}:${geom.splitRatio ?? 0.5}`;
  }
  return base;
}

function serializeGeometryKey(
  geom: ScreenGeometry,
  cols: number,
  rows: number,
  cabW: number,
  cabH: number,
  photoW: number,
  photoH: number,
  focal35mm?: number,
  lensSource?: string
): string {
  const base = `${cols}x${rows}:${cabW}x${cabH}:${photoW}x${photoH}:${focal35mm ?? 26}:${lensSource ?? "assumed"}`;
  if (geom.type === "l-shape") {
    const p = geom.points;
    return `l:${base}:${geom.splitRatio ?? 0.5}:${p.topLeft.x},${p.topLeft.y},${p.spineTop.x},${p.spineTop.y},${p.topRight.x},${p.topRight.y},${p.bottomRight.x},${p.bottomRight.y},${p.spineBottom.x},${p.spineBottom.y},${p.bottomLeft.x},${p.bottomLeft.y}`;
  }
  if (geom.type === "custom") {
    return `custom:${base}:${geom.points.map((pt) => `${pt.x},${pt.y}`).join(";")}`;
  }
  const c = geom.corners;
  const curvedExtra =
    geom.type === "curved"
      ? `:${geom.curveIntensity}:${geom.curveMode ?? ""}:${geom.radiusMm ?? ""}:${geom.arcDirection ?? ""}`
      : geom.type === "cylindrical"
      ? `:${geom.curveIntensity}:${geom.radiusMm ?? ""}:${geom.wrapAngleDeg ?? 0}:${geom.ellipseOpenness ?? ""}`
      : "";
  return `${geom.type}:${base}${curvedExtra}:${c.topLeft.x},${c.topLeft.y},${c.topRight.x},${c.topRight.y},${c.bottomRight.x},${c.bottomRight.y},${c.bottomLeft.x},${c.bottomLeft.y}`;
}

function serializeOcclusionSignature(masks: OcclusionMask[] | undefined, photoW: number, photoH: number): string {
  const valid = (masks ?? []).filter((m) => m.points && m.points.length >= 3);
  if (valid.length === 0) return "";
  return (
    `${photoW}x${photoH}|` +
    valid
      .map((m) => `${clampFeatherPx(m.featherPx ?? 0)}:${m.points.map((p) => `${p.x},${p.y}`).join(";")}`)
      .join("|")
  );
}

function parseCssLightingFilter(cssFilter: string): { brightness: number; contrast: number; saturate: number } {
  const bMatch = /brightness\(([\d.]+)%\)/.exec(cssFilter);
  const cMatch = /contrast\(([\d.]+)%\)/.exec(cssFilter);
  const sMatch = /saturate\(([\d.]+)%\)/.exec(cssFilter);
  return {
    brightness: bMatch ? Number(bMatch[1]) / 100 : 1,
    contrast: cMatch ? Number(cMatch[1]) / 100 : 1,
    saturate: sMatch ? Number(sMatch[1]) / 100 : 1,
  };
}

export class WebGL2SceneRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  private readonly anisoExt: EXT_texture_filter_anisotropic | null;
  private readonly maxAniso: number;

  private readonly photoProg: WebGLProgram;
  private readonly screenProg: WebGLProgram;
  private readonly bloomProg: WebGLProgram;
  private readonly lineProg: WebGLProgram;

  private readonly quadVao: WebGLVertexArrayObject;
  private readonly quadBuf: WebGLBuffer;

  private photoTex: WebGLTexture | null = null;
  private photoTexW = 0;
  private photoTexH = 0;
  private photoTexLevels = 0;
  private photoTexBytes = 0;
  private photoSource: TexImageSource | null = null;
  private photoIsVideo = false;
  private photoVideoDirty = true;
  private pendingFirstFrameMark = false;

  private readonly uniformCache = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private interactionActive = false;
  private qualityLevel: 0 | 1 | 2 | 3 | 4 = 0;
  private rollingFrameMs = 8;
  private headroomSinceMs = 0;
  private readonly drawTimestamps: number[] = [];
  private static readonly GPU_MEM_WARN_BYTES = 256 * 1024 * 1024;

  private readonly dummyBlackTex: WebGLTexture;
  private readonly dummyWhiteTex: WebGLTexture;

  private bloomFboA: WebGLFramebuffer | null = null;
  private bloomTexA: WebGLTexture | null = null;
  private bloomFboB: WebGLFramebuffer | null = null;
  private bloomTexB: WebGLTexture | null = null;
  private bloomW = 0;
  private bloomH = 0;

  private readonly screenRecords = new Map<string, ScreenGpuRecord>();
  private readonly liveGeometryOverrides = new Map<string, ScreenGeometry>();
  private readonly videoDirtyScreens = new Set<string>();
  private readonly trackedVideos = new Map<HTMLVideoElement, { cancel: () => void }>();

  private state: WebGLRenderState = {
    background: null,
    screens: [],
    viewScale: 1,
    panOffset: { x: 0, y: 0 },
    cssViewportWidth: 1,
    cssViewportHeight: 1,
    drawBorders: false,
    bloomEnabled: true,
  };

  private dirty = false;
  private rafId: number | null = null;
  private disposed = false;
  private catalogCache: Product[] | null = null;

  constructor(canvas: HTMLCanvasElement | OffscreenCanvas) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    }) as WebGL2RenderingContext | null;

    if (!gl) {
      throw new Error("WebGL2 context could not be created.");
    }
    this.canvas = canvas;
    this.gl = gl;

    this.anisoExt =
      gl.getExtension("EXT_texture_filter_anisotropic") ||
      gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
    this.maxAniso = this.anisoExt
      ? Math.min(8, gl.getParameter(this.anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1)
      : 1;

    this.photoProg = createProgram(gl, PHOTO_VERTEX_SHADER, PHOTO_FRAGMENT_SHADER);
    this.screenProg = createProgram(gl, SCREEN_VERTEX_SHADER, SCREEN_FRAGMENT_SHADER);
    this.bloomProg = createProgram(gl, FULLSCREEN_QUAD_VS, BLOOM_BLUR_FS);
    this.lineProg = createProgram(gl, LINE_VERTEX_SHADER, LINE_FRAGMENT_SHADER);

    const vao = gl.createVertexArray();
    const qbuf = gl.createBuffer();
    if (!vao || !qbuf) throw new Error("Failed to allocate WebGL quad buffer.");
    this.quadVao = vao;
    this.quadBuf = qbuf;

    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.dummyBlackTex = this.createSolidTexture(0, 0, 0, 0);
    this.dummyWhiteTex = this.createSolidTexture(255, 255, 255, 255);
  }

  private createSolidTexture(r: number, g: number, b: number, a: number): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error("Failed to create WebGL texture.");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([r, g, b, a])
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  private ensureBloomFbos(viewportW: number, viewportH: number): void {
    const gl = this.gl;
    const targetW = Math.max(64, Math.floor(viewportW / 4));
    const targetH = Math.max(64, Math.floor(viewportH / 4));
    if (this.bloomFboA && this.bloomW === targetW && this.bloomH === targetH) {
      return;
    }

    if (this.bloomFboA) gl.deleteFramebuffer(this.bloomFboA);
    if (this.bloomTexA) gl.deleteTexture(this.bloomTexA);
    if (this.bloomFboB) gl.deleteFramebuffer(this.bloomFboB);
    if (this.bloomTexB) gl.deleteTexture(this.bloomTexB);

    const makeTarget = (): { fbo: WebGLFramebuffer; tex: WebGLTexture } => {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, targetW, targetH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { fbo, tex };
    };

    const a = makeTarget();
    const b = makeTarget();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.bloomFboA = a.fbo;
    this.bloomTexA = a.tex;
    this.bloomFboB = b.fbo;
    this.bloomTexB = b.tex;
    this.bloomW = targetW;
    this.bloomH = targetH;
  }

  private getProducts(): Product[] {
    if (!this.catalogCache) {
      this.catalogCache = loadCatalog();
    }
    return this.catalogCache;
  }

  public refreshCatalogCache(): void {
    this.catalogCache = loadCatalog();
    this.markDirty();
  }

  public setState(nextState: WebGLRenderState): void {
    this.state = nextState;
    this.syncVideoCallbacks();
    this.markDirty();
  }

  public setViewportTransform(
    viewScale: number,
    panOffset: Point,
    cssViewportWidth: number,
    cssViewportHeight: number
  ): void {
    this.state.viewScale = viewScale;
    this.state.panOffset = panOffset;
    this.state.cssViewportWidth = cssViewportWidth;
    this.state.cssViewportHeight = cssViewportHeight;
    this.markDirty();
  }

  private uLoc(prog: WebGLProgram, name: string): WebGLUniformLocation | null {
    let map = this.uniformCache.get(prog);
    if (!map) {
      map = new Map();
      this.uniformCache.set(prog, map);
    }
    if (map.has(name)) return map.get(name) ?? null;
    const loc = this.gl.getUniformLocation(prog, name);
    map.set(name, loc);
    return loc;
  }

  private interactionTimer: ReturnType<typeof setTimeout> | null = null;

  public setInteractionActive(active: boolean): void {
    if (this.interactionTimer) {
      clearTimeout(this.interactionTimer);
      this.interactionTimer = null;
    }
    if (active) {
      this.interactionTimer = setTimeout(() => {
        this.interactionTimer = null;
        if (this.interactionActive && !this.disposed) {
          this.interactionActive = false;
          this.markAllVideosDirty();
          this.markDirty();
        }
      }, 400);
    }
    if (this.interactionActive === active) return;
    this.interactionActive = active;
    if (!active) {
      this.markAllVideosDirty();
      this.markDirty();
    }
  }

  public setLiveGeometry(screenId: string, geometry: ScreenGeometry): void {
    this.liveGeometryOverrides.set(screenId, geometry);
    this.markDirty();
  }

  public clearLiveGeometry(screenId?: string): void {
    if (screenId) {
      this.liveGeometryOverrides.delete(screenId);
    } else {
      this.liveGeometryOverrides.clear();
    }
    this.markDirty();
  }

  public markAllVideosDirty(): void {
    this.photoVideoDirty = true;
    for (const s of this.state.screens) {
      if (s.content?.type === "video") {
        this.videoDirtyScreens.add(s.id);
      }
    }
  }

  public markDirty(): void {
    if (this.disposed) return;
    this.dirty = true;
    if (typeof requestAnimationFrame !== "undefined" && this.rafId === null) {
      this.rafId = requestAnimationFrame(() => {
        this.rafId = null;
        if (this.dirty && !this.disposed) {
          this.dirty = false;
          this.renderNow();
        }
      });
    }
  }

  private syncVideoCallbacks(): void {
    const activeVideos = new Map<HTMLVideoElement, string>(); // video -> "bg" or screenId
    const bg = this.state.background;
    if (bg?.type === "video" && bg.element instanceof HTMLVideoElement) {
      activeVideos.set(bg.element, "__bg__");
    }
    for (const s of this.state.screens) {
      if (s.visible && s.content?.type === "video" && s.content.element instanceof HTMLVideoElement) {
        activeVideos.set(s.content.element, s.id);
      }
    }

    // Cancel stale video callbacks
    for (const [vid, handle] of this.trackedVideos.entries()) {
      if (!activeVideos.has(vid)) {
        handle.cancel();
        this.trackedVideos.delete(vid);
      }
    }

    // Register rAF frame-poller (checking currentTime) + play/canplay/seeked listeners for each video
    for (const [vid, tag] of activeVideos.entries()) {
      if (this.trackedVideos.has(vid)) continue;
      let cancelled = false;
      let rafId: number | null = null;
      let lastTime = -1;

      const pushFrame = () => {
        if (cancelled || this.disposed) return;
        if (tag === "__bg__") {
          this.photoVideoDirty = true;
        } else {
          this.videoDirtyScreens.add(tag);
        }
        this.markDirty();
      };

      const tick = () => {
        if (cancelled || this.disposed) return;
        if (vid.readyState >= 2 && vid.currentTime !== lastTime) {
          lastTime = vid.currentTime;
          pushFrame();
        }
        if (typeof requestAnimationFrame !== "undefined") {
          rafId = requestAnimationFrame(tick);
        }
      };

      const onEvent = () => {
        if (cancelled || this.disposed) return;
        lastTime = vid.currentTime;
        pushFrame();
      };

      vid.addEventListener("play", onEvent);
      vid.addEventListener("canplay", onEvent);
      vid.addEventListener("seeked", onEvent);
      if (vid.paused) {
        vid.muted = true;
        void vid.play().catch(() => {
          // Ignore autoplay restrictions
        });
      }

      if (typeof requestAnimationFrame !== "undefined") {
        rafId = requestAnimationFrame(tick);
      }
      this.trackedVideos.set(vid, {
        cancel: () => {
          cancelled = true;
          vid.removeEventListener("play", onEvent);
          vid.removeEventListener("canplay", onEvent);
          vid.removeEventListener("seeked", onEvent);
          if (rafId !== null && typeof cancelAnimationFrame !== "undefined") {
            cancelAnimationFrame(rafId);
          }
        },
      });
    }
  }

  private getSourceDims(src: TexImageSource): { w: number; h: number } {
    if (typeof HTMLVideoElement !== "undefined" && src instanceof HTMLVideoElement) {
      return { w: Math.max(1, src.videoWidth), h: Math.max(1, src.videoHeight) };
    }
    if (typeof HTMLImageElement !== "undefined" && src instanceof HTMLImageElement) {
      return { w: Math.max(1, src.naturalWidth || src.width), h: Math.max(1, src.naturalHeight || src.height) };
    }
    return {
      w: Math.max(1, (src as { width?: number }).width ?? 1),
      h: Math.max(1, (src as { height?: number }).height ?? 1),
    };
  }

  private getMediaTextureSource(asset: MediaAsset): TexImageSource | null {
    if (asset.previewBitmap) return asset.previewBitmap;
    return asset.element;
  }

  private syncPhotoTexture(bg: MediaAsset): WebGLTexture {
    const gl = this.gl;
    const src = this.getMediaTextureSource(bg);
    const isVideo = bg.type === "video";
    const needsUpload =
      src !== null &&
      !this.interactionActive &&
      (this.photoSource !== src || this.photoIsVideo !== isVideo || (isVideo && this.photoVideoDirty));

    if (needsUpload && src) {
      if (!isVideo || !(src instanceof HTMLVideoElement) || src.readyState >= 2) {
        const { w, h } = this.getSourceDims(src);
        const levels = isVideo ? 1 : Math.min(8, Math.floor(Math.log2(Math.max(w, h))) + 1);
        if (!this.photoTex || this.photoTexW !== w || this.photoTexH !== h || this.photoTexLevels !== levels) {
          if (this.photoTex) gl.deleteTexture(this.photoTex);
          this.photoTex = gl.createTexture()!;
          gl.bindTexture(gl.TEXTURE_2D, this.photoTex);
          gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, w, h);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, isVideo ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          if (this.anisoExt) {
            gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, this.maxAniso);
          }
          this.photoTexW = w;
          this.photoTexH = h;
          this.photoTexLevels = levels;
          this.photoTexBytes = Math.round(w * h * 4 * (levels > 1 ? 1.33 : 1));
        } else {
          gl.bindTexture(gl.TEXTURE_2D, this.photoTex);
        }
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, src);
        if (!isVideo) {
          gl.generateMipmap(gl.TEXTURE_2D);
        }
        this.photoSource = src;
        this.photoIsVideo = isVideo;
        this.photoVideoDirty = false;
      }
    }

    return this.photoTex ?? this.dummyBlackTex;
  }

  private downscaleVideoIfNeeded(
    rec: ScreenGpuRecord,
    video: HTMLVideoElement,
    srcW: number,
    srcH: number,
    maxWallDim: number
  ): { uploadSrc: TexImageSource; w: number; h: number } {
    const longSide = Math.max(srcW, srcH);
    const scale = longSide > maxWallDim ? maxWallDim / longSide : 1;
    const w = Math.max(2, Math.round(srcW * scale));
    const h = Math.max(2, Math.round(srcH * scale));
    if (!rec.videoDownscaleCanvas) {
      rec.videoDownscaleCanvas =
        typeof document !== "undefined"
          ? Object.assign(document.createElement("canvas"), { width: w, height: h })
          : new OffscreenCanvas(w, h);
    }
    if (rec.videoDownscaleCanvas.width !== w || rec.videoDownscaleCanvas.height !== h) {
      rec.videoDownscaleCanvas.width = w;
      rec.videoDownscaleCanvas.height = h;
    }
    const ctx = rec.videoDownscaleCanvas.getContext("2d") as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (ctx) {
      ctx.drawImage(video, 0, 0, w, h);
      return { uploadSrc: rec.videoDownscaleCanvas, w, h };
    }
    return { uploadSrc: video, w: srcW, h: srcH };
  }

  private syncScreenContentTexture(
    rec: ScreenGpuRecord,
    content: MediaAsset | null,
    screenId: string,
    wrapRepeat: boolean = false,
    wallNativeMaxDim: number = 2560
  ): WebGLTexture {
    const gl = this.gl;
    if (!content) {
      if (rec.contentTex) {
        gl.deleteTexture(rec.contentTex);
        rec.contentTex = null;
        rec.contentTexW = 0;
        rec.contentTexH = 0;
        rec.contentTexLevels = 0;
        rec.contentBytes = 0;
        rec.contentSource = null;
      }
      return this.dummyBlackTex;
    }
    const src = this.getMediaTextureSource(content);
    if (!src) return this.dummyBlackTex;

    const isVideo = content.type === "video";
    if (isVideo && this.interactionActive && rec.contentTex) {
      // Pause video texture uploads while user drags or pans; keep last frame on screen
      gl.bindTexture(gl.TEXTURE_2D, rec.contentTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapRepeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      return rec.contentTex;
    }

    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const videoFrameChanged =
      isVideo &&
      src instanceof HTMLVideoElement &&
      src.readyState >= 2 &&
      rec.lastVideoTime !== src.currentTime;
    const dirtyVideo =
      isVideo && (this.videoDirtyScreens.has(screenId) || rec.contentSource !== src || videoFrameChanged);
    const fpsThrottled = isVideo && this.qualityLevel >= 4 && now - rec.lastVideoUploadMs < 33 && rec.contentTex !== null;
    const needsUpload = (rec.contentSource !== src || rec.contentIsVideo !== isVideo || dirtyVideo) && !fpsThrottled;

    if (needsUpload) {
      if (!isVideo || !(src instanceof HTMLVideoElement) || src.readyState >= 2) {
        const dims = this.getSourceDims(src);
        let uploadSrc: TexImageSource = src;
        let w = dims.w;
        let h = dims.h;
        if (isVideo && src instanceof HTMLVideoElement) {
          const cap = Math.min(3840, Math.max(512, Math.round(wallNativeMaxDim * 1.25)));
          const scaled = this.downscaleVideoIfNeeded(rec, src, w, h, cap);
          uploadSrc = scaled.uploadSrc;
          w = scaled.w;
          h = scaled.h;
        }
        const levels = isVideo ? 1 : Math.min(8, Math.floor(Math.log2(Math.max(w, h))) + 1);
        const needAlloc =
          !rec.contentTex ||
          rec.contentTexW !== w ||
          rec.contentTexH !== h ||
          rec.contentTexLevels !== levels;

        if (isVideo) {
          if (!rec.contentTex) {
            rec.contentTex = gl.createTexture()!;
            gl.bindTexture(gl.TEXTURE_2D, rec.contentTex);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          } else {
            gl.bindTexture(gl.TEXTURE_2D, rec.contentTex);
          }
          rec.contentTexW = w;
          rec.contentTexH = h;
          rec.contentTexLevels = 1;
          rec.contentBytes = w * h * 4;
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapRepeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, uploadSrc);
          if (src instanceof HTMLVideoElement) {
            rec.lastVideoTime = src.currentTime;
          }
        } else {
          if (needAlloc) {
            if (rec.contentTex) gl.deleteTexture(rec.contentTex);
            rec.contentTex = gl.createTexture()!;
            gl.bindTexture(gl.TEXTURE_2D, rec.contentTex);
            gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, w, h);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            if (this.anisoExt) {
              gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, this.maxAniso);
            }
            rec.contentTexW = w;
            rec.contentTexH = h;
            rec.contentTexLevels = levels;
            rec.contentBytes = Math.round(w * h * 4 * (levels > 1 ? 1.33 : 1));
          } else {
            gl.bindTexture(gl.TEXTURE_2D, rec.contentTex);
          }

          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapRepeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, uploadSrc);
          if (needAlloc || rec.contentSource !== src) {
            gl.generateMipmap(gl.TEXTURE_2D);
          }
        }

        const isFirstForSrc = rec.contentSource !== src;
        rec.contentSource = src;
        rec.contentIsVideo = isVideo;
        rec.lastVideoUploadMs = now;
        this.videoDirtyScreens.delete(screenId);
        if (isFirstForSrc) {
          this.pendingFirstFrameMark = true;
          markContentStage("texture_upload", screenId);
        }
      }
    } else if (rec.contentTex) {
      gl.bindTexture(gl.TEXTURE_2D, rec.contentTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapRepeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    }

    return rec.contentTex ?? this.dummyBlackTex;
  }

  private syncOcclusionTexture(
    rec: ScreenGpuRecord,
    masks: OcclusionMask[] | undefined,
    photoW: number,
    photoH: number
  ): { tex: WebGLTexture; hasMask: boolean } {
    const sig = serializeOcclusionSignature(masks, photoW, photoH);
    if (!sig) {
      rec.occSignature = "";
      return { tex: this.dummyBlackTex, hasMask: false };
    }

    const gl = this.gl;
    if (rec.occSignature === sig && rec.occTex) {
      return { tex: rec.occTex, hasMask: true };
    }

    // Rasterize occlusion polygons into a compact mask texture once when masks edit/load
    const scale = Math.min(1, 2048 / Math.max(1, photoW, photoH));
    const mw = Math.max(2, Math.round(photoW * scale));
    const mh = Math.max(2, Math.round(photoH * scale));
    let maskCanvas: HTMLCanvasElement | OffscreenCanvas | null = null;
    if (typeof OffscreenCanvas !== "undefined") {
      maskCanvas = new OffscreenCanvas(mw, mh);
    } else if (typeof document !== "undefined") {
      const c = document.createElement("canvas");
      c.width = mw;
      c.height = mh;
      maskCanvas = c;
    }

    if (!maskCanvas) {
      return { tex: this.dummyBlackTex, hasMask: false };
    }

    const mctx = maskCanvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (!mctx) {
      return { tex: this.dummyBlackTex, hasMask: false };
    }

    mctx.clearRect(0, 0, mw, mh);
    mctx.save();
    mctx.scale(scale, scale);
    mctx.fillStyle = "#ff0000";
    for (const m of masks ?? []) {
      if (!m.points || m.points.length < 3) continue;
      const feather = clampFeatherPx(m.featherPx ?? 0);
      mctx.save();
      if (feather > 0) {
        mctx.filter = `blur(${(feather * scale).toFixed(2)}px)`;
      }
      mctx.beginPath();
      mctx.moveTo(m.points[0].x, m.points[0].y);
      for (let i = 1; i < m.points.length; i++) {
        mctx.lineTo(m.points[i].x, m.points[i].y);
      }
      mctx.closePath();
      mctx.fill();
      mctx.restore();
    }
    mctx.restore();

    if (!rec.occTex) {
      rec.occTex = gl.createTexture()!;
    }
    gl.bindTexture(gl.TEXTURE_2D, rec.occTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, maskCanvas as TexImageSource);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    rec.occSignature = sig;
    return { tex: rec.occTex, hasMask: true };
  }

  private uploadWingBuffers(wing: WebGLWingMesh): WingGpuBuffers {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    const posBuf = gl.createBuffer()!;
    const normBuf = gl.createBuffer()!;
    const uvBuf = gl.createBuffer()!;
    const pinBuf = gl.createBuffer()!;
    const idxBuf = gl.createBuffer()!;

    gl.bindVertexArray(vao);

    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, wing.positions3d, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
    gl.bufferData(gl.ARRAY_BUFFER, wing.normals3d, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, wing.uvs, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, pinBuf);
    gl.bufferData(gl.ARRAY_BUFFER, wing.pinOffsets, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, wing.indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);

    return {
      vao,
      posBuf,
      normBuf,
      uvBuf,
      pinBuf,
      idxBuf,
      indexCount: wing.indices.length,
      wing,
    };
  }

  private deleteWingBuffers(wings: WingGpuBuffers[]): void {
    const gl = this.gl;
    for (const w of wings) {
      gl.deleteVertexArray(w.vao);
      gl.deleteBuffer(w.posBuf);
      gl.deleteBuffer(w.normBuf);
      gl.deleteBuffer(w.uvBuf);
      gl.deleteBuffer(w.pinBuf);
      gl.deleteBuffer(w.idxBuf);
    }
  }

  private syncScreenRecord(
    screen: LedScreenConfig,
    cols: number,
    rows: number,
    cabW: number,
    cabH: number,
    photoW: number,
    photoH: number
  ): ScreenGpuRecord {
    const gl = this.gl;
    const activeGeom = this.liveGeometryOverrides.get(screen.id) ?? screen.geometry;
    const geomKey = serializeGeometryKey(
      activeGeom,
      cols,
      rows,
      cabW,
      cabH,
      photoW,
      photoH,
      screen.focal35mm,
      screen.lensSource
    );

    let rec = this.screenRecords.get(screen.id);
    if (!rec) {
      rec = {
        geometryKey: "",
        structureKey: "",
        data: {
          wings: [],
          bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 },
          borderPolygon: [],
        },
        wings: [],
        contentTex: null,
        contentTexW: 0,
        contentTexH: 0,
        contentTexLevels: 0,
        contentBytes: 0,
        contentSource: null,
        contentIsVideo: false,
        lastVideoUploadMs: 0,
        occTex: null,
        occSignature: "",
        borderBuf: null,
        borderCount: 0,
      };
      this.screenRecords.set(screen.id, rec);
    }

    const structureKey = serializeStructureKey(activeGeom, cols, rows, cabW, cabH);

    if (rec.geometryKey !== geomKey) {
      this.deleteWingBuffers(rec.wings);
      const data = buildWebGLScreenGeometry(activeGeom, {
        photoWidth: photoW,
        photoHeight: photoH,
        cols,
        rows,
        cabW,
        cabH,
        focal35mm: screen.focal35mm,
        lensSource: screen.lensSource,
      });
      rec.data = data;
      rec.wings = data.wings.map((w) => this.uploadWingBuffers(w));

      const poly = data.borderPolygon;
      if (poly.length >= 2) {
        if (!rec.borderBuf) rec.borderBuf = gl.createBuffer()!;
        const borderCoords = new Float32Array(poly.length * 2);
        for (let i = 0; i < poly.length; i++) {
          borderCoords[i * 2] = poly[i].x;
          borderCoords[i * 2 + 1] = poly[i].y;
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, rec.borderBuf);
        gl.bufferData(gl.ARRAY_BUFFER, borderCoords, gl.STATIC_DRAW);
        rec.borderCount = poly.length;
      } else {
        rec.borderCount = 0;
      }

      rec.geometryKey = geomKey;
      rec.structureKey = structureKey;
    }

    return rec;
  }

  private drawScreenPass(
    passType: number,
    screen: LedScreenConfig,
    rec: ScreenGpuRecord,
    product: Product,
    cols: number,
    rows: number,
    photoW: number,
    photoH: number,
    viewScale: number,
    panOffset: Point,
    viewportW: number,
    viewportH: number
  ): void {
    const gl = this.gl;
    const prog = this.screenProg;
    gl.useProgram(prog);

    const wallNativeMaxDim = Math.max(cols * product.cabinetPx.w, rows * product.cabinetPx.h);
    const contentTex = this.syncScreenContentTexture(
      rec,
      screen.content,
      screen.id,
      screen.geometry.type === "cylindrical",
      wallNativeMaxDim
    );
    const { tex: occTex, hasMask } = this.syncOcclusionTexture(rec, screen.occlusionMasks, photoW, photoH);
    const hasContent = Boolean(screen.content && screen.content.element);

    const lightingSim = computeLightingSimulation(
      product.nits,
      screen.lightingEnv ?? "indoor_windows",
      screen.brightness ?? 100,
      screen.blackLevel
    );
    const filterVals = parseCssLightingFilter(lightingSim.cssFilter);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, contentTex);
    gl.uniform1i(this.uLoc(prog, "u_contentTex"), 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, occTex);
    gl.uniform1i(this.uLoc(prog, "u_occlusionTex"), 1);

    gl.uniform2f(this.uLoc(prog, "u_photoSize"), photoW, photoH);
    gl.uniform2f(
      this.uLoc(prog, "u_ledPixels"),
      Math.max(1, cols * product.cabinetPx.w),
      Math.max(1, rows * product.cabinetPx.h)
    );
    gl.uniform2f(this.uLoc(prog, "u_cabinetGrid"), cols, rows);
    gl.uniform1f(this.uLoc(prog, "u_hasContent"), hasContent ? 1 : 0);
    gl.uniform1f(this.uLoc(prog, "u_hasOcclusion"), hasMask ? 1 : 0);
    gl.uniform1f(this.uLoc(prog, "u_opacity"), screen.opacity ?? 1.0);
    gl.uniform1f(this.uLoc(prog, "u_brightness"), filterVals.brightness);
    gl.uniform1f(this.uLoc(prog, "u_contrast"), filterVals.contrast);
    gl.uniform1f(this.uLoc(prog, "u_saturate"), filterVals.saturate);
    gl.uniform1f(this.uLoc(prog, "u_washoutAlpha"), lightingSim.washoutAlpha);
    gl.uniform1f(this.uLoc(prog, "u_boundsMinY"), rec.data.bounds.minY);
    gl.uniform1f(this.uLoc(prog, "u_boundsHeight"), Math.max(1, rec.data.bounds.height));
    gl.uniform1f(this.uLoc(prog, "u_showCabinetGrid"), screen.showCabinetGrid ? 1 : 0);
    gl.uniform1f(this.uLoc(prog, "u_angleFalloff"), 0.22);
    gl.uniform1f(this.uLoc(prog, "u_passType"), passType);
    gl.uniform1f(this.uLoc(prog, "u_bloomThreshold"), 0.78);
    gl.uniform1f(
      this.uLoc(prog, "u_bloomIntensity"),
      Math.min(0.24, Math.max(0.08, (product.nits / 3500) * 0.16))
    );
    const uvPhase =
      screen.geometry.type === "cylindrical"
        ? ((((screen.geometry.wrapAngleDeg ?? 0) % 360) + 360) % 360) / 360
        : 0;
    gl.uniform1f(this.uLoc(prog, "u_uvPhase"), uvPhase);
    gl.uniform1f(
      this.uLoc(prog, "u_isCylindrical"),
      screen.geometry.type === "cylindrical" ? 1 : 0
    );
    gl.uniform1f(this.uLoc(prog, "u_viewScale"), viewScale);
    gl.uniform2f(this.uLoc(prog, "u_panOffset"), panOffset.x, panOffset.y);
    gl.uniform2f(this.uLoc(prog, "u_viewport"), viewportW, viewportH);

    for (const w of rec.wings) {
      if (w.indexCount === 0) continue;
      const { R, t, K } = w.wing;
      // GLSL mat3 is column-major [r1, r2, r3]
      gl.uniformMatrix3fv(
        this.uLoc(prog, "u_R"),
        false,
        new Float32Array([
          R.r1.x, R.r1.y, R.r1.z,
          R.r2.x, R.r2.y, R.r2.z,
          R.r3.x, R.r3.y, R.r3.z,
        ])
      );
      gl.uniform3f(this.uLoc(prog, "u_t"), t.x, t.y, t.z);
      gl.uniform1f(this.uLoc(prog, "u_fx"), K.fx);
      gl.uniform1f(this.uLoc(prog, "u_fy"), K.fy);
      gl.uniform1f(this.uLoc(prog, "u_cx"), K.cx);
      gl.uniform1f(this.uLoc(prog, "u_cy"), K.cy);
      gl.uniform1f(this.uLoc(prog, "u_isScreenSpace"), w.wing.isScreenSpace ? 1 : 0);

      gl.bindVertexArray(w.vao);
      gl.drawElements(gl.TRIANGLES, w.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    gl.bindVertexArray(null);
  }

  public renderNow(): void {
    if (this.disposed) return;
    const frameStartMs = typeof performance !== "undefined" ? performance.now() : 0;
    const gl = this.gl;
    const {
      background,
      screens,
      viewScale,
      panOffset,
      cssViewportWidth,
      cssViewportHeight,
      drawBorders = false,
      bloomEnabled = true,
      immediateRebuild = false,
    } = this.state;

    // Clean GPU records for removed screens
    const activeIds = new Set(screens.map((s) => s.id));
    for (const [id, oldRec] of this.screenRecords.entries()) {
      if (!activeIds.has(id)) {
        this.deleteWingBuffers(oldRec.wings);
        if (oldRec.contentTex) gl.deleteTexture(oldRec.contentTex);
        if (oldRec.occTex) gl.deleteTexture(oldRec.occTex);
        if (oldRec.borderBuf) gl.deleteBuffer(oldRec.borderBuf);
        this.screenRecords.delete(id);
      }
    }

    const canvasW = this.canvas.width;
    const canvasH = this.canvas.height;
    if (canvasW <= 0 || canvasH <= 0) return;

    const dprX = canvasW / Math.max(1, cssViewportWidth);
    const dprY = canvasH / Math.max(1, cssViewportHeight);
    const effScale = viewScale * dprX;
    const effPan: Point = { x: panOffset.x * dprX, y: panOffset.y * dprY };

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvasW, canvasH);
    gl.clearColor(0.07, 0.06, 0.075, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (!background) return;

    const photoW = Math.max(1, background.width);
    const photoH = Math.max(1, background.height);

    // 1. Draw site backdrop photo/video frame
    const pTex = this.syncPhotoTexture(background);
    gl.disable(gl.BLEND);
    gl.useProgram(this.photoProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, pTex);
    gl.uniform1i(gl.getUniformLocation(this.photoProg, "u_photoTex"), 0);
    gl.uniform2f(gl.getUniformLocation(this.photoProg, "u_photoSize"), photoW, photoH);
    gl.uniform1f(gl.getUniformLocation(this.photoProg, "u_viewScale"), effScale);
    gl.uniform2f(gl.getUniformLocation(this.photoProg, "u_panOffset"), effPan.x, effPan.y);
    gl.uniform2f(gl.getUniformLocation(this.photoProg, "u_viewport"), canvasW, canvasH);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);

    // 2. Prepare visible screens and resolve hardware product parameters
    const visibleScreens = screens.filter((s) => s.visible);
    if (visibleScreens.length === 0) {
      this.recordPerfDraw();
      return;
    }

    const catalog = this.getProducts();
    const prepared = visibleScreens.map((s) => {
      const product = getProductById(catalog, s.productId);
      const cols = Math.max(1, Math.round((s.physicalSpec?.widthMm ?? 4000) / product.cabinetMm.w));
      const rows = Math.max(1, Math.round((s.physicalSpec?.heightMm ?? 2250) / product.cabinetMm.h));
      const rec = this.syncScreenRecord(
        s,
        cols,
        rows,
        product.cabinetMm.w,
        product.cabinetMm.h,
        photoW,
        photoH
      );
      return { screen: s, product, cols, rows, rec };
    });

    // 3. Optional Bloom Pass A & Horizontal Blur into quarter-res FBOs (skipped when governor >= 1)
    const effectiveBloom = bloomEnabled && (immediateRebuild || this.qualityLevel === 0);
    const anyLitContent =
      effectiveBloom && prepared.some((p) => Boolean(p.screen.content && p.screen.content.element));

    if (anyLitContent) {
      this.ensureBloomFbos(canvasW, canvasH);

      // Extract bright LED pixels into bloomFboA
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
      gl.viewport(0, 0, this.bloomW, this.bloomH);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);

      const bloomScale = effScale * (this.bloomW / canvasW);
      const bloomPan: Point = {
        x: effPan.x * (this.bloomW / canvasW),
        y: effPan.y * (this.bloomH / canvasH),
      };
      for (const item of prepared) {
        if (!item.screen.content?.element) continue;
        this.drawScreenPass(
          1,
          item.screen,
          item.rec,
          item.product,
          item.cols,
          item.rows,
          photoW,
          photoH,
          bloomScale,
          bloomPan,
          this.bloomW,
          this.bloomH
        );
      }

      // Pass 1 separable blur (Horizontal): bloomFboA -> bloomFboB
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB);
      gl.viewport(0, 0, this.bloomW, this.bloomH);
      gl.disable(gl.BLEND);
      gl.useProgram(this.bloomProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomTexA);
      gl.uniform1i(gl.getUniformLocation(this.bloomProg, "u_tex"), 0);
      gl.uniform2f(gl.getUniformLocation(this.bloomProg, "u_texelOffset"), 1.0 / this.bloomW, 0);
      gl.bindVertexArray(this.quadVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.bindVertexArray(null);
    }

    // 4. Main Scene Pass: draw screens onto default framebuffer with premultiplied alpha
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvasW, canvasH);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    for (const item of prepared) {
      this.drawScreenPass(
        0,
        item.screen,
        item.rec,
        item.product,
        item.cols,
        item.rows,
        photoW,
        photoH,
        effScale,
        effPan,
        canvasW,
        canvasH
      );

      if (drawBorders && item.rec.borderBuf && item.rec.borderCount >= 3) {
        gl.useProgram(this.lineProg);
        gl.uniform1f(gl.getUniformLocation(this.lineProg, "u_viewScale"), effScale);
        gl.uniform2f(gl.getUniformLocation(this.lineProg, "u_panOffset"), effPan.x, effPan.y);
        gl.uniform2f(gl.getUniformLocation(this.lineProg, "u_viewport"), canvasW, canvasH);
        const hasContent = Boolean(item.screen.content?.element);
        gl.uniform4f(
          gl.getUniformLocation(this.lineProg, "u_color"),
          hasContent ? 0 : 1,
          hasContent ? 0 : 1,
          hasContent ? 0 : 1,
          hasContent ? 0.4 : 0.25
        );
        gl.bindBuffer(gl.ARRAY_BUFFER, item.rec.borderBuf);
        const posLoc = gl.getAttribLocation(this.lineProg, "a_photoPos");
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.LINE_LOOP, 0, item.rec.borderCount);
        gl.disableVertexAttribArray(posLoc);
      }
    }

    // 5. Pass 2 separable blur (Vertical + additive composite onto default framebuffer)
    if (anyLitContent && this.bloomTexB) {
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.bloomProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.bloomTexB);
      gl.uniform1i(gl.getUniformLocation(this.bloomProg, "u_tex"), 0);
      gl.uniform2f(gl.getUniformLocation(this.bloomProg, "u_texelOffset"), 0, 1.0 / this.bloomH);
      gl.bindVertexArray(this.quadVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.bindVertexArray(null);
    }

    gl.disable(gl.BLEND);
    this.recordRenderTelemetry(prepared, viewScale, panOffset, dprX, canvasW, canvasH, photoW, photoH);
    const frameEndMs = typeof performance !== "undefined" ? performance.now() : 0;
    const frameDurationMs = frameStartMs > 0 ? Math.max(0.1, frameEndMs - frameStartMs) : 4;
    if (!immediateRebuild && !this.interactionActive) {
      this.updateQualityGovernor(frameDurationMs, frameEndMs);
    }
    this.recordPerfDraw(frameDurationMs);
    if (this.pendingFirstFrameMark) {
      this.pendingFirstFrameMark = false;
      markContentStage("first_frame");
    }
  }

  private updateQualityGovernor(frameMs: number, nowMs: number): void {
    this.rollingFrameMs = this.rollingFrameMs * 0.85 + frameMs * 0.15;
    if (this.rollingFrameMs > 20) {
      this.headroomSinceMs = 0;
      if (this.qualityLevel < 4) {
        this.qualityLevel = (this.qualityLevel + 1) as 0 | 1 | 2 | 3 | 4;
      }
    } else if (this.rollingFrameMs < 13 && this.qualityLevel > 0) {
      if (this.headroomSinceMs === 0) {
        this.headroomSinceMs = nowMs;
      } else if (nowMs - this.headroomSinceMs >= 3000) {
        this.qualityLevel = (this.qualityLevel - 1) as 0 | 1 | 2 | 3 | 4;
        this.headroomSinceMs = nowMs;
      }
    } else {
      this.headroomSinceMs = 0;
    }
  }

  public getEstimatedGpuMemoryBytes(): number {
    let total = this.photoTexBytes;
    if (this.bloomW > 0 && this.bloomH > 0) {
      total += this.bloomW * this.bloomH * 4 * 2;
    }
    for (const rec of this.screenRecords.values()) {
      total += rec.contentBytes;
    }
    return total;
  }

  private recordRenderTelemetry(
    prepared: { screen: LedScreenConfig; rec: ScreenGpuRecord }[],
    viewScale: number,
    panOffset: Point,
    dpr: number,
    canvasW: number,
    canvasH: number,
    photoW: number,
    photoH: number
  ): void {
    if (typeof window === "undefined") return;
    const screenMetrics = prepared.map(({ screen, rec }) => {
      let minZc = Infinity;
      let anyNonFinite = false;
      const cornerStagePts: { x: number; y: number }[] = [];

      for (const w of rec.wings) {
        const wing = w.wing;
        const vCount = wing.positions3d.length / 3;
        let cornerIndices: number[];
        if (wing.isScreenSpace) {
          cornerIndices = Array.from({ length: Math.max(0, vCount - 1) }, (_, idx) => idx + 1);
        } else if (vCount === 4) {
          cornerIndices = [0, 1, 2, 3];
        } else {
          let trIdx = 0;
          let blIdx = Math.max(0, vCount - 1);
          for (let vi = 0; vi < vCount; vi++) {
            const vCoord = wing.uvs[vi * 2 + 1];
            if (Math.abs(vCoord) < 1e-4) trIdx = vi;
            if (Math.abs(vCoord - 1) < 1e-4 && blIdx === vCount - 1) blIdx = vi;
          }
          cornerIndices = [0, trIdx, vCount - 1, blIdx];
        }

        for (let vi = 0; vi < vCount; vi++) {
          const x = wing.positions3d[vi * 3];
          const y = wing.positions3d[vi * 3 + 1];
          const z = wing.positions3d[vi * 3 + 2];
          let px = x;
          let py = y;
          let zc = 1000;
          if (!wing.isScreenSpace) {
            const { R, t, K } = wing;
            const xc = R.r1.x * x + R.r2.x * y + R.r3.x * z + t.x;
            const yc = R.r1.y * x + R.r2.y * y + R.r3.y * z + t.y;
            zc = R.r1.z * x + R.r2.z * y + R.r3.z * z + t.z;
            if (zc < minZc) minZc = zc;
            const safeZ = Math.abs(zc) < 1e-4 ? (zc >= 0 ? 1e-4 : -1e-4) : zc;
            px = K.fx * (xc / safeZ) + K.cx + (wing.pinOffsets[vi * 2] ?? 0);
            py = K.fy * (yc / safeZ) + K.cy + (wing.pinOffsets[vi * 2 + 1] ?? 0);
          }
          if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(zc)) {
            anyNonFinite = true;
          }
          if (cornerIndices.includes(vi)) {
            cornerStagePts.push({
              x: px * viewScale + panOffset.x,
              y: py * viewScale + panOffset.y,
            });
          }
        }
      }

      return {
        id: screen.id,
        minCameraDepthMm: Number.isFinite(minZc) ? minZc : 1000,
        anyNonFinite,
        boundsPhoto: rec.data.bounds,
        cornerStagePts,
        curveLimitedMessage: rec.data.curveLimitedMessage ?? null,
      };
    });

    const w = window as unknown as {
      __ledviewWebglDebug?: {
        viewScale: number;
        panOffset: Point;
        dpr: number;
        canvasW: number;
        canvasH: number;
        photoW: number;
        photoH: number;
        screens: typeof screenMetrics;
      };
    };
    w.__ledviewWebglDebug = {
      viewScale,
      panOffset,
      dpr,
      canvasW,
      canvasH,
      photoW,
      photoH,
      screens: screenMetrics,
    };
  }

  private recordPerfDraw(frameMs: number = 0): void {
    if (typeof window !== "undefined") {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      this.drawTimestamps.push(now);
      while (this.drawTimestamps.length > 0 && now - this.drawTimestamps[0] > 1000) {
        this.drawTimestamps.shift();
      }
      const fps = this.drawTimestamps.length;
      const renderScale = this.qualityLevel === 2 ? 0.75 : this.qualityLevel >= 3 ? 0.5 : 1.0;
      const videoFpsCap = this.qualityLevel >= 4 ? 30 : 60;
      const gpuBytes = this.getEstimatedGpuMemoryBytes();
      const gpuMemoryMb = Number((gpuBytes / (1024 * 1024)).toFixed(1));
      const gpuMemoryWarn = gpuBytes > WebGL2SceneRenderer.GPU_MEM_WARN_BYTES;

      let activeVideoCount = 0;
      let videoW = 0;
      let videoH = 0;
      let videoTime = 0;
      const bg = this.state.background;
      if (bg?.type === "video" && bg.element instanceof HTMLVideoElement) {
        activeVideoCount++;
        videoW = bg.element.videoWidth || bg.width;
        videoH = bg.element.videoHeight || bg.height;
        videoTime = Number(bg.element.currentTime.toFixed(3));
      }
      for (const s of this.state.screens) {
        if (s.visible && s.content?.type === "video" && s.content.element instanceof HTMLVideoElement) {
          activeVideoCount++;
          if (!videoW) {
            videoW = s.content.element.videoWidth || s.content.width;
            videoH = s.content.element.videoHeight || s.content.height;
            videoTime = Number(s.content.element.currentTime.toFixed(3));
          }
        }
      }
      const w = window as unknown as {
        __ledviewPerf?: {
          webglDraws: number;
          fps: number;
          frameMs: number;
          qualityLevel: number;
          renderScale: number;
          bloomEnabled: boolean;
          videoFpsCap: number;
          gpuMemoryMb: number;
          gpuMemoryWarn: boolean;
          activeVideoCount: number;
          videoW: number;
          videoH: number;
          videoTime: number;
        };
      };
      const prevDraws = w.__ledviewPerf?.webglDraws ?? 0;
      w.__ledviewPerf = {
        webglDraws: prevDraws + 1,
        fps,
        frameMs: Number(frameMs.toFixed(2)),
        qualityLevel: this.qualityLevel,
        renderScale,
        bloomEnabled: this.qualityLevel === 0 && (this.state.bloomEnabled ?? true),
        videoFpsCap,
        gpuMemoryMb,
        gpuMemoryWarn,
        activeVideoCount,
        videoW,
        videoH,
        videoTime,
      };
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null && typeof cancelAnimationFrame !== "undefined") {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    for (const handle of this.trackedVideos.values()) {
      handle.cancel();
    }
    this.trackedVideos.clear();

    const gl = this.gl;
    if (this.photoTex) gl.deleteTexture(this.photoTex);
    gl.deleteTexture(this.dummyBlackTex);
    gl.deleteTexture(this.dummyWhiteTex);
    if (this.bloomFboA) gl.deleteFramebuffer(this.bloomFboA);
    if (this.bloomTexA) gl.deleteTexture(this.bloomTexA);
    if (this.bloomFboB) gl.deleteFramebuffer(this.bloomFboB);
    if (this.bloomTexB) gl.deleteTexture(this.bloomTexB);

    for (const rec of this.screenRecords.values()) {
      this.deleteWingBuffers(rec.wings);
      if (rec.contentTex) gl.deleteTexture(rec.contentTex);
      if (rec.occTex) gl.deleteTexture(rec.occTex);
      if (rec.borderBuf) gl.deleteBuffer(rec.borderBuf);
    }
    this.screenRecords.clear();

    gl.deleteVertexArray(this.quadVao);
    gl.deleteBuffer(this.quadBuf);
    gl.deleteProgram(this.photoProg);
    gl.deleteProgram(this.screenProg);
    gl.deleteProgram(this.bloomProg);
    gl.deleteProgram(this.lineProg);

    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
