"use client";

import React, { useRef, useState, useEffect, useLayoutEffect, useMemo } from "react";
import { Stage, Layer, Line, Circle, Text } from "react-konva";
import type Konva from "konva";
import type { MediaAsset, LedScreenConfig, AnyCornerKey, Point, TransformMode, VanishingLinesData } from "@/types/editor";
import { PhotoLayer } from "@/components/editor/PhotoLayer";
import { LedScreen } from "@/components/editor/LedScreen";
import { HowItWorksDiagram } from "@/components/drawings/HowItWorksDiagrams";
import { ShapeDiagramSvg } from "@/components/drawings/ShapeDiagramSvg";
import { WallElevationSvg, type ElevationLayer } from "@/components/drawings/WallElevationSvg";
import { getGeometryShapeType } from "@/lib/perspective";
import { loadCatalog, getProductById } from "@/lib/hardware/catalog";
import { computeBuild, computeBuildSafe, type LightingEnvironment } from "@/lib/hardware/build";
import type { ScreenShapeType } from "@/types/editor";
import { calculateContainedDimensions, getGeometryBounds } from "@/lib/perspective";
import { WebGL2SceneRenderer } from "@/lib/render/webgl/renderer";
import { isWebGL2Active } from "@/lib/render/webgl/detect";
import {
  clampDpr,
  createViewTransform,
  getBackingCanvasSize,
  photoToStagePx,
  stageToPhotoPx,
} from "@/lib/camera/viewTransform";
import { ArrowUpRight } from "lucide-react";
import {
  UploadCloud,
  Film,
  Image as ImageIcon,
  Play,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Move,
  RotateCw,
  Maximize2,
} from "lucide-react";

interface CanvasEditorProps {
  photo: MediaAsset | null;
  onPhotoUpload: (file: File) => Promise<boolean>;
  screens: LedScreenConfig[];
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  onCornerChange: (id: string, cornerKey: AnyCornerKey, point: Point) => void;
  onCornersChange?: (id: string, corners: import("@/types/editor").CornerPoints) => void;
  onMoveScreen: (id: string, dx: number, dy: number) => void;
  onRotateScreen?: (id: string, deltaAngle: number) => void;
  onScaleScreen?: (id: string, factor: number) => void;
  onUpdateCurveIntensity?: (id: string, intensity: number) => void;
  onRemoveScreen?: (id: string) => void;
  onResetScreen?: (id: string) => void;
  transformMode?: TransformMode;
  onSetTransformMode?: (mode: TransformMode) => void;
  hasActiveVideo?: boolean;
  isUploading: boolean;
  isPlanMode?: boolean;
  onStartPlanMode?: (shape?: ScreenShapeType) => void;
  onExitPlanMode?: () => void;
  isReferenceScaleMode?: boolean;
  onReferenceScaleComplete?: (p1: Point, p2: Point) => void;
  onCancelReferenceScale?: () => void;
  isOcclusionMode?: boolean;
  onOcclusionMaskComplete?: (points: Point[]) => void;
  onCancelOcclusionMode?: () => void;
  isLensCalibMode?: boolean;
  onLensCalibComplete?: (data: VanishingLinesData) => void;
  onCancelLensCalib?: () => void;
}

export const CanvasEditor: React.FC<CanvasEditorProps> = ({
  photo,
  onPhotoUpload,
  screens,
  selectedId,
  onSelectId,
  onCornerChange,
  onCornersChange,
  onMoveScreen,
  onRotateScreen,
  onScaleScreen,
  onUpdateCurveIntensity,
  onRemoveScreen,
  onResetScreen,
  transformMode = "move",
  onSetTransformMode,
  hasActiveVideo = false,
  isUploading,
  isPlanMode = false,
  onStartPlanMode,
  onExitPlanMode,
  isReferenceScaleMode = false,
  onReferenceScaleComplete,
  onCancelReferenceScale,
  isOcclusionMode = false,
  onOcclusionMaskComplete,
  onCancelOcclusionMode,
  isLensCalibMode = false,
  onLensCalibComplete,
  onCancelLensCalib,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<WebGL2SceneRenderer | null>(null);
  const photoLayerRef = useRef<Konva.Layer | null>(null);
  const layerRef = useRef<Konva.Layer | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);

  const [webglFailed, setWebglFailed] = useState<boolean>(false);
  const useWebGL2 = useMemo(() => !webglFailed && isWebGL2Active(), [webglFailed]);

  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [planLayer, setPlanLayer] = useState<ElevationLayer>("size");

  const planSelectedScreen = screens.find((s) => s.id === selectedId) || screens[0] || null;
  const planShape = planSelectedScreen ? getGeometryShapeType(planSelectedScreen.geometry) : "flat";
  const planBuildSheet = useMemo(() => {
    if (photo || !isPlanMode || !planSelectedScreen) return null;
    const product = getProductById(loadCatalog(), planSelectedScreen.productId);
    const widthMm = planSelectedScreen.physicalSpec?.widthMm ?? 4000;
    const heightMm = planSelectedScreen.physicalSpec?.heightMm ?? 2250;
    const res = computeBuildSafe({
      product,
      targetWidthMm: widthMm,
      targetHeightMm: heightMm,
      shape: planShape,
      lightingEnv: (planSelectedScreen.lightingEnv as LightingEnvironment) ?? "indoor_windows",
    });
    return res.ok
      ? res.sheet
      : computeBuild({
          product,
          targetWidthMm: 4000,
          targetHeightMm: 2250,
          shape: planShape,
        });
  }, [photo, isPlanMode, planSelectedScreen, planShape]);

  // Dual Zoom & Pan States
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [panOffset, setPanOffset] = useState<Point>({ x: 0, y: 0 });
  const [isSpacePressed, setIsSpacePressed] = useState<boolean>(false);

  // Reference Scale Line Drawing State
  const [refStart, setRefStart] = useState<Point | null>(null);
  const [refHover, setRefHover] = useState<Point | null>(null);

  // Occlusion Mask Polygon Drawing State
  const [occlusionDraft, setOcclusionDraft] = useState<Point[]>([]);
  const [occlusionHover, setOcclusionHover] = useState<Point | null>(null);

  // Lens Vanishing-Lines Calibration State (8 clicks = 4 line segments)
  const [lensPoints, setLensPoints] = useState<Point[]>([]);
  const [lensHover, setLensHover] = useState<Point | null>(null);

  useEffect(() => {
    if (!isReferenceScaleMode) {
      setRefStart(null);
      setRefHover(null);
    }
  }, [isReferenceScaleMode]);

  useEffect(() => {
    if (!isOcclusionMode) {
      setOcclusionDraft([]);
      setOcclusionHover(null);
    }
  }, [isOcclusionMode]);

  useEffect(() => {
    if (!isLensCalibMode) {
      setLensPoints([]);
      setLensHover(null);
    }
  }, [isLensCalibMode]);

  // Monitor container resize to adapt responsive canvas
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        setContainerSize({
          width: Math.floor(width),
          height: Math.floor(height),
        });
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Continuous 60fps Konva redraw loop ONLY for Canvas 2D fallback mode
  // (WebGL2 mode drives video frames on demand via requestVideoFrameCallback)
  useEffect(() => {
    if (!hasActiveVideo || useWebGL2) return;

    let animId: number;
    const renderLoop = () => {
      photoLayerRef.current?.batchDraw();
      layerRef.current?.batchDraw();
      animId = requestAnimationFrame(renderLoop);
    };

    animId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(animId);
  }, [hasActiveVideo, useWebGL2]);

  // Calculate contained stage dimensions preserving photo aspect ratio
  const contained = useMemo(() => {
    if (!photo || containerSize.width === 0 || containerSize.height === 0) {
      return null;
    }
    return calculateContainedDimensions(
      photo.width,
      photo.height,
      containerSize.width,
      containerSize.height,
      32 // padding
    );
  }, [photo, containerSize]);

  const [rawDpr, setRawDpr] = useState<number>(() =>
    typeof window !== "undefined" ? clampDpr(window.devicePixelRatio) : 1
  );

  // Keep canvas DPR synchronized when devicePixelRatio changes (monitor move / zoom / DPR emulation)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncDpr = () => setRawDpr(clampDpr(window.devicePixelRatio));
    syncDpr();
    window.addEventListener("resize", syncDpr);
    let mql: MediaQueryList | null = null;
    try {
      mql = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      mql.addEventListener?.("change", syncDpr);
    } catch {
      // ignore unsupported matchMedia syntax
    }
    return () => {
      window.removeEventListener("resize", syncDpr);
      mql?.removeEventListener?.("change", syncDpr);
    };
  }, [rawDpr]);

  const viewTransform = useMemo(() => {
    const scale = contained?.scale ?? 1;
    const vw = contained?.width ?? Math.max(1, containerSize.width);
    const vh = contained?.height ?? Math.max(1, containerSize.height);
    return createViewTransform({
      containedScale: scale,
      zoomLevel,
      panOffset,
      viewportW: vw,
      viewportH: vh,
      dpr: rawDpr,
    });
  }, [contained, containerSize.width, containerSize.height, zoomLevel, panOffset, rawDpr]);

  const canvasDpr = viewTransform.dpr;
  const backingSize = useMemo(() => getBackingCanvasSize(viewTransform), [viewTransform]);

  // Keep Konva Layer backing pixel ratio locked identically to WebGL canvasDpr synchronously on commit
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.getLayers().forEach((layer) => {
      try {
        layer.getCanvas().setPixelRatio(canvasDpr);
      } catch {
        // ignore
      }
    });
    stage.batchDraw();
    if (typeof window !== "undefined") {
      const handleNodes = stage.find(".led-corner-handle");
      const firstLayer = stage.getLayers()[0];
      const w = window as unknown as {
        __ledviewKonvaDebug?: {
          viewScale: number;
          panOffset: Point;
          viewportW: number;
          viewportH: number;
          dpr: number;
          handlesStagePx: { name: string; x: number; y: number }[];
        };
      };
      w.__ledviewKonvaDebug = {
        viewScale: stage.scaleX(),
        panOffset: { x: stage.x(), y: stage.y() },
        viewportW: stage.width(),
        viewportH: stage.height(),
        dpr: firstLayer ? firstLayer.getCanvas().getPixelRatio() : canvasDpr,
        handlesStagePx: handleNodes.map((n) => {
          const abs = n.getAbsolutePosition();
          return { name: n.name(), x: abs.x, y: abs.y };
        }),
      };
    }
  }, [canvasDpr, contained, viewTransform, screens, selectedId]);

  // Initialize / dispose WebGL2 renderer instance synchronously before painting
  useLayoutEffect(() => {
    if (!useWebGL2 || !photo || !contained) {
      rendererRef.current?.dispose();
      rendererRef.current = null;
      return;
    }
    const canvas = glCanvasRef.current;
    if (!canvas) return;
    if (!rendererRef.current) {
      try {
        rendererRef.current = new WebGL2SceneRenderer(canvas);
      } catch {
        setWebglFailed(true);
        return;
      }
    }
  }, [useWebGL2, photo, contained]);

  useEffect(() => {
    const clearInteraction = () => rendererRef.current?.setInteractionActive(false);
    window.addEventListener("pointerup", clearInteraction);
    window.addEventListener("blur", clearInteraction);
    return () => {
      window.removeEventListener("pointerup", clearInteraction);
      window.removeEventListener("blur", clearInteraction);
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  // Push dirty scene updates to WebGL2 renderer (renders strictly on demand using single ViewTransform)
  useLayoutEffect(() => {
    const renderer = rendererRef.current;
    const canvas = glCanvasRef.current;
    if (!useWebGL2 || !renderer || !canvas || !photo || !contained) return;
    if (canvas.width !== backingSize.width || canvas.height !== backingSize.height) {
      canvas.width = backingSize.width;
      canvas.height = backingSize.height;
    }
    renderer.setState({
      background: photo,
      screens,
      viewScale: viewTransform.viewScale,
      panOffset: viewTransform.panOffset,
      cssViewportWidth: viewTransform.viewportW,
      cssViewportHeight: viewTransform.viewportH,
      drawBorders: false,
      bloomEnabled: true,
    });
    renderer.renderNow();
  }, [useWebGL2, photo, screens, contained, viewTransform, canvasDpr, backingSize.width, backingSize.height]);

  // Handle drag and drop files onto the canvas
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    const file = e.dataTransfer.files?.[0];
    if (file) {
      await onPhotoUpload(file);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onPhotoUpload(file);
    }
    e.target.value = "";
  };

  // Keyboard Shortcuts (T, R, S, Q, E, arrows, +/-, Delete, Escape, Spacebar to pan)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "SELECT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }

      if (e.code === "Space" && !e.repeat) {
        setIsSpacePressed(true);
      } else if (e.key === "f" || e.key === "F") {
        setZoomLevel(1.0);
        setPanOffset({ x: 0, y: 0 });
      } else if (e.key === "t" || e.key === "T") {
        onSetTransformMode?.("move");
      } else if (e.key === "r" || e.key === "R") {
        onSetTransformMode?.("rotate");
      } else if (e.key === "s" || e.key === "S") {
        onSetTransformMode?.("scale");
      } else if (selectedId) {
        if (e.key === "q" || e.key === "Q") {
          onRotateScreen?.(selectedId, e.shiftKey ? -15 : -5);
        } else if (e.key === "e" || e.key === "E") {
          onRotateScreen?.(selectedId, e.shiftKey ? 15 : 5);
        } else if (e.key === "+" || e.key === "=" || e.key === "]") {
          e.preventDefault();
          onScaleScreen?.(selectedId, 1.05);
        } else if (e.key === "-" || e.key === "_" || e.key === "[") {
          e.preventDefault();
          onScaleScreen?.(selectedId, 0.95);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          onMoveScreen(selectedId, e.shiftKey ? -10 : -1, 0);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          onMoveScreen(selectedId, e.shiftKey ? 10 : 1, 0);
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          onMoveScreen(selectedId, 0, e.shiftKey ? -10 : -1);
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          onMoveScreen(selectedId, 0, e.shiftKey ? 10 : 1);
        } else if (e.key === "Delete" || e.key === "Backspace") {
          onRemoveScreen?.(selectedId);
        } else if (e.key === "Escape") {
          onSelectId(null);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        setIsSpacePressed(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [selectedId, onSetTransformMode, onRotateScreen, onScaleScreen, onMoveScreen, onRemoveScreen, onSelectId]);

  // Clean Navigation Separation:
  // 1. Mouse wheel ALWAYS zooms canvas view centered on cursor.
  // 2. Alt + Mouse Wheel scales the selected model directly.
  const handleWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();

    if (e.evt.altKey && selectedId && onScaleScreen) {
      const factor = e.evt.deltaY < 0 ? 1.05 : 0.95;
      onScaleScreen(selectedId, factor);
      return;
    }

    const stage = stageRef.current || e.target.getStage();
    if (!stage) return;

    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    const zoomFactor = e.evt.deltaY < 0 ? 1.08 : 0.92;
    const newZoom = Math.max(0.4, Math.min(3.5, zoomLevel * zoomFactor));

    const mousePointTo = {
      x: (pointer.x - panOffset.x) / zoomLevel,
      y: (pointer.y - panOffset.y) / zoomLevel,
    };

    setZoomLevel(newZoom);
    setPanOffset({
      x: pointer.x - mousePointTo.x * newZoom,
      y: pointer.y - mousePointTo.y * newZoom,
    });
  };

  const getPhotoCoordsFromStage = (stage: Konva.Stage | null): Point | null => {
    if (!stage || !contained) return null;
    const pointer = stage.getPointerPosition();
    if (!pointer) return null;
    const p = stageToPhotoPx(pointer, viewTransform);
    return {
      x: Math.round(p.x),
      y: Math.round(p.y),
    };
  };

  const handleStageDeselect = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent | Event>) => {
    if (isSpacePressed) return;
    if (isLensCalibMode) {
      const pt = getPhotoCoordsFromStage(e.target.getStage());
      if (!pt) return;
      const next = [...lensPoints, pt];
      if (next.length >= 8) {
        onLensCalibComplete?.({
          pairA: [
            { p1: next[0], p2: next[1] },
            { p1: next[2], p2: next[3] },
          ],
          pairB: [
            { p1: next[4], p2: next[5] },
            { p1: next[6], p2: next[7] },
          ],
        });
        setLensPoints([]);
        setLensHover(null);
      } else {
        setLensPoints(next);
        setLensHover(pt);
      }
      return;
    }
    if (isOcclusionMode) {
      const pt = getPhotoCoordsFromStage(e.target.getStage());
      if (!pt) return;
      if (occlusionDraft.length >= 3) {
        const first = occlusionDraft[0];
        const dist = Math.hypot(pt.x - first.x, pt.y - first.y);
        if (dist <= 14 / Math.max(0.2, (contained?.scale ?? 1) * zoomLevel)) {
          onOcclusionMaskComplete?.(occlusionDraft);
          setOcclusionDraft([]);
          setOcclusionHover(null);
          return;
        }
      }
      setOcclusionDraft((prev) => [...prev, pt]);
      setOcclusionHover(pt);
      return;
    }
    if (isReferenceScaleMode) {
      const pt = getPhotoCoordsFromStage(e.target.getStage());
      if (!pt) return;
      if (!refStart) {
        setRefStart(pt);
        setRefHover(pt);
      } else {
        const dist = Math.hypot(pt.x - refStart.x, pt.y - refStart.y);
        if (dist >= 5) {
          onReferenceScaleComplete?.(refStart, pt);
          setRefStart(null);
          setRefHover(null);
        }
      }
      return;
    }
    if (e.target === e.target.getStage()) {
      onSelectId(null);
    }
  };

  return (
    <section
      aria-label="Site photo workspace"
      className="flex-1 flex flex-col h-full min-w-0 bg-[var(--bg)] overflow-hidden select-none"
    >
      {/* Non-overlapping Canvas Controls Toolbar */}
      {photo && (
        <div className="shrink-0 border-b border-[var(--edge)] bg-[var(--panel)] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[13px] font-sans text-[var(--text)]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSetTransformMode?.("move")}
              className={`min-h-[40px] px-3 rounded-[6px] flex items-center gap-1.5 transition-colors ${
                transformMode === "move"
                  ? "bg-[var(--accent)] text-[var(--accent-ink)] font-semibold"
                  : "border border-[var(--edge)] bg-[var(--raised)] text-[var(--text-2)] hover:text-[var(--text)]"
              }`}
              title="Move and adjust corner handles on the photo (Shortcut: T)"
            >
              <Move className="size-4" strokeWidth={1.5} />
              <span>Move</span>
            </button>

            <button
              type="button"
              onClick={() => onSetTransformMode?.("rotate")}
              className={`min-h-[40px] px-3 rounded-[6px] flex items-center gap-1.5 transition-colors ${
                transformMode === "rotate"
                  ? "bg-[var(--accent)] text-[var(--accent-ink)] font-semibold"
                  : "border border-[var(--edge)] bg-[var(--raised)] text-[var(--text-2)] hover:text-[var(--text)]"
              }`}
              title="Rotate screen slightly to level with wall lines (Shortcut: R)"
            >
              <RotateCw className="size-4" strokeWidth={1.5} />
              <span>Rotate</span>
            </button>

            <button
              type="button"
              onClick={() => onSetTransformMode?.("scale")}
              className={`min-h-[40px] px-3 rounded-[6px] flex items-center gap-1.5 transition-colors ${
                transformMode === "scale"
                  ? "bg-[var(--accent)] text-[var(--accent-ink)] font-semibold"
                  : "border border-[var(--edge)] bg-[var(--raised)] text-[var(--text-2)] hover:text-[var(--text)]"
              }`}
              title="Resize the screen on screen evenly (Shortcut: S)"
            >
              <Maximize2 className="size-4" strokeWidth={1.5} />
              <span>Scale</span>
            </button>

            <div className="h-5 w-px bg-[var(--edge)] mx-1" />

            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.max(0.4, Number((z * 0.85).toFixed(2))))}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] text-[var(--text-2)] hover:text-[var(--text)]"
              title="Zoom out photo view"
              aria-label="Zoom out"
            >
              <ZoomOut className="size-4" strokeWidth={1.5} />
            </button>
            <span className="w-12 text-center font-medium text-[var(--text)] spec-num">
              {Math.round(zoomLevel * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.min(3.5, Number((z * 1.15).toFixed(2))))}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] text-[var(--text-2)] hover:text-[var(--text)]"
              title="Zoom in photo view"
              aria-label="Zoom in"
            >
              <ZoomIn className="size-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoomLevel(1.0);
                setPanOffset({ x: 0, y: 0 });
              }}
              className="min-h-[40px] px-3 rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] hover:opacity-90 text-[13px] text-[var(--accent)] flex items-center gap-1"
              title="Reset zoom and center photo (Shortcut: F)"
            >
              <RotateCcw className="size-3.5" strokeWidth={1.5} />
              <span>Fit</span>
            </button>

            {selectedId && onResetScreen && (
              <button
                type="button"
                data-testid="reset-screen-btn"
                onClick={() => {
                  onResetScreen(selectedId);
                  setZoomLevel(1.0);
                  setPanOffset({ x: 0, y: 0 });
                }}
                className="min-h-[40px] px-3 rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] hover:border-[var(--accent)] text-[13px] text-[var(--text)] flex items-center gap-1"
                title="Reset screen corners safely inside the site photo"
              >
                <span>Reset screen</span>
              </button>
            )}
          </div>

          <div className="hidden xl:flex items-center gap-3 text-[13px] text-[var(--text-2)]">
            {hasActiveVideo && (
              <span className="inline-flex items-center gap-1 text-[var(--accent)] font-medium">
                <Play className="size-3.5 fill-current" />
                Video backdrop
              </span>
            )}
            <span>Scroll to zoom · Space + drag to pan · T / R / S</span>
          </div>
        </div>
      )}

      <div
        ref={containerRef}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative flex-1 min-h-0 w-full bg-[var(--bg)] flex items-center justify-center overflow-hidden transition-colors duration-150 ${
          isDragOver ? "bg-[var(--panel)] ring-2 ring-inset ring-[var(--accent)]" : ""
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png, image/jpeg, image/jpg, image/webp, video/mp4, video/webm, video/quicktime"
          className="hidden"
          onChange={handleFileInputChange}
        />

        {/* Reference Line Scale Instruction Banner (shown only while actively drawing scale line) */}
        {photo && isReferenceScaleMode && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 bg-[var(--panel)] border border-[var(--accent)] px-4 py-2 rounded-[6px] text-[13px] font-sans text-[var(--text)]">
            <span className="size-2 rounded-[6px] bg-[var(--accent)]" />
            <span>
              {!refStart
                ? "Click the start edge of a known object (door, window, car, person)"
                : "Click the opposite edge of that known object"}
            </span>
            <button
              type="button"
              onClick={() => {
                setRefStart(null);
                setRefHover(null);
                onCancelReferenceScale?.();
              }}
              className="min-h-[40px] px-3 rounded-[6px] bg-[var(--raised)] border border-[var(--edge)] text-[13px] text-[var(--accent)] hover:opacity-90"
            >
              Cancel
            </button>
          </div>
        )}

      {/* No Background Upload Placeholder OR Plan Mode Workspace (no photo) */}
      {!photo && isPlanMode && planBuildSheet ? (
        <div
          data-testid="plan-mode-workspace"
          className="flex flex-col w-full h-full p-4 gap-3 overflow-y-auto"
        >
          {/* Plan Mode Action & Layer Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[6px] border border-[var(--edge)] bg-[var(--panel)]">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-[4px] bg-[var(--accent)]/20 border border-[var(--accent)] text-[13px] font-medium text-[var(--accent)]">
                Plan mode · No photo
              </span>
              <div className="inline-flex rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-0.5 gap-0.5" role="tablist" aria-label="Plan elevation layer">
                {(["size", "power", "data"] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    role="tab"
                    aria-selected={planLayer === l}
                    data-testid={`plan-layer-${l}`}
                    onClick={() => setPlanLayer(l)}
                    className={`min-h-[34px] px-3 rounded-[5px] text-[13px] font-medium capitalize cursor-pointer ${
                      planLayer === l
                        ? "bg-[var(--accent)] text-[var(--accent-ink)] font-semibold"
                        : "text-[var(--text-2)] hover:text-[var(--text)]"
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                data-testid="plan-upload-photo-btn"
                className="min-h-[38px] px-3 rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] hover:border-[var(--accent)] text-[13px] font-medium text-[var(--text)] cursor-pointer"
              >
                Add site photo
              </button>
              {onExitPlanMode && (
                <button
                  type="button"
                  onClick={onExitPlanMode}
                  className="min-h-[38px] px-3 rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] text-[13px] text-[var(--text-2)] hover:text-[var(--text)] cursor-pointer"
                >
                  Close plan
                </button>
              )}
            </div>
          </div>

          {/* Centered True-to-Scale Vector Elevation */}
          <div className="flex-1 min-h-0 flex items-center justify-center p-2">
            <div className="w-full max-w-4xl border border-[var(--edge)] rounded-[6px] overflow-hidden bg-[#16181E]">
              <WallElevationSvg
                buildSheet={planBuildSheet}
                shape={planShape}
                layer={planLayer}
                theme="dark"
                drawingCode="LV-PLAN"
                svgTestId="editor-plan-elevation"
              />
            </div>
          </div>
        </div>
      ) : !photo && (
        <div className="flex flex-col items-center justify-center p-5 max-w-3xl w-full text-center overflow-y-auto max-h-full">
          <div className="w-full rounded-[6px] border-2 border-dashed border-[var(--edge)] bg-[var(--panel)] p-6 space-y-5">
            <div className="flex flex-col items-center">
              <div className="size-11 rounded-[6px] bg-[var(--bg)] border border-[var(--edge)] flex items-center justify-center mb-3 text-[var(--accent)]">
                <UploadCloud className="size-5" />
              </div>
              <h3 className="text-[16px] font-semibold text-[var(--text)] mb-1 font-sans">
                Drop the site photo here, or choose a file
              </h3>
              <p className="text-[13px] text-[var(--text-2)] max-w-lg">
                Upload your customer&apos;s site photo (JPG, PNG, WebP) or video clip—or start cleanly in Plan mode with zero photo.
              </p>
            </div>

            {/* Primary Upload + Start Without a Photo CTAs */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                data-testid="upload-photo-btn"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[42px] px-5 rounded-[6px] bg-[var(--accent)] hover:opacity-90 text-[var(--accent-ink)] text-[13px] font-sans font-semibold transition-colors duration-150 cursor-pointer"
              >
                {isUploading ? "Uploading..." : "Choose site photo"}
              </button>

              {onStartPlanMode && (
                <button
                  type="button"
                  data-testid="start-plan-mode-btn"
                  disabled={isUploading}
                  onClick={() => onStartPlanMode("flat")}
                  className="min-h-[42px] px-5 rounded-[6px] border border-[var(--accent)] bg-[var(--raised)] hover:opacity-90 text-[var(--accent)] text-[13px] font-sans font-semibold transition-colors duration-150 cursor-pointer"
                >
                  Start without a photo
                </button>
              )}
            </div>

            {/* 3 Numbered Step Diagrams */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-left">
              {([
                { step: 1 as const, title: "1. Photo or Plan", desc: "Drop a photo or start without one" },
                { step: 2 as const, title: "2. Corners & size", desc: "Pick shape & enter real width" },
                { step: 3 as const, title: "3. Quote & share", desc: "Generate PDF & client link" },
              ]).map((s) => (
                <div
                  key={s.step}
                  className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-2.5 space-y-2"
                >
                  <div className="overflow-hidden rounded-[4px]">
                    <HowItWorksDiagram step={s.step} />
                  </div>
                  <div>
                    <div className="text-[13px] font-sans font-semibold text-[var(--accent)]">
                      {s.title}
                    </div>
                    <div className="text-[13px] text-[var(--text-2)] leading-snug">
                      {s.desc}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* 5 Supported Wall Geometries (clickable to open Plan mode) */}
            <div className="pt-1 border-t border-[var(--edge)]">
              <div className="text-[13px] font-sans text-[var(--text-2)] mb-2 text-left">
                Or start Plan mode directly on a wall shape:
              </div>
              <div className="grid grid-cols-5 gap-2">
                {([
                  { shape: "flat" as const, label: "Flat wall" },
                  { shape: "curved" as const, label: "Curved wall" },
                  { shape: "cylindrical" as const, label: "Round column" },
                  { shape: "l-shape" as const, label: "Corner (90°)" },
                  { shape: "custom" as const, label: "Custom shape" },
                ]).map((item) => (
                  <button
                    key={item.shape}
                    type="button"
                    onClick={() => onStartPlanMode?.(item.shape)}
                    className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] hover:border-[var(--accent)] p-2 flex flex-col items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ShapeDiagramSvg shape={item.shape} variant="dark" compact />
                    <span className="text-[13px] font-sans text-[var(--text)] leading-tight">
                      {item.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-center gap-3 text-[13px] text-[var(--text-2)] font-sans">
              <span className="flex items-center gap-1">
                <ImageIcon className="size-3.5" strokeWidth={1.5} /> JPG / PNG / WebP
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Film className="size-3.5" strokeWidth={1.5} /> MP4 / WebM
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Responsive WebGL2 Renderer + Transparent Konva Handles/UI Overlay */}
      {photo && contained && (
        <div
          className={`relative border border-[var(--edge)] rounded-[6px] overflow-hidden ${
            isReferenceScaleMode ? "cursor-crosshair" : ""
          }`}
          style={{
            width: contained.width,
            height: contained.height,
            touchAction: "none",
          }}
        >
          {!useWebGL2 && (
            <div
              data-testid="webgl-fallback-notice"
              className="absolute top-2 left-2 z-20 px-2.5 py-1 rounded-[4px] bg-[#181B20]/90 border border-[#F0A03C]/50 text-[12px] text-[#ECE9E3] pointer-events-none"
            >
              WebGL2 unavailable — using 2D canvas fallback mode.
            </div>
          )}
          {useWebGL2 && (
            <canvas
              ref={glCanvasRef}
              data-ledview-webgl="true"
              width={backingSize.width}
              height={backingSize.height}
              style={{
                width: viewTransform.viewportW,
                height: viewTransform.viewportH,
              }}
              className="absolute inset-0 pointer-events-none block"
            />
          )}
          <Stage
            ref={stageRef}
            width={viewTransform.viewportW}
            height={viewTransform.viewportH}
            x={viewTransform.panOffset.x}
            y={viewTransform.panOffset.y}
            scaleX={viewTransform.viewScale}
            scaleY={viewTransform.viewScale}
            draggable={!isReferenceScaleMode && !isOcclusionMode && !isLensCalibMode && (selectedId === null || isSpacePressed)}
            onWheel={handleWheel}
            onMouseDown={handleStageDeselect}
            onTouchStart={handleStageDeselect}
            onDragStart={(e) => {
              if (e.target === e.target.getStage()) {
                rendererRef.current?.setInteractionActive(true);
              }
            }}
            onDragMove={(e) => {
              if (useWebGL2 && e.target === e.target.getStage()) {
                rendererRef.current?.setViewportTransform(
                  viewTransform.viewScale,
                  { x: e.target.x(), y: e.target.y() },
                  viewTransform.viewportW,
                  viewTransform.viewportH
                );
              }
            }}
            onDblClick={() => {
              if (isOcclusionMode && occlusionDraft.length >= 3) {
                onOcclusionMaskComplete?.(occlusionDraft);
                setOcclusionDraft([]);
                setOcclusionHover(null);
              }
            }}
            onMouseMove={(e) => {
              if (isReferenceScaleMode && refStart) {
                const pt = getPhotoCoordsFromStage(e.target.getStage());
                if (pt) setRefHover(pt);
              } else if (isOcclusionMode && occlusionDraft.length > 0) {
                const pt = getPhotoCoordsFromStage(e.target.getStage());
                if (pt) setOcclusionHover(pt);
              } else if (isLensCalibMode && lensPoints.length % 2 === 1) {
                const pt = getPhotoCoordsFromStage(e.target.getStage());
                if (pt) setLensHover(pt);
              }
            }}
            onClick={(e) => {
              if (!isReferenceScaleMode && !isOcclusionMode && !isLensCalibMode) handleStageDeselect(e);
            }}
            onTap={(e) => {
              if (!isReferenceScaleMode && !isOcclusionMode && !isLensCalibMode) handleStageDeselect(e);
            }}
            onDragEnd={(e) => {
              rendererRef.current?.setInteractionActive(false);
              if (e.target === e.target.getStage()) {
                setPanOffset({ x: e.target.x(), y: e.target.y() });
              }
            }}
          >
            {/* Background Layer (Canvas 2D fallback only when WebGL2 is disabled/unsupported) */}
            {!useWebGL2 && (
              <PhotoLayer
                ref={photoLayerRef}
                image={photo.element}
                width={photo.width}
                height={photo.height}
              />
            )}

            {/* Interactive LED Handles & UI Overlay Layer */}
            <Layer
              ref={layerRef}
              id="led-screens-layer"
            >
              {screens.map((screen) => (
                <LedScreen
                  key={screen.id}
                  config={screen}
                  isSelected={selectedId === screen.id}
                  onSelect={() => onSelectId(screen.id)}
                  onCornerChange={(key, point) => onCornerChange(screen.id, key, point)}
                  onCornersChange={onCornersChange ? (corners) => onCornersChange(screen.id, corners) : undefined}
                  onMove={(dx, dy) => onMoveScreen(screen.id, dx, dy)}
                  onRotate={(delta) => onRotateScreen?.(screen.id, delta)}
                  onScale={(factor) => onScaleScreen?.(screen.id, factor)}
                  onUpdateCurveIntensity={(intensity) => onUpdateCurveIntensity?.(screen.id, intensity)}
                  transformMode={transformMode}
                  photoWidth={photo.width}
                  photoHeight={photo.height}
                  viewTransform={viewTransform}
                  isStagePanning={isSpacePressed}
                  webglActive={useWebGL2}
                  onLiveGeometryChange={(liveGeom) => {
                    rendererRef.current?.setInteractionActive(true);
                    rendererRef.current?.setLiveGeometry(screen.id, liveGeom);
                  }}
                  onLiveGeometryEnd={() => {
                    rendererRef.current?.setInteractionActive(false);
                    rendererRef.current?.clearLiveGeometry(screen.id);
                  }}
                />
              ))}
            </Layer>

            {/* Reference Scale Ruler Overlay Layer */}
            {isReferenceScaleMode && refStart && refHover && (
              <Layer listening={false}>
                <Line
                  points={[refStart.x, refStart.y, refHover.x, refHover.y]}
                  stroke="var(--accent)"
                  strokeWidth={3 / (contained.scale * zoomLevel)}
                  dash={[8 / (contained.scale * zoomLevel), 4 / (contained.scale * zoomLevel)]}
                />
                <Circle
                  x={refStart.x}
                  y={refStart.y}
                  radius={5 / (contained.scale * zoomLevel)}
                  fill="var(--accent)"
                />
                <Circle
                  x={refHover.x}
                  y={refHover.y}
                  radius={5 / (contained.scale * zoomLevel)}
                  fill="var(--accent)"
                />
                <Text
                  x={(refStart.x + refHover.x) / 2}
                  y={(refStart.y + refHover.y) / 2 - 18 / (contained.scale * zoomLevel)}
                  text={`${Math.round(Math.hypot(refHover.x - refStart.x, refHover.y - refStart.y))} px`}
                  fontSize={12 / (contained.scale * zoomLevel)}
                  fontFamily="monospace"
                  fontStyle="bold"
                  fill="var(--accent)"
                />
              </Layer>
            )}

            {/* Occlusion Mask Drawing & Existing Masks Overlay */}
            {isOcclusionMode && (
              <Layer listening={false}>
                {selectedId &&
                  screens
                    .find((s) => s.id === selectedId)
                    ?.occlusionMasks?.map((m) => (
                      <Line
                        key={m.id}
                        points={m.points.flatMap((p) => [p.x, p.y])}
                        closed={true}
                        fill="rgba(255, 106, 43, 0.16)"
                        stroke="var(--accent)"
                        strokeWidth={1.5 / (contained.scale * zoomLevel)}
                        dash={[5 / (contained.scale * zoomLevel), 3 / (contained.scale * zoomLevel)]}
                      />
                    ))}
                {occlusionDraft.length > 0 && (
                  <>
                    <Line
                      points={[
                        ...occlusionDraft.flatMap((p) => [p.x, p.y]),
                        ...(occlusionHover ? [occlusionHover.x, occlusionHover.y] : []),
                      ]}
                      closed={false}
                      stroke="var(--accent)"
                      strokeWidth={2 / (contained.scale * zoomLevel)}
                      dash={[6 / (contained.scale * zoomLevel), 4 / (contained.scale * zoomLevel)]}
                    />
                    {occlusionDraft.map((pt, idx) => (
                      <Circle
                        key={idx}
                        x={pt.x}
                        y={pt.y}
                        radius={(idx === 0 ? 6 : 4) / (contained.scale * zoomLevel)}
                        fill={idx === 0 ? "var(--accent)" : "var(--accent)"}
                        stroke="var(--bg)"
                        strokeWidth={1 / (contained.scale * zoomLevel)}
                      />
                    ))}
                  </>
                )}
              </Layer>
            )}

            {/* Vanishing Lines Lens Calibration Overlay (Step A3) */}
            {isLensCalibMode && (
              <Layer listening={false}>
                {[0, 2, 4, 6].map((startIdx) => {
                  const p1 = lensPoints[startIdx];
                  const p2 = lensPoints[startIdx + 1] ?? (lensPoints.length - 1 === startIdx ? lensHover : null);
                  if (!p1 || !p2) return null;
                  const color = startIdx < 4 ? "var(--accent)" : "var(--accent)";
                  return (
                    <Line
                      key={startIdx}
                      points={[p1.x, p1.y, p2.x, p2.y]}
                      stroke={color}
                      strokeWidth={2.5 / (contained.scale * zoomLevel)}
                    />
                  );
                })}
                {lensPoints.map((pt, idx) => (
                  <Circle
                    key={idx}
                    x={pt.x}
                    y={pt.y}
                    radius={4.5 / (contained.scale * zoomLevel)}
                    fill={idx < 4 ? "var(--accent)" : "var(--accent)"}
                    stroke="var(--bg)"
                    strokeWidth={1 / (contained.scale * zoomLevel)}
                  />
                ))}
              </Layer>
            )}
          </Stage>

          {isLensCalibMode && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-[var(--panel)] border border-[var(--accent)] px-3 py-1.5 rounded-[6px] text-[13px] font-sans text-[var(--text)]">
              <span className="text-[var(--accent)] font-semibold">Improve photo accuracy</span>
              <span className="text-[var(--text-2)]">
                {lensPoints.length < 4
                  ? `Draw 2 parallel edges Pair A (${Math.floor(lensPoints.length / 2)}/2)`
                  : `Draw 2 perpendicular edges Pair B (${Math.floor((lensPoints.length - 4) / 2)}/2)`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setLensPoints([]);
                  setLensHover(null);
                  onCancelLensCalib?.();
                }}
                className="min-h-[40px] px-3 rounded-[6px] bg-[var(--raised)] border border-[var(--edge)] text-[var(--text)]"
              >
                Cancel
              </button>
            </div>
          )}

          {isOcclusionMode && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-[var(--panel)] border border-[var(--accent)] px-3 py-1.5 rounded-[6px] text-[13px] font-sans text-[var(--text)]">
              <span className="text-[var(--accent)] font-semibold">Hide behind objects</span>
              <span className="text-[var(--text-2)]">
                {occlusionDraft.length} pts · Click to trace object, then click Finish
              </span>
              {occlusionDraft.length >= 3 && (
                <button
                  type="button"
                  onClick={() => {
                    onOcclusionMaskComplete?.(occlusionDraft);
                    setOcclusionDraft([]);
                    setOcclusionHover(null);
                  }}
                  className="min-h-[40px] px-3 rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] font-semibold"
                >
                  Finish
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOcclusionDraft([]);
                  setOcclusionHover(null);
                  onCancelOcclusionMode?.();
                }}
                className="min-h-[40px] px-3 rounded-[6px] bg-[var(--raised)] border border-[var(--edge)] text-[var(--text)]"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      {/* "Find my screen" arrow pill when the active screen sits outside the current zoomed/panned viewport */}
      {photo && contained && selectedId && (() => {
        const activeScreen = screens.find((s) => s.id === selectedId);
        if (!activeScreen) return null;
        const b = getGeometryBounds(activeScreen.geometry);
        const tlStage = photoToStagePx({ x: b.minX, y: b.minY }, viewTransform);
        const brStage = photoToStagePx({ x: b.maxX, y: b.maxY }, viewTransform);
        const outsideViewport =
          brStage.x < 16 ||
          tlStage.x > viewTransform.viewportW - 16 ||
          brStage.y < 16 ||
          tlStage.y > viewTransform.viewportH - 16;
        if (!outsideViewport) return null;
        return (
          <button
            type="button"
            data-testid="find-my-screen-btn"
            onClick={() => {
              setZoomLevel(1.0);
              setPanOffset({ x: 0, y: 0 });
            }}
            className="absolute bottom-4 right-4 z-30 min-h-[40px] px-3.5 rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] text-[13px] font-semibold flex items-center gap-1.5 shadow-md cursor-pointer"
          >
            <ArrowUpRight className="size-4" strokeWidth={1.75} />
            <span>Find my screen</span>
          </button>
        );
      })()}
      </div>
    </section>
  );
};
