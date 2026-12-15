"use client";

import { useState, useCallback, useEffect, useRef, startTransition } from "react";
import type {
  MediaAsset,
  LedScreenConfig,
  CornerPoints,
  CornerKey,
  Point,
  ScreenShapeType,
  AnyCornerKey,
  LShapeCornerKey,
  PhysicalCabinetSpec,
  TransformMode,
  CurveMode,
  LedViewProject,
} from "@/types/editor";
import {
  buildProjectDocument,
  downloadProjectFile,
  parseProjectFile,
  saveProjectToLocalStorage,
  loadProjectFromLocalStorage,
  deserializeMediaAsset,
  deserializeScreenConfig,
} from "@/lib/project/projectStorage";
import {
  deleteSavedProject,
  listSavedProjects,
  putSavedProject,
  renameSavedProject,
  type SavedProjectRecord,
} from "@/lib/storage/projectHistoryStore";
import {
  createDefaultCorners,
  translateCorners,
  createQuadGeometry,
  getScreenCorners,
  convertScreenGeometry,
  translateLShapePoints,
  getGeometryBounds,
  scaleGeometry,
  scaleGeometryAxes,
  rotateGeometry,
  addPointToCustomPolygon,
  removePointFromCustomPolygon,
  createTrianglePreset,
  createQuadPreset,
  createChevronPreset,
  createHexagonPreset,
} from "@/lib/perspective";
import { logTimingEvent } from "@/lib/analytics/timingEvents";
import { readFocalLength35mm } from "@/lib/camera/intrinsics";
import {
  decodeImageBitmapInWorker,
  computeContentTargetDim,
  MAX_INTERACTIVE_TEXTURE_DIM,
} from "@/lib/render/worker/mediaWorkerClient";
import { markContentStage } from "@/lib/perf/contentMarks";
import { putMediaBlob, deleteMediaBlob } from "@/lib/storage/mediaStore";
import {
  isConvexQuad,
  clampHandleToPhotoMargin,
  clampPhysicalSpecToMinCabinet,
  fitGeometryHandlesInsidePhoto,
  guardGeometryInPhoto,
} from "@/lib/geometry/guards";
import { loadCatalog, getProductById } from "@/lib/hardware/catalog";
import { matchColumnCornersToRatio } from "@/lib/geometry/columnMath";

/**
 * Creates and loads an HTMLImageElement / ImageBitmap or HTMLVideoElement from a user File.
 * Uses dedicated Web Worker + `createImageBitmap` (<= 2560px on long side) for interactive speed.
 */
async function loadMediaAsset(
  file: File,
  options?: { maxDim?: number; skipExif?: boolean }
): Promise<MediaAsset> {
  const isVideo =
    file.type.startsWith("video/") ||
    /\.(mp4|webm|mov|m4v)$/i.test(file.name);
  const isGif = file.type === "image/gif" || /\.gif$/i.test(file.name);
  const id = `media-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const objectUrl = URL.createObjectURL(file);
  const stubFile = new File([], file.name, { type: file.type || "application/octet-stream" });

  // Persist raw original blob in IndexedDB for native exports & autosave recovery
  void putMediaBlob(id, file, file.name);

  if (isVideo) {
    return new Promise((resolve, reject) => {
      const video = document.createElement("video");
      video.src = objectUrl;
      video.crossOrigin = "anonymous";
      video.preload = "auto";
      video.muted = true;
      video.loop = true;
      video.autoplay = true;
      video.playsInline = true;
      video.setAttribute("muted", "");
      video.setAttribute("playsinline", "");
      video.setAttribute("webkit-playsinline", "");
      video.setAttribute("aria-hidden", "true");
      video.style.cssText =
        "position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.001;pointer-events:none;z-index:-1;";
      if (typeof document !== "undefined" && document.body) {
        document.body.appendChild(video);
      }

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        const width = video.videoWidth || 1920;
        const height = video.videoHeight || 1080;
        video
          .play()
          .catch((err) => console.warn("Video autoplay prevented:", err));

        resolve({
          id,
          type: "video",
          file: stubFile,
          url: objectUrl,
          name: file.name,
          width,
          height,
          aspectRatio: width / height,
          element: video,
          isPlaying: true,
        });
      };

      video.onloadeddata = finish;
      video.onloadedmetadata = () => {
        if (video.readyState >= 2) finish();
      };

      video.onerror = () => {
        if (settled) return;
        settled = true;
        video.remove();
        URL.revokeObjectURL(objectUrl);
        void deleteMediaBlob(id);
        reject(new Error("Failed to load video file."));
      };
    });
  }

  const maxDim = options?.maxDim ?? MAX_INTERACTIVE_TEXTURE_DIM;
  const exifPromise = options?.skipExif
    ? Promise.resolve({ focal35mm: 26, lensSource: "assumed" as const })
    : readFocalLength35mm(file);

  if (!isGif) {
    const [decoded, exif] = await Promise.all([
      decodeImageBitmapInWorker(file, maxDim),
      exifPromise,
    ]);

    if (decoded) {
      return {
        id,
        type: "image",
        file: stubFile,
        url: objectUrl,
        name: file.name,
        width: decoded.width,
        height: decoded.height,
        aspectRatio: decoded.width / Math.max(1, decoded.height),
        element: decoded.bitmap as unknown as HTMLImageElement,
        previewBitmap: decoded.bitmap,
        focal35mm: exif.focal35mm,
        lensSource: exif.lensSource,
      };
    }
  }

  const exif = await exifPromise;
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      resolve({
        id,
        type: "image",
        file: stubFile,
        url: objectUrl,
        name: file.name,
        width,
        height,
        aspectRatio: width / height,
        element: img,
        focal35mm: exif.focal35mm,
        lensSource: exif.lensSource,
      });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      void deleteMediaBlob(id);
      reject(new Error("Failed to load image file."));
    };

    img.src = objectUrl;
  });
}

function cleanUpMediaAsset(asset: MediaAsset | null) {
  if (!asset) return;
  if (asset.type === "video") {
    const video = asset.element as HTMLVideoElement;
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
  }
  if (asset.previewBitmap) {
    try {
      asset.previewBitmap.close();
    } catch {
      // already closed
    }
  }
  if (asset.url) {
    URL.revokeObjectURL(asset.url);
  }
}

export function useEditor() {
  const [background, setBackground] = useState<MediaAsset | null>(null);
  const [isPlanMode, setIsPlanMode] = useState<boolean>(false);
  const [screens, setScreensRaw] = useState<LedScreenConfig[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<{ fileName: string; stage: string; pct: number } | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; canUndo?: boolean } | null>(null);

  // 50-step Undo / Redo history stack for screens
  const historyPastRef = useRef<LedScreenConfig[][]>([]);
  const historyFutureRef = useRef<LedScreenConfig[][]>([]);
  const [historyCounts, setHistoryCounts] = useState<{ past: number; future: number }>({
    past: 0,
    future: 0,
  });

  const setScreens = useCallback(
    (updater: LedScreenConfig[] | ((prev: LedScreenConfig[]) => LedScreenConfig[])) => {
      setScreensRaw((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater;
        if (next !== prev) {
          historyPastRef.current = [...historyPastRef.current.slice(-49), prev];
          historyFutureRef.current = [];
          markContentStage("undo_snapshot");
          setHistoryCounts({
            past: historyPastRef.current.length,
            future: 0,
          });
        }
        return next;
      });
    },
    []
  );

  const undo = useCallback(() => {
    const past = historyPastRef.current;
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    historyPastRef.current = past.slice(0, -1);
    setScreensRaw((current) => {
      historyFutureRef.current = [current, ...historyFutureRef.current].slice(0, 50);
      setHistoryCounts({
        past: historyPastRef.current.length,
        future: historyFutureRef.current.length,
      });
      return previous;
    });
  }, []);

  const redo = useCallback(() => {
    const future = historyFutureRef.current;
    if (future.length === 0) return;
    const next = future[0];
    historyFutureRef.current = future.slice(1);
    setScreensRaw((current) => {
      historyPastRef.current = [...historyPastRef.current.slice(-49), current];
      setHistoryCounts({
        past: historyPastRef.current.length,
        future: historyFutureRef.current.length,
      });
      return next;
    });
  }, []);

  // Track media assets for cleanup
  const backgroundRef = useRef<MediaAsset | null>(null);
  backgroundRef.current = background;

  const screensRef = useRef<LedScreenConfig[]>([]);
  screensRef.current = screens;

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanUpMediaAsset(backgroundRef.current);
      screensRef.current.forEach((screen) => {
        cleanUpMediaAsset(screen.content);
      });
    };
  }, []);

  // Compute if any video is active (for continuous 60fps canvas redraw loop)
  const hasActiveVideo =
    background?.type === "video" ||
    screens.some((s) => s.content?.type === "video" && s.visible);

  const [transformMode, setTransformMode] = useState<TransformMode>("move");

  // Add a new LED screen centered safely in viewport / photo, chord ~35% of photo width
  const addLedScreen = useCallback(
    (shapeType: ScreenShapeType = "flat", viewportCenterPhoto?: Point) => {
      const bgWidth = background ? background.width : 1280;
      const bgHeight = background ? background.height : 720;

      const defaultProduct = getProductById(loadCatalog(), "typical-indoor-p195");
      const defCols = Math.max(1, Math.round(4000 / defaultProduct.cabinetMm.w));
      const defRows = Math.max(1, Math.round(2250 / defaultProduct.cabinetMm.h));
      const productAspect =
        shapeType === "cylindrical"
          ? ((defCols * defaultProduct.cabinetMm.w) / Math.PI) /
            Math.max(1, defRows * defaultProduct.cabinetMm.h)
          : (defCols * defaultProduct.cabinetMm.w) /
            Math.max(1, defRows * defaultProduct.cabinetMm.h);

      const screenWidth =
        shapeType === "cylindrical"
          ? Math.max(40, Math.round(Math.round(bgHeight * 0.45) * productAspect))
          : Math.round(bgWidth * 0.35);
      const screenHeight =
        shapeType === "cylindrical"
          ? Math.round(bgHeight * 0.45)
          : Math.max(40, Math.round(screenWidth / productAspect));

      const count = screens.length;
      const staggerX = (count % 5) * 32 - (count > 0 ? 0 : 0);
      const staggerY = (count % 5) * 24 - (count > 0 ? 0 : 0);
      const baseCx = viewportCenterPhoto
        ? Math.max(screenWidth / 2 + 16, Math.min(bgWidth - screenWidth / 2 - 16, viewportCenterPhoto.x))
        : Math.round(bgWidth / 2);
      const baseCy = viewportCenterPhoto
        ? Math.max(screenHeight / 2 + 16, Math.min(bgHeight - screenHeight / 2 - 16, viewportCenterPhoto.y))
        : Math.round(bgHeight / 2);
      const centerX = Math.round(baseCx + staggerX);
      const centerY = Math.round(baseCy + staggerY);

      const newId = `screen-${Date.now()}`;
      const defaultCorners = createDefaultCorners(centerX, centerY, screenWidth, screenHeight);
      const baseGeom = createQuadGeometry(defaultCorners);
      const converted = shapeType === "flat" ? baseGeom : convertScreenGeometry(baseGeom, shapeType);
      const initialGeom = fitGeometryHandlesInsidePhoto(converted, bgWidth, bgHeight, 0.04);

    const shapeNames: Record<ScreenShapeType, string> = {
      flat: "Standard Screen",
      curved: "Curved Screen",
      cylindrical: "Column Display",
      "l-shape": "L-Corner Screen",
      custom: "Custom Screen",
      quadrilateral: "Standard Screen",
    };

    const newScreen: LedScreenConfig = {
      id: newId,
      name: `${shapeNames[shapeType] || "LED Screen"} ${screens.length + 1}`,
      geometry: initialGeom,
      brightness: 100,
      blackLevel: 18,
      rotation: 0,
      tilt: 0,
      glow: 15,
      pitchMm: 1.9531,
      physicalSpec: {
        widthMm: 4000,
        heightMm: 2250,
        pitchMm: 1.9531,
      },
      productId: "typical-indoor-p195",
      showCabinetGrid: true,
      lightingEnv: "indoor_windows",
      scaleBadge: "Scale: not set",
      scaleSource: "none",
      occlusionMasks: [],
      visible: true,
      opacity: 0.9,
      content: null,
    };

    if (screens.length === 0) {
      logTimingEvent("first_screen_placed");
    }
    if (!background) {
      setIsPlanMode(true);
    }

    setScreens((prev) => [...prev, newScreen]);
    setSelectedId(newId);
  }, [background, screens.length, setScreens]);

  const startPlanMode = useCallback(
    (shapeType: ScreenShapeType = "flat") => {
      setError(null);
      setIsPlanMode(true);
      if (screens.length === 0) {
        addLedScreen(shapeType);
      } else if (selectedId) {
        setScreens((prev) =>
          prev.map((s) =>
            s.id === selectedId ? { ...s, geometry: convertScreenGeometry(s.geometry, shapeType) } : s
          )
        );
      }
    },
    [addLedScreen, screens.length, selectedId, setScreens]
  );

  const exitPlanMode = useCallback(() => {
    setIsPlanMode(false);
  }, []);

  // Rotate screen around its geometric center (supports all 5 models)
  const rotateScreen = useCallback((id: string, deltaAngle: number) => {
    setScreens((prev) =>
      prev.map((screen) => {
        if (screen.id !== id) return screen;
        let newGeom = rotateGeometry(screen.geometry, deltaAngle);
        const bg = backgroundRef.current;
        if (bg) {
          const guarded = guardGeometryInPhoto(newGeom, bg.width, bg.height);
          newGeom = guarded.geometry;
        }
        return {
          ...screen,
          geometry: newGeom,
          rotation: (((screen.rotation ?? 0) + deltaAngle) % 360 + 360) % 360,
        };
      })
    );
  }, [setScreens]);

  // Scale screen uniformly around its center (supports all 5 models)
  const scaleScreen = useCallback((id: string, factor: number) => {
    setScreens((prev) =>
      prev.map((screen) => {
        if (screen.id !== id) return screen;
        let newGeom = scaleGeometry(screen.geometry, factor);
        const bg = backgroundRef.current;
        if (bg) {
          const guarded = guardGeometryInPhoto(newGeom, bg.width, bg.height);
          newGeom = guarded.geometry;
        }
        const currentSpec = screen.physicalSpec || {
          widthMm: 4000,
          heightMm: 2250,
          pitchMm: screen.pitchMm || 2.5,
        };
        const newWidthMm = Math.max(100, Math.round(currentSpec.widthMm * factor));
        const newHeightMm = Math.max(100, Math.round(currentSpec.heightMm * factor));
        return {
          ...screen,
          geometry: newGeom,
          physicalSpec: {
            ...currentSpec,
            widthMm: newWidthMm,
            heightMm: newHeightMm,
          },
        };
      })
    );
  }, [setScreens]);

  const removeLedScreen = useCallback((id: string) => {
    setScreens((prev) => {
      const target = prev.find((s) => s.id === id);
      if (target?.content) {
        cleanUpMediaAsset(target.content);
      }
      return prev.filter((s) => s.id !== id);
    });
    setSelectedId((curr) => (curr === id ? null : curr));
  }, [setScreens]);

  // Change shape type (Flat, Curved, Cylindrical, L-Shape, Custom)
  const changeScreenShape = useCallback((id: string, newShape: ScreenShapeType) => {
    setScreens((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        let nextGeom = convertScreenGeometry(s.geometry, newShape);
        if (nextGeom.type === "cylindrical") {
          const diamMm = (s.physicalSpec?.widthMm ?? 4000) / Math.PI;
          const heightMm = s.physicalSpec?.heightMm ?? 2250;
          nextGeom = {
            ...nextGeom,
            corners: matchColumnCornersToRatio(nextGeom.corners, diamMm, heightMm, true),
          };
        }
        const bg = backgroundRef.current;
        if (bg) {
          const guarded = guardGeometryInPhoto(nextGeom, bg.width, bg.height);
          nextGeom = guarded.geometry;
        }
        return {
          ...s,
          geometry: nextGeom,
        };
      })
    );
  }, [setScreens]);

  // Update curve intensity and mode for Curved and Cylindrical shapes
  const updateCurveIntensity = useCallback((id: string, intensity: number, mode?: CurveMode) => {
    setScreens((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        if (s.geometry.type === "curved") {
          return {
            ...s,
            geometry: {
              ...s.geometry,
              curveIntensity: intensity,
              curveMode: mode !== undefined ? mode : s.geometry.curveMode,
            },
          };
        }
        if (s.geometry.type === "cylindrical") {
          return {
            ...s,
            geometry: {
              ...s.geometry,
              curveIntensity: intensity,
            },
          };
        }
        return s;
      })
    );
  }, [setScreens]);

  // Add point to Custom polygon geometry
  const addCustomPoint = useCallback((id: string) => {
    setScreens((prev) =>
      prev.map((s) => {
        if (s.id !== id || s.geometry.type !== "custom") return s;
        const pts = s.geometry.points && s.geometry.points.length > 0
          ? s.geometry.points
          : s.geometry.corners
          ? [
              s.geometry.corners.topLeft,
              s.geometry.corners.topRight,
              s.geometry.corners.bottomRight,
              s.geometry.corners.bottomLeft,
            ]
          : [];
        return {
          ...s,
          geometry: {
            type: "custom",
            points: addPointToCustomPolygon(pts),
          },
        };
      })
    );
  }, [setScreens]);

  // Remove point from Custom polygon geometry (min 3)
  const removeCustomPoint = useCallback((id: string) => {
    setScreens((prev) =>
      prev.map((s) => {
        if (s.id !== id || s.geometry.type !== "custom") return s;
        const pts = s.geometry.points || [];
        if (pts.length <= 3) return s;
        return {
          ...s,
          geometry: {
            type: "custom",
            points: removePointFromCustomPolygon(pts),
          },
        };
      })
    );
  }, [setScreens]);

  // Apply quick shape preset to Custom polygon geometry
  const applyCustomPreset = useCallback(
    (id: string, preset: "triangle" | "quad" | "chevron" | "hexagon") => {
      setScreens((prev) =>
        prev.map((s) => {
          if (s.id !== id) return s;
          const bounds = getGeometryBounds(s.geometry);
          let newPoints: Point[];
          switch (preset) {
            case "triangle":
              newPoints = createTrianglePreset(bounds);
              break;
            case "quad":
              newPoints = createQuadPreset(bounds);
              break;
            case "chevron":
              newPoints = createChevronPreset(bounds);
              break;
            case "hexagon":
              newPoints = createHexagonPreset(bounds);
              break;
          }
      return {
        ...s,
        geometry: {
          type: "custom",
          points: newPoints,
        },
      };
    })
  );
    },
    [setScreens]
  );

  const updateScreenCorners = useCallback((id: string, corners: CornerPoints) => {
    setScreens((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        if (s.geometry.type === "l-shape") {
          return s;
        }
        let nextGeom: typeof s.geometry = {
          ...s.geometry,
          corners,
        };
        const bg = backgroundRef.current;
        if (bg) {
          const guarded = guardGeometryInPhoto(nextGeom, bg.width, bg.height);
          nextGeom = guarded.geometry as typeof s.geometry;
          if (guarded.adjusted) {
            setNotice({ message: "Screen kept inside the photo frame.", canUndo: true });
          }
        }
        return {
          ...s,
          geometry: nextGeom,
        };
      })
    );
  }, [setScreens]);

  const updateSingleCorner = useCallback(
    (id: string, cornerKey: AnyCornerKey, point: Point) => {
      setScreens((prev) =>
        prev.map((s) => {
          if (s.id !== id) return s;
          const bg = backgroundRef.current;
          const boundedPoint = bg
            ? clampHandleToPhotoMargin(point, bg.width, bg.height, 0.1)
            : point;

          if (s.geometry.type === "l-shape") {
            const lKey = cornerKey as LShapeCornerKey;
            let nextGeom: typeof s.geometry = {
              ...s.geometry,
              points: {
                ...s.geometry.points,
                [lKey]: boundedPoint,
              },
            };
            if (bg) {
              const guarded = guardGeometryInPhoto(nextGeom, bg.width, bg.height);
              nextGeom = guarded.geometry as typeof s.geometry;
              if (guarded.adjusted) {
                setNotice({ message: "Screen kept inside the photo frame.", canUndo: true });
              }
            }
            return {
              ...s,
              geometry: nextGeom,
            };
          }

          if (s.geometry.type === "custom") {
            const currentPoints = s.geometry.points ? [...s.geometry.points] : [];
            const idx = typeof cornerKey === "string" && cornerKey.startsWith("custom-")
              ? parseInt(cornerKey.replace("custom-", ""), 10)
              : -1;
            if (idx >= 0 && idx < currentPoints.length) {
              currentPoints[idx] = boundedPoint;
              let nextGeom: typeof s.geometry = {
                type: "custom",
                points: currentPoints,
              };
              if (bg) {
                const guarded = guardGeometryInPhoto(nextGeom, bg.width, bg.height);
                nextGeom = guarded.geometry as typeof s.geometry;
                if (guarded.adjusted) {
                  setNotice({ message: "Screen kept inside the photo frame.", canUndo: true });
                }
              }
              return {
                ...s,
                geometry: nextGeom,
              };
            }
            return s;
          }

          const qKey = cornerKey as CornerKey;
          const currentCorners = getScreenCorners(s.geometry);
          const nextCorners = {
            ...currentCorners,
            [qKey]: boundedPoint,
          };
          if (
            (s.geometry.type === "curved" || s.geometry.type === "flat") &&
            !isConvexQuad(nextCorners)
          ) {
            return s;
          }
          let nextGeom: typeof s.geometry = {
            ...s.geometry,
            corners: nextCorners,
          };
          if (bg) {
            const guarded = guardGeometryInPhoto(nextGeom, bg.width, bg.height);
            nextGeom = guarded.geometry as typeof s.geometry;
            if (guarded.adjusted) {
              setNotice({ message: "Screen kept inside the photo frame.", canUndo: true });
            }
          }
          return {
            ...s,
            geometry: nextGeom,
          };
        })
      );
    },
    [setScreens]
  );

  const moveScreen = useCallback((id: string, dx: number, dy: number) => {
    setScreens((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const bg = backgroundRef.current;

        let nextGeom = s.geometry;
        if (s.geometry.type === "l-shape") {
          nextGeom = {
            ...s.geometry,
            points: translateLShapePoints(s.geometry.points, dx, dy),
          };
        } else if (s.geometry.type === "custom") {
          const currentPoints = s.geometry.points || [];
          nextGeom = {
            ...s.geometry,
            points: currentPoints.map((p) => ({
              x: Math.round(p.x + dx),
              y: Math.round(p.y + dy),
            })),
          };
        } else {
          const currentCorners = getScreenCorners(s.geometry);
          nextGeom = {
            ...s.geometry,
            corners: translateCorners(currentCorners, dx, dy),
          };
        }

        if (bg) {
          const guarded = guardGeometryInPhoto(nextGeom, bg.width, bg.height);
          nextGeom = guarded.geometry;
          if (guarded.adjusted) {
            setNotice({ message: "Screen moved back inside the site photo.", canUndo: true });
          }
        }
        return {
          ...s,
          geometry: nextGeom,
        };
      })
    );
  }, [setScreens]);

  const updateScreen = useCallback((id: string, partial: Partial<LedScreenConfig>) => {
    setScreens((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...partial } : s))
    );
  }, [setScreens]);

  const updatePhysicalSpec = useCallback(
    (id: string, spec: Partial<PhysicalCabinetSpec>) => {
      setScreens((prev) =>
        prev.map((s) => {
          if (s.id !== id) return s;
          const currentSpec = s.physicalSpec || {
            widthMm: 4000,
            heightMm: 2250,
            pitchMm: s.pitchMm || 2.5,
          };
          const product = getProductById(loadCatalog(), s.productId);
          const clamped = clampPhysicalSpecToMinCabinet(
            spec.widthMm ?? currentSpec.widthMm,
            spec.heightMm ?? currentSpec.heightMm,
            product.cabinetMm.w,
            product.cabinetMm.h
          );
          const targetWidth = clamped.widthMm;
          const targetHeight = clamped.heightMm;

          let newGeom = s.geometry;
          const widthChanged =
            spec.widthMm !== undefined && spec.widthMm !== currentSpec.widthMm;
          const heightChanged =
            spec.heightMm !== undefined && spec.heightMm !== currentSpec.heightMm;

          if (widthChanged || heightChanged) {
            const factorX = currentSpec.widthMm > 0 ? targetWidth / currentSpec.widthMm : 1;
            const factorY = currentSpec.heightMm > 0 ? targetHeight / currentSpec.heightMm : 1;

            if (Math.abs(factorX - 1) > 0.001 || Math.abs(factorY - 1) > 0.001) {
              if (s.geometry.type === "cylindrical") {
                const diamMm = targetWidth / Math.PI;
                const scaledH = scaleGeometryAxes(s.geometry, 1, factorY);
                if (scaledH.type === "cylindrical") {
                  newGeom = {
                    ...scaledH,
                    corners: matchColumnCornersToRatio(scaledH.corners, diamMm, targetHeight, false),
                  };
                } else {
                  newGeom = scaledH;
                }
              } else {
                newGeom = scaleGeometryAxes(s.geometry, factorX, factorY);
              }
              const bg = backgroundRef.current;
              if (bg) {
                newGeom = fitGeometryHandlesInsidePhoto(newGeom, bg.width, bg.height, 0.04);
              }
            }
          }

          return {
            ...s,
            pitchMm: spec.pitchMm ?? s.pitchMm,
            geometry: newGeom,
            physicalSpec: {
              ...currentSpec,
              ...spec,
              widthMm: targetWidth,
              heightMm: targetHeight,
            },
          };
        })
      );
    },
    [setScreens]
  );

  const resetScreenPerspective = useCallback((id: string) => {
    setScreens((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const bg = backgroundRef.current;
        const bgW = bg?.width ?? 1280;
        const bgH = bg?.height ?? 720;
        const prod = getProductById(loadCatalog(), s.productId);
        const wMm = s.physicalSpec?.widthMm ?? 4000;
        const hMm = s.physicalSpec?.heightMm ?? 2250;
        const cols = Math.max(1, Math.round(wMm / prod.cabinetMm.w));
        const rows = Math.max(1, Math.round(hMm / prod.cabinetMm.h));
        const aspect = (cols * prod.cabinetMm.w) / Math.max(1, rows * prod.cabinetMm.h);
        const resetW = Math.round(bgW * 0.35);
        const resetH = Math.max(40, Math.round(resetW / aspect));
        const cx = Math.round(bgW / 2);
        const cy = Math.round(bgH / 2);
        const defaultCorners = createDefaultCorners(cx, cy, resetW, resetH);
        const baseQuad = createQuadGeometry(defaultCorners);
        const shape = s.geometry.type === "quadrilateral" ? "flat" : s.geometry.type;
        const nextGeom = fitGeometryHandlesInsidePhoto(
          shape === "flat" ? baseQuad : convertScreenGeometry(baseQuad, shape),
          bgW,
          bgH,
          0.04
        );
        return {
          ...s,
          geometry: nextGeom,
        };
      })
    );
  }, [setScreens]);

  // Background Media Upload (Image or Video)
  const handleBackgroundUpload = useCallback(async (file: File): Promise<boolean> => {
    const isImage = file.type.startsWith("image/");
    const isVideo =
      file.type.startsWith("video/") ||
      /\.(mp4|webm|mov|m4v)$/i.test(file.name);

    if (!isImage && !isVideo) {
      setError("Please upload an image (JPG, PNG, WebP) or video (MP4, WebM, MOV).");
      return false;
    }

    setIsUploading(true);
    setError(null);

    try {
      const media = await loadMediaAsset(file);

      // Clean up previous background
      cleanUpMediaAsset(backgroundRef.current);
      setIsPlanMode(false);

      // Center existing screens or create initial screen
      setScreens((prev) => {
        if (prev.length > 0) {
          return prev.map((screen) => ({
            ...screen,
            geometry: fitGeometryHandlesInsidePhoto(screen.geometry, media.width, media.height, 0.08),
          }));
        }
        if (prev.length === 0) {
          const screenWidth = Math.round(media.width * 0.4);
          const screenHeight = Math.round(screenWidth * (9 / 16));
          const centerX = Math.round(media.width / 2);
          const centerY = Math.round(media.height / 2);
          const initialScreen: LedScreenConfig = {
            id: `screen-${Date.now()}`,
            name: "Main LED Screen",
            geometry: createQuadGeometry(
              createDefaultCorners(centerX, centerY, screenWidth, screenHeight)
            ),
            brightness: 100,
            blackLevel: 20,
            glow: 15,
            pitchMm: 2.5,
            physicalSpec: {
              widthMm: 4000,
              heightMm: 2250,
              pitchMm: 2.5,
            },
            visible: true,
            opacity: 0.9,
            content: null,
          };
          setSelectedId(initialScreen.id);
          return [initialScreen];
        }
        return prev;
      });

      setBackground(media);
      setIsUploading(false);
      return true;
    } catch {
      setIsUploading(false);
      setError("Failed to load background file. Please try another file.");
      return false;
    }
  }, [setScreens]);

  const removeBackground = useCallback(() => {
    cleanUpMediaAsset(backgroundRef.current);
    setBackground(null);
    setIsPlanMode(false);
    setSelectedId(null);
  }, []);

  // LED Screen Content Upload (Image or Video)
  const handleLedContentUpload = useCallback(
    async (screenId: string, file: File): Promise<boolean> => {
      const isImage =
        (file.type.startsWith("image/") && !file.type.includes("svg")) ||
        /\.(jpe?g|png|webp|gif)$/i.test(file.name);
      const isVideo =
        file.type.startsWith("video/") ||
        /\.(mp4|webm|mov|m4v)$/i.test(file.name);

      if (!isImage && !isVideo) {
        setError("Content must be an image (JPG, PNG, WebP, GIF) or video (MP4, WebM, MOV).");
        return false;
      }
      markContentStage("validation", file.name);

      setIsUploading(true);
      setUploadProgress({ fileName: file.name, stage: "Decoding media...", pct: 25 });
      setError(null);

      try {
        const targetScreen = screens.find((s) => s.id === screenId);
        let targetMaxDim = MAX_INTERACTIVE_TEXTURE_DIM;
        if (targetScreen && isImage) {
          const catalog = loadCatalog();
          const prod = getProductById(catalog, targetScreen.productId);
          const cols = Math.max(1, Math.round((targetScreen.physicalSpec?.widthMm ?? 4000) / prod.cabinetMm.w));
          const rows = Math.max(1, Math.round((targetScreen.physicalSpec?.heightMm ?? 2250) / prod.cabinetMm.h));
          targetMaxDim = computeContentTargetDim(cols * prod.cabinetPx.w, rows * prod.cabinetPx.h);
        }

        markContentStage("read_memory", String(file.size));
        const media = await loadMediaAsset(file, { maxDim: targetMaxDim, skipExif: true });

        markContentStage("state_update", media.id);
        setScreens((prev) =>
          prev.map((screen) => {
            if (screen.id !== screenId) return screen;
            // Clean previous content
            cleanUpMediaAsset(screen.content);
            return {
              ...screen,
              content: media,
            };
          })
        );

        startTransition(() => {
          setIsUploading(false);
          setUploadProgress(null);
        });
        return true;
      } catch {
        startTransition(() => {
          setIsUploading(false);
          setUploadProgress(null);
        });
        setError("Failed to load content file. Please try another file.");
        return false;
      }
    },
    [screens, setScreens]
  );

  const removeLedContent = useCallback((screenId: string) => {
    setScreens((prev) =>
      prev.map((screen) => {
        if (screen.id !== screenId) return screen;
        const oldId = screen.content?.id;
        cleanUpMediaAsset(screen.content);
        if (oldId) void deleteMediaBlob(oldId);
        return {
          ...screen,
          content: null,
        };
      })
    );
  }, [setScreens]);

  const exportAbortRef = useRef<AbortController | null>(null);
  const isAnimated = Boolean(
    background &&
      (background.type === "video" || screens.some((s) => s.visible && s.content?.type === "video"))
  );

  const cancelExport = useCallback(() => {
    exportAbortRef.current?.abort();
  }, []);

  // Production-grade smart export:
  // - If animated (video backdrop or screen video) -> exports high-quality MP4/WebM video
  // - If static (images only) or mode === "image" -> exports high-res PNG image
  const exportMockup = useCallback(
    async (
      mode: "auto" | "video" | "image" | "jpg" = "auto",
      videoOptions?: { resolution?: "1080p" | "4k"; fps?: 30 | 60 }
    ): Promise<boolean> => {
      if (!background) {
        setError("Cannot export: Please upload a site photo or video first.");
        return false;
      }
      if (screens.length === 0) {
        setError("Cannot export: Place at least one LED screen on the photo.");
        return false;
      }

      const abortController = new AbortController();
      exportAbortRef.current = abortController;

      try {
        setIsExporting(true);
        setExportProgress(0);
        setError(null);

        const { smartExportMockup } = await import("@/lib/export/exportEngine");
        await smartExportMockup(background, screens, {
          mode,
          resolution: videoOptions?.resolution,
          fps: videoOptions?.fps,
          signal: abortController.signal,
          onProgress: (percent) => setExportProgress(percent),
        });

        logTimingEvent("export_completed");
        return true;
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return false;
        }
        const msg = err instanceof Error ? err.message : "Failed to export mockup.";
        setError(msg);
        return false;
      } finally {
        exportAbortRef.current = null;
        setIsExporting(false);
        setExportProgress(0);
      }
    },
    [background, screens]
  );

  // Local Project Save & Load Engine (.ledview JSON + localStorage + IndexedDB History)
  const [hasAutosavedProject, setHasAutosavedProject] = useState<boolean>(false);
  const [projectHistory, setProjectHistory] = useState<SavedProjectRecord[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>(() => `proj-${Date.now()}`);
  const activeProjectIdRef = useRef<string>(activeProjectId);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);

  const refreshProjectHistory = useCallback(async () => {
    const rows = await listSavedProjects();
    startTransition(() => {
      setProjectHistory(rows);
    });
  }, []);

  // Check on mount if an autosaved scene or history exists
  useEffect(() => {
    const existing = loadProjectFromLocalStorage();
    if (existing && existing.screens && existing.screens.length > 0) {
      setHasAutosavedProject(true);
    }
    void refreshProjectHistory();
  }, [refreshProjectHistory]);

  const makeHistorySummary = useCallback((bg: MediaAsset | null, scs: LedScreenConfig[]) => {
    const first = scs[0];
    const dims = first?.physicalSpec
      ? `${first.physicalSpec.widthMm.toLocaleString("en-US")}×${first.physicalSpec.heightMm.toLocaleString("en-US")} mm`
      : null;
    const countLabel = `${scs.length} screen${scs.length === 1 ? "" : "s"}`;
    const parts = [countLabel];
    if (dims) parts.push(dims);
    if (bg) parts.push("Photo");
    else parts.push("Plan");
    return parts.join(" · ");
  }, []);

  const deriveProjectTitle = useCallback(
    (bg: MediaAsset | null, scs: LedScreenConfig[], existingTitle?: string) => {
      if (existingTitle && existingTitle !== "Autosaved Scene") return existingTitle;
      if (bg?.name) {
        return bg.name.replace(/\.[^.]+$/, "").slice(0, 48);
      }
      if (scs[0]?.physicalSpec) {
        const w = (scs[0].physicalSpec.widthMm / 1000).toFixed(1);
        const h = (scs[0].physicalSpec.heightMm / 1000).toFixed(1);
        return `LED Wall ${w}×${h} m`;
      }
      return "Untitled LED Project";
    },
    []
  );

  // Debounced autosave (1.5s) off critical frames via requestIdleCallback with metadataOnly
  useEffect(() => {
    if (!background && screens.length === 0) return;
    let idleHandle: number | null = null;
    const runAutosave = async () => {
      try {
        const existingRecord = projectHistory.find((p) => p.id === activeProjectIdRef.current);
        const title = deriveProjectTitle(background, screens, existingRecord?.name);
        const doc = await buildProjectDocument(background, screens, title, {
          metadataOnly: true,
        });
        saveProjectToLocalStorage(doc);
        const now = Date.now();
        await putSavedProject({
          id: activeProjectIdRef.current,
          name: title,
          updatedAt: now,
          screenCount: screens.length,
          summary: makeHistorySummary(background, screens),
          hasPhoto: Boolean(background),
          document: doc,
        });
        markContentStage("autosave");
        startTransition(() => {
          setHasAutosavedProject(true);
          setLastSavedAt(now);
        });
        void refreshProjectHistory();
      } catch {
        // Safe ignore
      }
    };
    const timer = setTimeout(() => {
      if (typeof window !== "undefined" && "requestIdleCallback" in window) {
        idleHandle = (window as unknown as { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(
          () => {
            void runAutosave();
          },
          { timeout: 1000 }
        );
      } else {
        void runAutosave();
      }
    }, 1500);
    return () => {
      clearTimeout(timer);
      if (idleHandle !== null && typeof window !== "undefined" && "cancelIdleCallback" in window) {
        (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(idleHandle);
      }
    };
  }, [background, screens, projectHistory, deriveProjectTitle, makeHistorySummary, refreshProjectHistory]);

  // Save current project to file and localStorage
  const saveProjectToFile = useCallback(
    async (name?: string): Promise<boolean> => {
      try {
        const projectName = name || `LedView-${new Date().toISOString().slice(0, 10)}`;
        const doc = await buildProjectDocument(background, screens, projectName);
        downloadProjectFile(doc);
        if (!saveProjectToLocalStorage(doc)) {
          const compactDoc = await buildProjectDocument(background, screens, projectName, {
            compactForStorage: true,
          });
          saveProjectToLocalStorage(compactDoc);
        }
        setHasAutosavedProject(true);
        return true;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to save project.";
        setError(msg);
        return false;
      }
    },
    [background, screens]
  );

  // Internal loader from parsed project document
  const loadProjectFromDoc = useCallback(
    async (doc: LedViewProject): Promise<boolean> => {
      try {
        setIsUploading(true);
        setError(null);

        // Clean existing media assets
        if (backgroundRef.current) cleanUpMediaAsset(backgroundRef.current);
        screensRef.current.forEach((s) => {
          if (s.content) cleanUpMediaAsset(s.content);
        });

        // Restore background
        const restoredBg = await deserializeMediaAsset(doc.background);
        setBackground(restoredBg);

        // Restore screens
        const restoredScreens: LedScreenConfig[] = await Promise.all(
          doc.screens.map(async (s) =>
            deserializeScreenConfig(s, await deserializeMediaAsset(s.content))
          )
        );

        setScreens(restoredScreens);
        if (restoredScreens.length > 0) {
          setSelectedId(restoredScreens[0].id);
        } else {
          setSelectedId(null);
        }

        saveProjectToLocalStorage(doc);
        setHasAutosavedProject(true);
        return true;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to restore project.";
        setError(msg);
        return false;
      } finally {
        setIsUploading(false);
      }
    },
    [setScreens]
  );

  // Load project from an uploaded .ledview or .json file
  const loadProjectFromFile = useCallback(
    async (file: File): Promise<boolean> => {
      try {
        const doc = await parseProjectFile(file);
        return await loadProjectFromDoc(doc);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to parse project file.";
        setError(msg);
        return false;
      }
    },
    [loadProjectFromDoc]
  );

  // 1-Click Restore from localStorage autosave
  const loadAutosavedProject = useCallback(async (): Promise<boolean> => {
    const doc = loadProjectFromLocalStorage();
    if (!doc) return false;
    return await loadProjectFromDoc(doc);
  }, [loadProjectFromDoc]);

  const loadProjectFromHistory = useCallback(
    async (record: SavedProjectRecord): Promise<boolean> => {
      activeProjectIdRef.current = record.id;
      setActiveProjectId(record.id);
      const ok = await loadProjectFromDoc(record.document);
      if (ok) setLastSavedAt(record.updatedAt);
      return ok;
    },
    [loadProjectFromDoc]
  );

  const deleteHistoryProject = useCallback(
    async (id: string): Promise<boolean> => {
      const ok = await deleteSavedProject(id);
      if (ok) {
        if (activeProjectIdRef.current === id) {
          const nextId = `proj-${Date.now()}`;
          activeProjectIdRef.current = nextId;
          setActiveProjectId(nextId);
        }
        await refreshProjectHistory();
      }
      return ok;
    },
    [refreshProjectHistory]
  );

  const renameHistoryProject = useCallback(
    async (id: string, name: string): Promise<boolean> => {
      const ok = await renameSavedProject(id, name);
      if (ok) await refreshProjectHistory();
      return ok;
    },
    [refreshProjectHistory]
  );

  const startNewProject = useCallback(() => {
    if (backgroundRef.current) cleanUpMediaAsset(backgroundRef.current);
    screensRef.current.forEach((s) => {
      if (s.content) cleanUpMediaAsset(s.content);
    });
    setBackground(null);
    setIsPlanMode(false);
    setScreens([]);
    setSelectedId(null);
    const nextId = `proj-${Date.now()}`;
    activeProjectIdRef.current = nextId;
    setActiveProjectId(nextId);
    setLastSavedAt(null);
  }, [setScreens]);

  const selectedScreen = screens.find((s) => s.id === selectedId) || null;

  const addOcclusionMask = useCallback(
    (id: string, points: Point[], featherPx: number = 1.5) => {
      if (points.length < 3) return;
      const clampedFeather = Math.max(0, Math.min(4, featherPx));
      const newMask = {
        id: `mask-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name: "Occlusion Mask",
        points: points.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
        featherPx: clampedFeather,
      };
      setScreens((prev) =>
        prev.map((s) =>
          s.id === id ? { ...s, occlusionMasks: [...(s.occlusionMasks ?? []), newMask] } : s
        )
      );
    },
    [setScreens]
  );

  const removeOcclusionMask = useCallback((id: string, maskId: string) => {
    setScreens((prev) =>
      prev.map((s) =>
        s.id === id
          ? { ...s, occlusionMasks: (s.occlusionMasks ?? []).filter((m) => m.id !== maskId) }
          : s
      )
    );
  }, [setScreens]);

  const updateOcclusionMaskFeather = useCallback((id: string, maskId: string, featherPx: number) => {
    const clampedFeather = Math.max(0, Math.min(4, featherPx));
    setScreens((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              occlusionMasks: (s.occlusionMasks ?? []).map((m) =>
                m.id === maskId ? { ...m, featherPx: clampedFeather } : m
              ),
            }
          : s
      )
    );
  }, [setScreens]);

  return {
    background,
    // Backward compatibility
    photo: background,
    isPlanMode,
    startPlanMode,
    exitPlanMode,
    screens,
    selectedId,
    selectedScreen,
    isUploading,
    uploadProgress,
    isExporting,
    exportProgress,
    isAnimated,
    error,
    notice,
    clearNotice: () => setNotice(null),
    hasActiveVideo,
    transformMode,
    setTransformMode,
    rotateScreen,
    scaleScreen,
    addLedScreen,
    removeLedScreen,
    changeScreenShape,
    updateCurveIntensity,
    addCustomPoint,
    removeCustomPoint,
    applyCustomPreset,
    updateScreenCorners,
    updateSingleCorner,
    moveScreen,
    updateScreen,
    updatePhysicalSpec,
    resetScreenPerspective,
    handleBackgroundUpload,
    handlePhotoUpload: handleBackgroundUpload,
    removeBackground,
    removePhoto: removeBackground,
    handleLedContentUpload,
    removeLedContent,
    setSelectedId,
    exportMockup,
    cancelExport,
    saveProjectToFile,
    loadProjectFromFile,
    loadAutosavedProject,
    hasAutosavedProject,
    projectHistory,
    activeProjectId,
    lastSavedAt,
    loadProjectFromHistory,
    deleteHistoryProject,
    renameHistoryProject,
    startNewProject,
    undo,
    redo,
    canUndo: historyCounts.past > 0,
    canRedo: historyCounts.future > 0,
    addOcclusionMask,
    removeOcclusionMask,
    updateOcclusionMaskFeather,
    clearError: () => setError(null),
  };
}
