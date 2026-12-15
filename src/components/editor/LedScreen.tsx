"use client";

import React, { useRef, useEffect, useCallback, useMemo } from "react";
import { Group, Line, Circle, Text, Rect, Shape, Arrow } from "react-konva";
import type Konva from "konva";
import type {
  LedScreenConfig,
  Point,
  CornerPoints,
  AnyCornerKey,
  ScreenGeometry,
  LShapeCornerPoints,
  ScreenShapeType,
  TransformMode,
} from "@/types/editor";
import {
  renderDeformableMesh,
  generateMeshForGeometry,
  getGeometryPolygonPoints,
  getGeometryBounds,
  getGeometryGridLines,
  getScreenCorners,
  getGeometryShapeType,
  translateCorners,
  translateLShapePoints,
} from "@/lib/perspective";
import type { MeshCameraContext } from "@/lib/geometry/meshEngine";
import { applyOcclusionMasks } from "@/lib/geometry/occlusion";
import {
  clampHandleToPhotoMargin,
  computeReliabilitySummary,
} from "@/lib/geometry/guards";
import { stageToPhotoPx, photoToStagePx, type ViewTransform } from "@/lib/camera/viewTransform";
import { loadCatalog, getProductById, type Product } from "@/lib/hardware/catalog";
import { computeLightingSimulation } from "@/lib/hardware/lighting";

interface LedScreenProps {
  config: LedScreenConfig;
  isSelected: boolean;
  onSelect: () => void;
  onCornerChange: (cornerKey: AnyCornerKey, point: Point) => void;
  onCornersChange?: (corners: CornerPoints) => void;
  onMove: (dx: number, dy: number) => void;
  onRotate?: (deltaAngle: number) => void;
  onScale?: (factor: number) => void;
  onUpdateCurveIntensity?: (intensity: number) => void;
  transformMode?: TransformMode;
  photoWidth: number;
  photoHeight: number;
  viewTransform?: ViewTransform;
  isStagePanning?: boolean;
  onCornerDragStart?: (cornerKey: AnyCornerKey, point: Point) => void;
  onCornerDragMove?: (cornerKey: AnyCornerKey, point: Point) => void;
  onCornerDragEnd?: () => void;
  webglActive?: boolean;
  onLiveGeometryChange?: (geometry: ScreenGeometry) => void;
  onLiveGeometryEnd?: () => void;
}

interface ActiveHandle {
  key: AnyCornerKey;
  label: string;
  pt: Point;
  offset: { x: number; y: number };
  isSpine?: boolean;
  isArc?: boolean;
}

const BADGE_WIDTH = 170;
const BADGE_HEIGHT = 24;

export const LedScreen: React.FC<LedScreenProps> = ({
  config,
  isSelected,
  onSelect,
  onCornerChange,
  onCornersChange,
  onMove,
  onRotate,
  onScale,
  transformMode = "move",
  photoWidth,
  photoHeight,
  viewTransform,
  isStagePanning = false,
  onCornerDragStart,
  onCornerDragMove,
  onCornerDragEnd,
  webglActive = false,
  onLiveGeometryChange,
  onLiveGeometryEnd,
}) => {
  const { geometry, content } = config;

  const groupRef = useRef<Konva.Group | null>(null);
  const lineRef = useRef<Konva.Line | null>(null);
  const badgeGroupRef = useRef<Konva.Group | null>(null);
  const gridLinesRef = useRef<(Konva.Line | null)[]>([]);

  const handleRefs = useRef<Record<string, Konva.Circle | null>>({});
  const badgeRefs = useRef<Record<string, Konva.Group | null>>({});

  // Compute active handles list based on current geometry
  const activeHandles = useMemo<ActiveHandle[]>(() => {
    if (geometry.type === "l-shape") {
      const p = geometry.points;
      return [
        { key: "topLeft", label: "TL", pt: p.topLeft, offset: { x: -18, y: -18 } },
        { key: "spineTop", label: "ST", pt: p.spineTop, offset: { x: -10, y: -20 }, isSpine: true },
        { key: "topRight", label: "TR", pt: p.topRight, offset: { x: 8, y: -18 } },
        { key: "bottomRight", label: "BR", pt: p.bottomRight, offset: { x: 8, y: 8 } },
        { key: "spineBottom", label: "SB", pt: p.spineBottom, offset: { x: -10, y: 12 }, isSpine: true },
        { key: "bottomLeft", label: "BL", pt: p.bottomLeft, offset: { x: -18, y: 8 } },
      ];
    }

    if (geometry.type === "custom") {
      const pts = geometry.points || (geometry.corners ? [
        geometry.corners.topLeft,
        geometry.corners.topRight,
        geometry.corners.bottomRight,
        geometry.corners.bottomLeft,
      ] : []);
      return pts.map((pt, idx) => ({
        key: `custom-${idx}`,
        label: `P${idx + 1}`,
        pt,
        offset: { x: -10, y: -18 },
      }));
    }

    // Curve uses 4 chord handles (TL, TR, BR, BL) defining the chord plane; arc depth is derived from radius
    const corners = getScreenCorners(geometry);
    return [
      { key: "topLeft", label: "TL", pt: corners.topLeft, offset: { x: -18, y: -18 } },
      { key: "topRight", label: "TR", pt: corners.topRight, offset: { x: 8, y: -18 } },
      { key: "bottomRight", label: "BR", pt: corners.bottomRight, offset: { x: 8, y: 8 } },
      { key: "bottomLeft", label: "BL", pt: corners.bottomLeft, offset: { x: -18, y: 8 } },
    ];
  }, [geometry]);

  // Resolve product & real cabinet grid dimensions (cols x rows)
  const activeProduct: Product = useMemo(() => {
    const catalog = loadCatalog();
    return getProductById(catalog, config.productId);
  }, [config.productId]);

  const gridCols = Math.max(
    1,
    Math.round((config.physicalSpec?.widthMm ?? 4000) / activeProduct.cabinetMm.w)
  );
  const gridRows = Math.max(
    1,
    Math.round((config.physicalSpec?.heightMm ?? 2250) / activeProduct.cabinetMm.h)
  );

  const camCtx: MeshCameraContext = useMemo(
    () => ({
      imageWidthPx: photoWidth,
      imageHeightPx: photoHeight,
      focal35mm: config.focal35mm,
      lensSource: config.lensSource,
      cabW: activeProduct.cabinetMm.w,
      cabH: activeProduct.cabinetMm.h,
    }),
    [
      photoWidth,
      photoHeight,
      config.focal35mm,
      config.lensSource,
      activeProduct.cabinetMm.w,
      activeProduct.cabinetMm.h,
    ]
  );

  // Spatial measurements (using exact cols/rows/camera context matching WebGL)
  const bounds = useMemo(
    () => getGeometryBounds(geometry, gridCols, gridRows, camCtx),
    [geometry, gridCols, gridRows, camCtx]
  );
  const initialPolygonPoints = useMemo(
    () => getGeometryPolygonPoints(geometry, gridCols, gridRows, camCtx),
    [geometry, gridCols, gridRows, camCtx]
  );
  const initialGridLines = useMemo(
    () => getGeometryGridLines(geometry, gridCols, gridRows, camCtx),
    [geometry, gridCols, gridRows, camCtx]
  );

  const reliability = useMemo(
    () => (isSelected ? computeReliabilitySummary(config, photoWidth, photoHeight) : null),
    [isSelected, config, photoWidth, photoHeight]
  );

  // Bottom badge initial position (directly under the screen)
  const initialBadgeX = Math.round(bounds.minX + bounds.width / 2 - BADGE_WIDTH / 2);
  const initialBadgeY = Math.round(bounds.maxY + 16);

  // Read current live positions of all active handle nodes
  const getCurrentHandleGeometry = useCallback((): ScreenGeometry => {
    if (geometry.type === "l-shape") {
      const livePoints: LShapeCornerPoints = { ...geometry.points };
      activeHandles.forEach(({ key }) => {
        const node = handleRefs.current[key];
        if (node) {
          (livePoints as unknown as Record<string, Point>)[key] = {
            x: Math.round(node.x()),
            y: Math.round(node.y()),
          };
        }
      });
      return {
        ...geometry,
        points: livePoints,
      };
    }

    if (geometry.type === "custom") {
      const livePoints = (geometry.points || (geometry.corners ? [
        geometry.corners.topLeft,
        geometry.corners.topRight,
        geometry.corners.bottomRight,
        geometry.corners.bottomLeft,
      ] : [])).map((p) => ({ ...p }));

      activeHandles.forEach(({ key }) => {
        const node = handleRefs.current[key];
        if (node && key.startsWith("custom-")) {
          const idx = parseInt(key.replace("custom-", ""), 10);
          if (idx >= 0 && idx < livePoints.length) {
            livePoints[idx] = {
              x: Math.round(node.x()),
              y: Math.round(node.y()),
            };
          }
        }
      });
      return {
        ...geometry,
        points: livePoints,
      };
    }

    const baseCorners = getScreenCorners(geometry);
    const liveCorners: CornerPoints = { ...baseCorners };
    activeHandles.forEach(({ key }) => {
      if (key === "arcTop" || key === "arcBottom") return;
      const node = handleRefs.current[key];
      if (node) {
        (liveCorners as unknown as Record<string, Point>)[key] = {
          x: Math.round(node.x()),
          y: Math.round(node.y()),
        };
      }
    });

    return {
      ...geometry,
      corners: liveCorners,
    };
  }, [geometry, activeHandles]);

  // High-performance direct canvas redraw during active corner dragging
  const updateVisualsFromHandles = useCallback(() => {
    const liveGeom = getCurrentHandleGeometry();
    const polygonPts = getGeometryPolygonPoints(liveGeom, gridCols, gridRows, camCtx);

    // Update main outline polygon / curved border
    if (lineRef.current) {
      lineRef.current.points(polygonPts);
    }

    // Update modular grid lines only when rendered in Konva
    const konvaDrawsGrid =
      (!webglActive && (config.showCabinetGrid ?? true)) ||
      (webglActive && isSelected && !config.showCabinetGrid);
    if (konvaDrawsGrid) {
      const gridLines = getGeometryGridLines(liveGeom, gridCols, gridRows, camCtx);
      gridLines.forEach((pts, idx) => {
        const lineNode = gridLinesRef.current[idx];
        if (lineNode) {
          lineNode.points(pts);
        }
      });
    }

    // Update bottom badge position directly under the display
    const liveBounds = getGeometryBounds(liveGeom, gridCols, gridRows, camCtx);
    if (badgeGroupRef.current) {
      badgeGroupRef.current.position({
        x: Math.round(liveBounds.minX + liveBounds.width / 2 - BADGE_WIDTH / 2),
        y: Math.round(liveBounds.maxY + 16),
      });
    }

    // Update corner label badges
    activeHandles.forEach(({ key, offset }) => {
      const badgeNode = badgeRefs.current[key];
      const handleNode = handleRefs.current[key];
      if (badgeNode && handleNode) {
        badgeNode.position({
          x: handleNode.x() + offset.x,
          y: handleNode.y() + offset.y,
        });
      }
    });

    // Request canvas frame redraw
    if (webglActive && onLiveGeometryChange) {
      onLiveGeometryChange(liveGeom);
    }
    groupRef.current?.getLayer()?.batchDraw();
  }, [getCurrentHandleGeometry, activeHandles, gridCols, gridRows, camCtx, webglActive, onLiveGeometryChange, config.showCabinetGrid, isSelected]);

  // Keep handle positions and badge in sync when state changes outside of drag
  useEffect(() => {
    activeHandles.forEach(({ key, pt }) => {
      const handleNode = handleRefs.current[key];
      if (handleNode) {
        handleNode.position(pt);
      }
    });
    if (badgeGroupRef.current) {
      badgeGroupRef.current.position({
        x: Math.round(bounds.minX + bounds.width / 2 - BADGE_WIDTH / 2),
        y: Math.round(bounds.maxY + 16),
      });
    }
    updateVisualsFromHandles();
  }, [activeHandles, bounds, updateVisualsFromHandles]);

  if (!config.visible) return null;

  // 1. Safe whole-screen drag boundary constraint in Stage coordinates keeping all handles inside visible photo
  const handleGroupDragBound = (pos: Konva.Vector2d): Konva.Vector2d => {
    const scale = viewTransform?.viewScale ?? 1;
    const pan = viewTransform?.panOffset ?? { x: 0, y: 0 };
    const localX = (pos.x - pan.x) / scale;
    const localY = (pos.y - pan.y) / scale;
    const minDx = -bounds.minX;
    const maxDx = Math.max(minDx, photoWidth - bounds.maxX);
    const minDy = -bounds.minY;
    const maxDy = Math.max(minDy, photoHeight - bounds.maxY);
    const clampedX = Math.max(minDx, Math.min(maxDx, localX));
    const clampedY = Math.max(minDy, Math.min(maxDy, localY));
    return {
      x: clampedX * scale + pan.x,
      y: clampedY * scale + pan.y,
    };
  };

  // 2. Safe corner handle drag boundary constraint (Matches guardGeometryInPhoto [0, photoW] x [0, photoH] so release never jumps)
  const handleCornerDragBound = (pos: Konva.Vector2d): Konva.Vector2d => {
    if (!viewTransform) {
      return clampHandleToPhotoMargin(pos, photoWidth, photoHeight, 0);
    }
    const photoPt = stageToPhotoPx(pos, viewTransform);
    const clampedPhoto = clampHandleToPhotoMargin(photoPt, photoWidth, photoHeight, 0);
    return photoToStagePx(clampedPhoto, viewTransform);
  };

  // Whole screen live drag move for zero-latency WebGL update
  const handleGroupDragMove = (e: Konva.KonvaEventObject<DragEvent>) => {
    const groupNode = groupRef.current;
    if (!webglActive || !onLiveGeometryChange || !groupNode || e.target.id() !== config.id) return;
    const dx = Math.round(groupNode.x());
    const dy = Math.round(groupNode.y());
    if (transformMode !== "move") return;
    if (geometry.type === "l-shape") {
      onLiveGeometryChange({ ...geometry, points: translateLShapePoints(geometry.points, dx, dy) });
    } else if (geometry.type === "custom") {
      const pts = (geometry.points || []).map((p) => ({ x: Math.round(p.x + dx), y: Math.round(p.y + dy) }));
      onLiveGeometryChange({ ...geometry, points: pts });
    } else {
      onLiveGeometryChange({
        ...geometry,
        corners: translateCorners(getScreenCorners(geometry), dx, dy),
      });
    }
  };

  // Whole screen drag ended
  const handleGroupDragEnd = (e: Konva.KonvaEventObject<DragEvent>) => {
    const groupNode = groupRef.current;
    if (!groupNode || e.target.id() !== config.id) return;

    const dx = Math.round(groupNode.x());
    const dy = Math.round(groupNode.y());

    // Reset group position back to local (0, 0)
    groupNode.position({ x: 0, y: 0 });
    onLiveGeometryEnd?.();

    if (transformMode === "rotate") {
      const angleDelta = Math.round(dx / 3);
      if (angleDelta !== 0) {
        onRotate?.(angleDelta);
      }
    } else if (transformMode === "scale") {
      const scaleDelta = Math.max(0.25, Math.min(3.0, 1 + (dx - dy) / 200));
      if (Math.abs(scaleDelta - 1) > 0.01) {
        onScale?.(scaleDelta);
      }
    } else {
      if (dx !== 0 || dy !== 0) {
        onMove(dx, dy);
      }
    }
  };

  // Corner drag started
  const handleCornerDragStart = (key: AnyCornerKey, e: Konva.KonvaEventObject<DragEvent>) => {
    e.cancelBubble = true;
    onSelect();
    if (groupRef.current) {
      groupRef.current.draggable(false);
    }
    if (key === "arcTop" || key === "arcBottom") {
      return;
    }
    const pt = { x: Math.round(e.target.x()), y: Math.round(e.target.y()) };
    onCornerDragStart?.(key, pt);
  };

  const computeScaledCornersFromHandle = (
    key: AnyCornerKey,
    draggedPt: Point
  ): CornerPoints | null => {
    if (geometry.type === "l-shape" || geometry.type === "custom") return null;
    if (key !== "topLeft" && key !== "topRight" && key !== "bottomRight" && key !== "bottomLeft") {
      return null;
    }
    const oppositeMap = {
      topLeft: "bottomRight",
      topRight: "bottomLeft",
      bottomRight: "topLeft",
      bottomLeft: "topRight",
    } as const;
    const base = getScreenCorners(geometry);
    const anchor = base[oppositeMap[key]];
    const origX = base[key].x - anchor.x;
    const origY = base[key].y - anchor.y;
    const denom = origX * origX + origY * origY;
    if (denom < 1e-4) return null;
    const curX = draggedPt.x - anchor.x;
    const curY = draggedPt.y - anchor.y;
    let s = Math.max(0.15, Math.min(4.0, (curX * origX + curY * origY) / denom));
    // Clamp s so all 4 scaled corners stay inside [0, photoWidth] x [0, photoHeight] without shifting anchor
    if (photoWidth > 0 && photoHeight > 0) {
      for (const p of [base.topLeft, base.topRight, base.bottomRight, base.bottomLeft]) {
        const vx = p.x - anchor.x;
        const vy = p.y - anchor.y;
        if (vx > 0) s = Math.min(s, (photoWidth - anchor.x) / vx);
        if (vx < 0) s = Math.min(s, -anchor.x / vx);
        if (vy > 0) s = Math.min(s, (photoHeight - anchor.y) / vy);
        if (vy < 0) s = Math.min(s, -anchor.y / vy);
      }
      s = Math.max(0.15, s);
    }
    const scalePt = (p: Point): Point => ({
      x: Math.round(anchor.x + (p.x - anchor.x) * s),
      y: Math.round(anchor.y + (p.y - anchor.y) * s),
    });
    return {
      topLeft: scalePt(base.topLeft),
      topRight: scalePt(base.topRight),
      bottomRight: scalePt(base.bottomRight),
      bottomLeft: scalePt(base.bottomLeft),
    };
  };

  // Corner drag moved
  const handleCornerDragMove = (key: AnyCornerKey, e: Konva.KonvaEventObject<DragEvent>) => {
    e.cancelBubble = true;
    const pt = { x: Math.round(e.target.x()), y: Math.round(e.target.y()) };
    if (transformMode === "scale") {
      const scaled = computeScaledCornersFromHandle(key, pt);
      if (scaled) {
        (["topLeft", "topRight", "bottomRight", "bottomLeft"] as const).forEach((k) => {
          const node = handleRefs.current[k];
          if (node) node.position(scaled[k]);
        });
      }
    }
    updateVisualsFromHandles();
    onCornerDragMove?.(key, pt);
  };

  // Corner drag ended
  const handleCornerDragEnd = (key: AnyCornerKey, e: Konva.KonvaEventObject<DragEvent>) => {
    e.cancelBubble = true;
    if (groupRef.current) {
      groupRef.current.draggable(true);
    }

    const finalX = Math.round(e.target.x());
    const finalY = Math.round(e.target.y());
    const pt = { x: finalX, y: finalY };

    if (transformMode === "scale" && onCornersChange) {
      const scaled = computeScaledCornersFromHandle(key, pt);
      if (scaled) {
        onCornersChange(scaled);
      } else {
        onCornerChange(key, pt);
      }
    } else {
      onCornerChange(key, pt);
    }

    onLiveGeometryEnd?.();
    onCornerDragEnd?.();

    // Snap handles back to authoritative state on next frame if a non-convex/out-of-bounds drag was rejected
    requestAnimationFrame(() => {
      activeHandles.forEach(({ key: hKey, pt: hPt, offset }) => {
        const handleNode = handleRefs.current[hKey];
        if (handleNode) handleNode.position(hPt);
        const badgeNode = badgeRefs.current[hKey];
        if (badgeNode) badgeNode.position({ x: hPt.x + offset.x, y: hPt.y + offset.y });
      });
      groupRef.current?.getLayer()?.batchDraw();
    });
  };

  const brightnessVal = config.brightness ?? 100;
  const lightingSim = computeLightingSimulation(
    activeProduct.nits,
    config.lightingEnv ?? "indoor_windows",
    brightnessVal,
    config.blackLevel
  );
  const filterStr = lightingSim.cssFilter;

  // Format type of display label
  const shapeType = getGeometryShapeType(geometry);
  const typeLabels: Record<ScreenShapeType, string> = {
    flat: "FLAT DISPLAY",
    curved: "CURVED DISPLAY",
    cylindrical: "COLUMN DISPLAY",
    "l-shape": "L-CORNER DISPLAY",
    custom: "CUSTOM DISPLAY",
    quadrilateral: "FLAT DISPLAY",
  };
  const typeDisplayLabel = typeLabels[shapeType] || "LED DISPLAY";

  return (
    <Group
      ref={groupRef}
      id={config.id}
      draggable={!isStagePanning}
      listening={!isStagePanning}
      dragBoundFunc={handleGroupDragBound}
      onClick={(e) => {
        e.cancelBubble = true;
        onSelect();
      }}
      onTap={(e) => {
        e.cancelBubble = true;
        onSelect();
      }}
      onDragStart={(e) => {
        e.cancelBubble = true;
        onSelect();
      }}
      onDragMove={handleGroupDragMove}
      onDragEnd={handleGroupDragEnd}
    >
      {/* 1. Canvas 2D Fallback Texture Mapping (omitted when WebGL2 canvas draws underneath) */}
      {!webglActive && content && (
        <Shape
          sceneFunc={(context, shape) => {
            const ctx = context._context;
            const currentGeom = getCurrentHandleGeometry();
            const mesh = generateMeshForGeometry(
              currentGeom,
              gridCols,
              gridRows,
              activeProduct.cabinetMm.w,
              activeProduct.cabinetMm.h,
              camCtx
            );
            const curBounds = getGeometryBounds(currentGeom);

            applyOcclusionMasks(ctx, config.occlusionMasks, curBounds, (targetCtx) => {
              targetCtx.save();
              // Apply calibrated LED luminance curve
              if (filterStr) {
                targetCtx.filter = filterStr;
              }

              renderDeformableMesh(
                targetCtx,
                content.element,
                content.previewBitmap ? content.previewBitmap.width : content.width,
                content.previewBitmap ? content.previewBitmap.height : content.height,
                mesh
              );
              targetCtx.restore();

              // Ambient daylight washout / diode black-level simulation driven by product nits
              if (lightingSim.washoutAlpha > 0 && mesh.boundaryPath.length >= 3) {
                targetCtx.save();
                targetCtx.beginPath();
                targetCtx.moveTo(mesh.boundaryPath[0].x, mesh.boundaryPath[0].y);
                for (let i = 1; i < mesh.boundaryPath.length; i++) {
                  targetCtx.lineTo(mesh.boundaryPath[i].x, mesh.boundaryPath[i].y);
                }
                targetCtx.closePath();
                targetCtx.clip();

                // Screen blend lifts shadow blacks with realistic skylight gradient reflection
                targetCtx.globalCompositeOperation = "screen";
                const daylightAlpha = lightingSim.washoutAlpha;
                const grad = targetCtx.createLinearGradient(
                  curBounds.minX,
                  curBounds.minY,
                  curBounds.minX,
                  curBounds.minY + curBounds.height
                );
                // Skylight reflection from upper hemisphere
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
            });

            context.fillStrokeShape(shape);
          }}
          opacity={config.opacity}
          listening={false}
        />
      )}

      {/* 2. LED Display Surface / Touch Area & Outer Bezel Border */}
      <Line
        ref={lineRef}
        points={initialPolygonPoints}
        closed={true}
        fill={
          content || webglActive
            ? "transparent"
            : isSelected
            ? "rgba(240, 160, 60, 0.16)"
            : "rgba(22, 23, 26, 0.65)"
        }
        stroke={isSelected ? "#F0A03C" : "rgba(255, 255, 255, 0.45)"}
        strokeWidth={isSelected ? 2 : 1}
        shadowColor="black"
        shadowBlur={isSelected ? 8 : 4}
        shadowOpacity={0.5}
      />

      {/* 2B. Physical Dimension Marker (Width × Height in mm) */}
      {isSelected && config.physicalSpec && (
        <Group
          x={(bounds.minX + bounds.maxX) / 2 - 80}
          y={bounds.minY - 26}
          listening={false}
        >
          <Rect
            width={160}
            height={22}
            fill="rgba(22, 23, 26, 0.92)"
            stroke="rgba(240, 160, 60, 0.65)"
            strokeWidth={1}
            cornerRadius={4}
            shadowColor="black"
            shadowBlur={4}
            shadowOpacity={0.5}
          />
          <Text
            text={`${config.physicalSpec.widthMm} × ${config.physicalSpec.heightMm} mm`}
            width={160}
            height={22}
            align="center"
            verticalAlign="middle"
            fontSize={12}
            fontFamily="monospace"
            fontStyle="bold"
            fill="#ECE9E3"
          />
        </Group>
      )}

      {/* 2C. Dashed Chord Rectangle Guide for Curved Screens */}
      {isSelected && geometry.type === "curved" && (
        <Line
          points={[
            geometry.corners.topLeft.x,
            geometry.corners.topLeft.y,
            geometry.corners.topRight.x,
            geometry.corners.topRight.y,
            geometry.corners.bottomRight.x,
            geometry.corners.bottomRight.y,
            geometry.corners.bottomLeft.x,
            geometry.corners.bottomLeft.y,
          ]}
          closed={true}
          stroke="rgba(255, 171, 61, 0.45)"
          strokeWidth={1}
          dash={[6, 4]}
          listening={false}
        />
      )}

      {/* 2D. Camera Solver Corner Residual Arrows (Step A5) */}
      {isSelected &&
        reliability?.cornerResiduals.map((cr) => {
          if (cr.errPx < 0.25) return null;
          const isWorst = reliability.worstCorner?.key === cr.key;
          const len = Math.max(8, Math.min(48, cr.errPx * 3));
          const mag = Math.max(1e-6, Math.hypot(cr.dx, cr.dy));
          const ex = cr.observed.x + (cr.dx / mag) * len;
          const ey = cr.observed.y + (cr.dy / mag) * len;
          const color = isWorst ? "#f43f5e" : "#ffab3d";
          return (
            <Group key={`residual-${cr.key}`} listening={false}>
              <Arrow
                points={[cr.observed.x, cr.observed.y, ex, ey]}
                pointerLength={6}
                pointerWidth={5}
                fill={color}
                stroke={color}
                strokeWidth={isWorst ? 2.2 : 1.4}
              />
              <Text
                x={ex + 4}
                y={ey - 6}
                text={`${cr.errPx.toFixed(1)}px`}
                fontSize={9}
                fontFamily="monospace"
                fontStyle="bold"
                fill={color}
              />
            </Group>
          );
        })}

      {/* 3. Real Modular LED Cabinet Grid Lines (WebGL shader draws showCabinetGrid in GPU mode) */}
      {((!webglActive && (config.showCabinetGrid ?? true)) ||
        (webglActive && isSelected && !config.showCabinetGrid)) &&
        initialGridLines.map((pts, idx) => (
          <Line
            key={`grid-line-${idx}`}
            ref={(el) => {
              gridLinesRef.current[idx] = el;
            }}
            points={pts}
            stroke={
              config.showCabinetGrid
                ? content
                  ? "rgba(240, 160, 60, 0.48)"
                  : "rgba(240, 160, 60, 0.65)"
                : isSelected
                ? content
                  ? "rgba(255, 255, 255, 0.16)"
                  : "rgba(240, 160, 60, 0.35)"
                : "rgba(255, 255, 255, 0.06)"
            }
            strokeWidth={config.showCabinetGrid ? 1 : 0.75}
            dash={config.showCabinetGrid ? undefined : [5, 4]}
            listening={false}
          />
        ))}

      {/* 4. Display Name & Type Badge - Positioned UNDER the display */}
      <Group
        ref={badgeGroupRef}
        x={initialBadgeX}
        y={initialBadgeY}
        listening={false}
      >
        <Rect
          width={BADGE_WIDTH}
          height={BADGE_HEIGHT}
          fill="rgba(22, 23, 26, 0.9)"
          stroke={isSelected ? "#F0A03C" : "rgba(255, 255, 255, 0.22)"}
          strokeWidth={1}
          cornerRadius={12}
          shadowColor="black"
          shadowBlur={6}
          shadowOpacity={0.6}
        />
        <Text
          text={`${config.name} • ${typeDisplayLabel}`}
          width={BADGE_WIDTH}
          height={BADGE_HEIGHT}
          align="center"
          verticalAlign="middle"
          fontSize={12}
          fontFamily="sans-serif"
          fontStyle={isSelected ? "bold" : "normal"}
          fill={isSelected ? "#F0A03C" : "#ECE9E3"}
        />
      </Group>

      {/* 5. The Interactive Corner / Spine / Arc Handles - ONLY visible when screen is selected */}
      {isSelected &&
        activeHandles.map(({ key, label, pt, offset, isSpine, isArc }) => {
          const isArcHandle = isArc ?? false;
          const handleRadius = isArcHandle ? 12 : isSpine ? 13 : 11;
          const handleFill = isArcHandle || isSpine ? "#F0A03C" : "#FFFFFF";
          const handleStroke = isArcHandle || isSpine ? "#1A1306" : "#F0A03C";
          const badgeFill = isArcHandle || isSpine ? "rgba(29, 31, 34, 0.96)" : "rgba(22, 23, 26, 0.96)";
          const badgeStroke = isArcHandle || isSpine ? "#F0A03C" : "rgba(255, 255, 255, 0.55)";
          const badgeTextColor = isArcHandle || isSpine ? "#F0A03C" : "#FFFFFF";
          const badgeWidth = isArcHandle ? 36 : isSpine ? 32 : 28;

          return (
            <Group key={`handle-group-${key}`}>
              {/* Draggable Corner / Spine / Arc Handle Circle - High Visibility & Large Hit Area */}
              <Circle
                name="led-corner-handle"
                ref={(el) => {
                  handleRefs.current[key] = el;
                }}
                x={pt.x}
                y={pt.y}
                radius={handleRadius}
                fill={handleFill}
                stroke={handleStroke}
                strokeWidth={3}
                shadowColor="black"
                shadowBlur={8}
                shadowOpacity={0.9}
                hitStrokeWidth={42} // Massive 42px touch/mouse target for effortless grabbing
                draggable={true}
                dragBoundFunc={handleCornerDragBound}
                onMouseEnter={(e) => {
                  const stage = e.target.getStage();
                  if (stage) stage.container().style.cursor = "grab";
                  e.target.scale({ x: 1.25, y: 1.25 });
                }}
                onMouseLeave={(e) => {
                  const stage = e.target.getStage();
                  if (stage) stage.container().style.cursor = "default";
                  e.target.scale({ x: 1, y: 1 });
                }}
                onDragStart={(e) => {
                  const stage = e.target.getStage();
                  if (stage) stage.container().style.cursor = "grabbing";
                  handleCornerDragStart(key, e);
                }}
                onDragMove={(e) => handleCornerDragMove(key, e)}
                onDragEnd={(e) => {
                  const stage = e.target.getStage();
                  if (stage) stage.container().style.cursor = "default";
                  handleCornerDragEnd(key, e);
                }}
              />

              {/* Corner / Arc Label Badge */}
              <Group
                ref={(el) => {
                  badgeRefs.current[key] = el;
                }}
                x={pt.x + offset.x}
                y={pt.y + offset.y}
                listening={false}
              >
                <Rect
                  width={badgeWidth}
                  height={20}
                  fill={badgeFill}
                  stroke={badgeStroke}
                  strokeWidth={1}
                  cornerRadius={4}
                  shadowColor="black"
                  shadowBlur={4}
                  shadowOpacity={0.7}
                />
                <Text
                  text={label}
                  width={badgeWidth}
                  height={20}
                  align="center"
                  verticalAlign="middle"
                  fontSize={12}
                  fontStyle="bold"
                  fontFamily="monospace"
                  fill={badgeTextColor}
                />
              </Group>
            </Group>
          );
        })}
    </Group>
  );
};
