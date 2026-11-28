"use client";

import React, { useMemo, useRef, useState } from "react";
import type {
  MediaAsset,
  LedScreenConfig,
  AnyCornerKey,
  Point,
  ScreenShapeType,
  PhysicalCabinetSpec,
  TransformMode,
  CurveMode,
} from "@/types/editor";
import { computeReliabilitySummary } from "@/lib/geometry/guards";
import {
  Upload,
  Image as ImageIcon,
  Film,
  Trash2,
  Sliders,
  RotateCcw,
  Eye,
  EyeOff,
  Layers,
  Spline,
  Sun,
  Moon,
  Building2,
  Ruler,
  Minus,
  Lock,
  Unlock,
  Copy,
  Check,
  Plus,
  Grid3X3,
  FileText,
  Share2,
  AlertTriangle,
  Search,
  Database,
  Crosshair,
  HelpCircle,
  CloudSun,
} from "lucide-react";
import {
  getGeometryBounds,
  getGeometryShapeType,
} from "@/lib/perspective";
import { computeArcSpec, type ArcDirection } from "@/lib/geometry/arcMath";
import {
  loadCatalog,
  saveCatalog,
  getProductById,
  exportCatalogToJson,
  importCatalogFromJson,
  exportCatalogToCsv,
  importCatalogFromCsv,
  DEFAULT_CATALOG,
  type Product,
  type ProductEnvironment,
} from "@/lib/hardware/catalog";
import {
  computeBuild,
  computeBuildSafe,
  LIGHTING_ENVIRONMENTS,
  type LightingEnvironment,
  type Point2DMm,
} from "@/lib/hardware/build";
import {
  recoverFlatQuadAspectRatio,
  REFERENCE_OBJECT_PRESETS,
} from "@/lib/scale/homographyScale";
import { logTimingEvent } from "@/lib/analytics/timingEvents";

interface ControlsPanelProps {
  photo: MediaAsset | null;
  onPhotoUpload: (file: File) => Promise<boolean>;
  onRemovePhoto: () => void;
  screens: LedScreenConfig[];
  selectedId: string | null;
  onSelectId?: (id: string | null) => void;
  onAddLedScreen: () => void;
  onRemoveLedScreen: (id: string) => void;
  onUpdateScreen: (id: string, partial: Partial<LedScreenConfig>) => void;
  onUpdateCorner: (id: string, cornerKey: AnyCornerKey, point: Point) => void;
  onResetPerspective: (id: string) => void;
  onLedContentUpload: (screenId: string, file: File) => Promise<boolean>;
  onRemoveLedContent: (screenId: string) => void;
  transformMode?: TransformMode;
  onSetTransformMode?: (mode: TransformMode) => void;
  onRotateScreen?: (id: string, deltaAngle: number) => void;
  onScaleScreen?: (id: string, factor: number) => void;
  onChangeShape?: (id: string, shapeType: ScreenShapeType) => void;
  onUpdateCurveIntensity?: (id: string, intensity: number, mode?: CurveMode) => void;
  onUpdatePhysicalSpec?: (id: string, spec: Partial<PhysicalCabinetSpec>) => void;
  onAddCustomPoint?: (id: string) => void;
  onRemoveCustomPoint?: (id: string) => void;
  onApplyCustomPreset?: (id: string, preset: "triangle" | "quad" | "chevron" | "hexagon") => void;
  isUploading: boolean;
  onStartReferenceScale?: (refLengthMm: number, refLabel: string) => void;
  isReferenceScaleMode?: boolean;
  onChecklistAction?: (action: "scale" | "product" | "grid" | "share") => void;
  isOcclusionMode?: boolean;
  onToggleOcclusionMode?: () => void;
  onRemoveOcclusionMask?: (screenId: string, maskId: string) => void;
  onUpdateOcclusionMaskFeather?: (screenId: string, maskId: string, featherPx: number) => void;
  isLensCalibMode?: boolean;
  onToggleLensCalibMode?: () => void;
  lensStatusNote?: string | null;
}

export const ControlsPanel: React.FC<ControlsPanelProps> = ({
  photo,
  onPhotoUpload,
  onRemovePhoto,
  screens,
  selectedId,
  onAddLedScreen,
  onRemoveLedScreen,
  onUpdateScreen,
  onResetPerspective,
  onLedContentUpload,
  onRemoveLedContent,
  onUpdatePhysicalSpec,
  onAddCustomPoint,
  onRemoveCustomPoint,
  onApplyCustomPreset,
  isUploading,
  onStartReferenceScale,
  isReferenceScaleMode = false,
  onChecklistAction,
  isOcclusionMode = false,
  onToggleOcclusionMode,
  onRemoveOcclusionMask,
  onUpdateOcclusionMaskFeather,
  isLensCalibMode = false,
  onToggleLensCalibMode,
  lensStatusNote = null,
}) => {
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const contentFileInputRef = useRef<HTMLInputElement | null>(null);
  const catalogImportRef = useRef<HTMLInputElement | null>(null);

  const [catalog, setCatalog] = useState<Product[]>(() => loadCatalog());
  const [productSearch, setProductSearch] = useState<string>("");
  const [showProductList, setShowProductList] = useState<boolean>(false);
  const [showCatalogModal, setShowCatalogModal] = useState<boolean>(false);
  const [catalogStatus, setCatalogStatus] = useState<string | null>(null);

  const [isAspectRatioLocked, setIsAspectRatioLocked] = useState<boolean>(true);
  const [copiedBOM, setCopiedBOM] = useState<boolean>(false);
  const [shareInfo, setShareInfo] = useState<{ id: string; url: string } | null>(null);
  const [pdfExporting, setPdfExporting] = useState<boolean>(false);
  const [refPresetMm, setRefPresetMm] = useState<number>(2100);
  const [refPresetLabel, setRefPresetLabel] = useState<string>("door");
  const [homographyNote, setHomographyNote] = useState<string | null>(null);

  const selectedScreen = screens.find((s) => s.id === selectedId) || screens[0] || null;
  const currentShape = selectedScreen ? getGeometryShapeType(selectedScreen.geometry) : "flat";
  const bounds = selectedScreen ? getGeometryBounds(selectedScreen.geometry) : null;

  const activeProduct = useMemo(
    () => getProductById(catalog, selectedScreen?.productId),
    [catalog, selectedScreen?.productId]
  );

  const physicalSpec: PhysicalCabinetSpec = selectedScreen?.physicalSpec || {
    widthMm: 4000,
    heightMm: 2250,
    pitchMm: activeProduct.pitchMm,
  };

  const [draftWidth, setDraftWidth] = useState<string>(String(physicalSpec.widthMm));
  const [draftHeight, setDraftHeight] = useState<string>(String(physicalSpec.heightMm));

  React.useEffect(() => {
    setDraftWidth(String(physicalSpec.widthMm));
  }, [physicalSpec.widthMm]);

  React.useEffect(() => {
    setDraftHeight(String(physicalSpec.heightMm));
  }, [physicalSpec.heightMm]);

  const customPoints: Point[] = useMemo(
    () =>
      selectedScreen?.geometry.type === "custom"
        ? selectedScreen.geometry.points ||
          (selectedScreen.geometry.corners
            ? [
                selectedScreen.geometry.corners.topLeft,
                selectedScreen.geometry.corners.topRight,
                selectedScreen.geometry.corners.bottomRight,
                selectedScreen.geometry.corners.bottomLeft,
              ]
            : [])
        : [],
    [selectedScreen]
  );

  // Map custom polygon pixel coordinates into mm for BuildSheet cell-polygon intersection
  const customPolygonMm: Point2DMm[] | undefined = useMemo(() => {
    if (currentShape !== "custom" || !bounds || customPoints.length < 3 || bounds.width <= 0 || bounds.height <= 0) {
      return undefined;
    }
    return customPoints.map((pt) => ({
      x: ((pt.x - bounds.minX) / bounds.width) * physicalSpec.widthMm,
      y: ((pt.y - bounds.minY) / bounds.height) * physicalSpec.heightMm,
    }));
  }, [currentShape, bounds, customPoints, physicalSpec.widthMm, physicalSpec.heightMm]);

  const lightingEnv: LightingEnvironment = selectedScreen?.lightingEnv ?? "indoor_windows";

  const reliability = useMemo(() => {
    if (!selectedScreen || !photo) return null;
    return computeReliabilitySummary(selectedScreen, photo.width, photo.height);
  }, [selectedScreen, photo]);

  const [validationError, setValidationError] = useState<string | null>(null);

  // Compute full BuildSheet safely from pure hardware engine
  const buildResult = useMemo(() => {
    return computeBuildSafe({
      product: activeProduct,
      targetWidthMm: physicalSpec.widthMm,
      targetHeightMm: physicalSpec.heightMm,
      shape: currentShape,
      polygonMm: customPolygonMm,
      lightingEnv,
      contentAspect: selectedScreen?.content?.aspectRatio,
      statedViewingDistanceM: selectedScreen?.statedViewingDistanceM,
    });
  }, [
    activeProduct,
    physicalSpec.widthMm,
    physicalSpec.heightMm,
    currentShape,
    customPolygonMm,
    lightingEnv,
    selectedScreen?.content?.aspectRatio,
    selectedScreen?.statedViewingDistanceM,
  ]);

  const buildSheet = useMemo(() => {
    if (buildResult.ok) return buildResult.sheet;
    return computeBuild({
      product: activeProduct,
      targetWidthMm: 4000,
      targetHeightMm: 2250,
      shape: currentShape,
      lightingEnv,
    });
  }, [buildResult, activeProduct, currentShape, lightingEnv]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.environment.toLowerCase().includes(q) ||
        String(p.pitchMm).includes(q)
    );
  }, [catalog, productSearch]);

  const handleBgFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onPhotoUpload(file);
    e.target.value = "";
  };

  const handleContentFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && selectedScreen) onLedContentUpload(selectedScreen.id, file);
    e.target.value = "";
  };

  const commitWidth = (valStr: string) => {
    if (!selectedScreen) return;
    const val = parseFloat(valStr);
    if (!Number.isFinite(val) || val <= 0 || val > 100000) {
      setValidationError("Width must be between 1 and 100,000 mm.");
      setDraftWidth(String(physicalSpec.widthMm));
      return;
    }
    setValidationError(null);
    if (val !== physicalSpec.widthMm) {
      if (isAspectRatioLocked && physicalSpec.widthMm > 0) {
        const newH = Math.max(
          100,
          Math.round(val * (physicalSpec.heightMm / physicalSpec.widthMm))
        );
        onUpdatePhysicalSpec?.(selectedScreen.id, { widthMm: val, heightMm: newH });
      } else {
        onUpdatePhysicalSpec?.(selectedScreen.id, { widthMm: val });
      }
      onUpdateScreen(selectedScreen.id, { scaleBadge: "Scale: quick width", scaleSource: "quick" });
      onChecklistAction?.("scale");
      logTimingEvent("scale_set");
    }
  };

  const commitHeight = (valStr: string) => {
    if (!selectedScreen) return;
    const val = parseFloat(valStr);
    if (!Number.isFinite(val) || val <= 0 || val > 100000) {
      setValidationError("Height must be between 1 and 100,000 mm.");
      setDraftHeight(String(physicalSpec.heightMm));
      return;
    }
    setValidationError(null);
    if (val !== physicalSpec.heightMm) {
      if (isAspectRatioLocked && physicalSpec.heightMm > 0) {
        const newW = Math.max(
          100,
          Math.round(val * (physicalSpec.widthMm / physicalSpec.heightMm))
        );
        onUpdatePhysicalSpec?.(selectedScreen.id, { widthMm: newW, heightMm: val });
      } else {
        onUpdatePhysicalSpec?.(selectedScreen.id, { heightMm: val });
      }
      onUpdateScreen(selectedScreen.id, { scaleBadge: "Scale: quick height", scaleSource: "quick" });
      onChecklistAction?.("scale");
      logTimingEvent("scale_set");
    }
  };

  const handleAutoHomographyAspect = () => {
    if (!selectedScreen || !photo || selectedScreen.geometry.type !== "flat") return;
    const res = recoverFlatQuadAspectRatio(
      selectedScreen.geometry.corners,
      photo.width,
      photo.height
    );
    const derivedH = Math.max(100, Math.round(physicalSpec.widthMm / res.aspectRatio));
    onUpdatePhysicalSpec?.(selectedScreen.id, {
      widthMm: physicalSpec.widthMm,
      heightMm: derivedH,
    });
    onUpdateScreen(selectedScreen.id, {
      scaleBadge:
        res.method === "homography"
          ? "Scale: quad homography, ±5%"
          : "Scale: 2D pixel ratio",
    });
    setHomographyNote(
      res.method === "homography"
        ? `Recovered true aspect ${res.aspectRatio}:1 from perspective corners.`
        : res.reason || "Used 2D pixel aspect fallback."
    );
    onChecklistAction?.("scale");
    logTimingEvent("scale_set");
  };

  const handleCopyQuotation = () => {
    if (!selectedScreen) return;
    const s = buildSheet;
    const lines = [
      `LEDVIEW BUILD SHEET — ${selectedScreen.name}`,
      `Product: ${s.product.name} (${s.product.brand}, P${s.product.pitchMm.toFixed(2)}, ${s.product.nits.toLocaleString()} nits, ${s.product.ip})`,
      `Requested: ${s.size.requestedWidthMm} × ${s.size.requestedHeightMm} mm`,
      `Buildable: ${s.size.buildableWidthMm} × ${s.size.buildableHeightMm} mm (${s.size.cols} × ${s.size.rows} = ${s.size.cabinetCount} cabinets, ${s.size.areaM2.toFixed(2)} m²)`,
      `Resolution: ${s.pixels.resolutionW} × ${s.pixels.resolutionH} px (${s.pixels.megapixels} MP, ${s.pixels.nearestStandard.relation} ${s.pixels.nearestStandard.name})`,
      `Power: Max ${s.power.maxKw.toFixed(2)} kW / Typical ${s.power.typicalKw.toFixed(2)} kW | ${s.power.circuits} circuits (${s.power.mainsVoltage}V/${s.power.circuitAmps}A) | ${s.power.heatBtuPerHourMax.toLocaleString()} BTU/h`,
      `Weight: ${s.weight.netKg} kg net / ${s.weight.totalKg} kg w/ +${s.weight.structureAllowancePct}% structure (${s.weight.kgPerM2Total} kg/m²)`,
      `Data: ${s.data.portsNeeded} ports | ${s.data.controllersCount} × ${s.data.controller.name} | ${s.data.receivingCardsCount} receiving cards`,
      `Viewing Distance (${s.viewingDistance.note}): ${s.viewingDistance.minMeters} m min · ${s.viewingDistance.comfortableMinMeters}–${s.viewingDistance.comfortableMaxMeters} m comfortable`,
      s.product.isTypical ? `Note: Typical specs — confirm with supplier datasheet.` : "",
    ].filter(Boolean);

    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(lines.join("\n")).then(() => {
        setCopiedBOM(true);
        onChecklistAction?.("share");
        setTimeout(() => setCopiedBOM(false), 2500);
      });
    }
  };

  const handleExportPdf = async () => {
    if (!photo || !selectedScreen) return;
    try {
      setPdfExporting(true);
      const { exportPdfProposal } = await import("@/lib/export/pdfProposal");
      await exportPdfProposal({
        background: photo,
        screens,
        buildSheet,
        screenName: selectedScreen.name,
        scaleBadge: selectedScreen.scaleBadge,
        includePricingPage: Boolean(buildSheet.cost),
      });
      onChecklistAction?.("share");
      logTimingEvent("export_completed");
    } finally {
      setPdfExporting(false);
    }
  };

  const handleCreateShare = async () => {
    if (!photo || !selectedScreen) return;
    const { createShareLink } = await import("@/lib/share/shareStorage");
    const payload = createShareLink(
      photo,
      screens,
      buildSheet,
      `${selectedScreen.name} (${buildSheet.size.buildableWidthMm}×${buildSheet.size.buildableHeightMm} mm)`,
      selectedScreen.scaleBadge
    );
    const url = `${window.location.origin}/share?id=${payload.id}`;
    setShareInfo({ id: payload.id, url });
    navigator?.clipboard?.writeText(url).catch(() => {});
    onChecklistAction?.("share");
    logTimingEvent("share_created");
  };

  return (
    <aside className="w-80 shrink-0 border-l border-[var(--edge)] bg-[var(--panel)] flex flex-col h-full overflow-y-auto select-none font-sans text-[var(--text)]">
      {/* Panel Header */}
      <div className="px-3.5 py-2.5 border-b border-[var(--edge)] bg-[var(--panel)]/80 space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Sliders className="size-3.5 text-[var(--accent)]" />
            <h2 className="text-[12px] font-extrabold uppercase tracking-wider font-sans text-[var(--text)]">
              Build Sheet
            </h2>
          </div>
          {selectedScreen?.scaleBadge && (
            <span
              className="text-[12px] font-sans bg-[var(--raised)] text-[var(--accent)] px-1.5 py-0.5 rounded border border-[var(--accent)]/30 truncate max-w-[155px]"
              title="How real-world dimensions were calibrated"
            >
              {selectedScreen.scaleBadge}
            </span>
          )}
        </div>
        {reliability && (
          <div className="rounded border border-[var(--edge)] bg-[var(--bg)] px-2 py-1.5 text-[12px] font-sans space-y-1">
            <div className="flex items-center justify-between text-[var(--text-2)]">
              <span>Scale: <strong className="text-[var(--text)]">{reliability.scaleLabel}</strong></span>
              <span className="truncate max-w-[165px]" title={reliability.lensLabel}>
                Lens: <strong className="text-[var(--text)]">{reliability.lensLabel}</strong>
              </span>
            </div>
            <div className="flex items-center justify-between text-[var(--text-2)]">
              <span>
                Camera:{" "}
                <strong
                  className={
                    reliability.cameraConfidence === "high"
                      ? "text-[var(--ok)]"
                      : reliability.cameraConfidence === "medium"
                      ? "text-[var(--accent)]"
                      : "text-[var(--bad)]"
                  }
                >
                  {reliability.cameraConfidence.toUpperCase()}
                </strong>
              </span>
              <span title="Independent reprojection RMS error">
                RMS <strong className="text-[var(--text)]">{reliability.formattedError}</strong>
              </span>
            </div>
            <div className="flex items-center justify-between text-[var(--text-2)]">
              <span>
                Aspect: rec <strong className="text-[var(--text)]">{reliability.recoveredAspect.toFixed(2)}</strong> · build{" "}
                <strong className="text-[var(--accent)]">{buildSheet.size.aspectDecimal}:1</strong>
              </span>
              {selectedScreen && reliability.snappedLayout && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePhysicalSpec?.(selectedScreen.id, {
                      widthMm: reliability.snappedLayout!.buildableWidthMm,
                      heightMm: reliability.snappedLayout!.buildableHeightMm,
                    })
                  }
                  className="text-[var(--accent)] hover:underline font-bold"
                  title="Snap cabinet grid to recovered quad aspect"
                >
                  Match grid
                </button>
              )}
            </div>
            {(reliability.worstCorner || reliability.spineResidualPx !== undefined) && (
              <div className="flex items-center justify-between text-[var(--text-2)]">
                {reliability.worstCorner && (
                  <span>
                    Worst: <strong className="text-[var(--text)]">{reliability.worstCorner.key}</strong> ({reliability.worstCorner.errPx.toFixed(2)} px)
                  </span>
                )}
                {reliability.spineResidualPx !== undefined && (
                  <span>
                    Spine {reliability.spineResidualPx.toFixed(2)} px · {reliability.cornerAngleDeg?.toFixed(0)}°
                  </span>
                )}
              </div>
            )}
            {reliability.lensSource !== "exif" && onToggleLensCalibMode && (
              <div className="flex items-center justify-between pt-0.5">
                <button
                  type="button"
                  onClick={onToggleLensCalibMode}
                  className={`px-1.5 py-0.5 rounded border text-[12px] transition-colors ${
                    isLensCalibMode
                      ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)] font-bold"
                      : "bg-[var(--panel)] border-[var(--edge)] text-[var(--accent)] hover:border-[var(--accent)]"
                  }`}
                >
                  {isLensCalibMode ? "Drawing Vanishing Lines..." : "Calibrate Lens (Vanishing Lines)"}
                </button>
                {lensStatusNote && (
                  <span className="text-[var(--accent)] text-[12px] truncate max-w-[120px]" title={lensStatusNote}>
                    {lensStatusNote}
                  </span>
                )}
              </div>
            )}
            {reliability.showIndicativeBanner && (
              <div className="text-[var(--accent)] font-bold pt-0.5">
                Indicative: size not verified
              </div>
            )}
          </div>
        )}
      </div>

      <div className="p-2.5 space-y-2.5 flex-1">
        {/* 1. Backdrop Media Strip */}
        <div className="rounded-[6px] border border-[var(--edge)] bg-[var(--panel)]/70 p-2 space-y-1.5">
          <div className="flex items-center justify-between">
            <span
              className="text-[12px] font-sans uppercase tracking-wider text-[var(--text-2)] flex items-center gap-1"
              title="Site photo or looping video used as the installation backdrop"
            >
              {photo?.type === "video" ? (
                <Film className="size-3 text-[var(--accent)]" />
              ) : (
                <ImageIcon className="size-3 text-[var(--accent)]" />
              )}
              <span>Site Backdrop</span>
            </span>
            {photo && (
              <button
                type="button"
                onClick={onRemovePhoto}
                className="text-[var(--text-2)] hover:text-[var(--bad)] p-0.5"
                title="Remove backdrop"
              >
                <Trash2 className="size-3" />
              </button>
            )}
          </div>

          <input
            ref={bgFileInputRef}
            type="file"
            accept="image/png, image/jpeg, image/jpg, image/webp, video/mp4, video/webm, video/quicktime"
            className="hidden"
            onChange={handleBgFileChange}
          />

          {photo ? (
            <div className="flex items-center justify-between bg-[var(--bg)] p-1.5 rounded border border-[var(--raised)] text-[12px] font-sans">
              <span className="truncate max-w-[140px] text-[var(--text)]">{photo.name}</span>
              <button
                type="button"
                disabled={isUploading}
                onClick={() => bgFileInputRef.current?.click()}
                className="text-[12px] uppercase px-1.5 py-0.5 rounded bg-[var(--raised)] hover:bg-[var(--raised)] text-[var(--accent)] border border-[var(--accent)]/30"
              >
                Replace
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isUploading}
              onClick={() => bgFileInputRef.current?.click()}
              className="w-full py-1.5 px-2 rounded border border-dashed border-[var(--edge)] hover:border-[var(--accent)] bg-[var(--bg)] text-[var(--text-2)] hover:text-[var(--accent)] text-[12px] font-sans flex items-center justify-center gap-1.5 transition-colors"
            >
              <Upload className="size-3 text-[var(--accent)]" />
              <span>{isUploading ? "Uploading..." : "Upload Site Photo / Video"}</span>
            </button>
          )}
        </div>

        {/* 2. Active Screen Build Sheet */}
        {screens.length > 0 && selectedScreen && bounds ? (
          <div className="space-y-2.5">
            {/* Screen Identity + Cabinet Grid Toggle */}
            <div className="rounded-[6px] border border-[var(--edge)] bg-[var(--panel)]/70 p-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-bold text-[var(--text)] truncate">
                  {selectedScreen.name}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !(selectedScreen.showCabinetGrid ?? true);
                      onUpdateScreen(selectedScreen.id, { showCabinetGrid: next });
                      if (next) {
                        onChecklistAction?.("grid");
                        logTimingEvent("cabinet_grid_toggled");
                      }
                    }}
                    className={`px-1.5 py-0.5 rounded border text-[12px] font-sans flex items-center gap-1 transition-colors ${
                      selectedScreen.showCabinetGrid ?? true
                        ? "bg-[var(--accent)]/15 border-[var(--accent)]/70 text-[var(--accent)] font-bold"
                        : "bg-[var(--raised)] border-[var(--edge)] text-[var(--text-2)]"
                    }`}
                    title="Toggle real cols × rows cabinet seam overlay through the perspective mesh"
                  >
                    <Grid3X3 className="size-2.5" />
                    <span>{buildSheet.size.cols}×{buildSheet.size.rows}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onResetPerspective(selectedScreen.id)}
                    className="p-1 rounded bg-[var(--raised)] hover:bg-[var(--raised)] border border-[var(--edge)] text-[var(--accent)]"
                    title="Reset warp to rectangle"
                  >
                    <RotateCcw className="size-2.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateScreen(selectedScreen.id, { visible: !selectedScreen.visible })
                    }
                    className="p-1 rounded text-[var(--text-2)] hover:text-[var(--text)]"
                    title={selectedScreen.visible ? "Hide" : "Show"}
                  >
                    {selectedScreen.visible ? (
                      <Eye className="size-3" />
                    ) : (
                      <EyeOff className="size-3 text-[var(--accent)]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveLedScreen(selectedScreen.id)}
                    className="p-1 rounded text-[var(--text-2)] hover:text-[var(--bad)]"
                    title="Delete screen"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              </div>
            </div>

            {/* 3. Product Picker (Searchable + Typical Disclaimer + Catalog Manager) */}
            <div className="rounded-[6px] border border-[var(--edge)] bg-[var(--panel)]/70 p-2 space-y-1.5 relative">
              <div className="flex items-center justify-between">
                <span
                  className="text-[12px] font-sans uppercase tracking-wider text-[var(--text-2)] flex items-center gap-1"
                  title="Select real LED cabinet hardware to compute exact buildable size, resolution, power & weight"
                >
                  <Database className="size-3 text-[var(--accent)]" />
                  <span>LED Product</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowCatalogModal(true)}
                  className="text-[12px] font-sans text-[var(--accent)] hover:underline"
                >
                  Edit Catalog
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowProductList(!showProductList)}
                className="w-full text-left bg-[var(--bg)] hover:bg-[var(--panel)] border border-[var(--edge)] rounded p-1.5 transition-colors"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[12px] font-semibold text-[var(--text)] truncate">
                    {activeProduct.name}
                  </span>
                  <span className="text-[12px] font-sans uppercase px-1 py-0.2 rounded bg-[var(--raised)] text-[var(--accent)] shrink-0">
                    {activeProduct.environment}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[12px] font-sans text-[var(--text-2)] mt-0.5">
                  <span>
                    P{activeProduct.pitchMm.toFixed(2)} · {activeProduct.nits.toLocaleString()} nits · {activeProduct.cabinetMm.w}×{activeProduct.cabinetMm.h}mm
                  </span>
                </div>
              </button>

              {activeProduct.isTypical && (
                <div className="text-[12px] font-sans text-[var(--accent)]/90 leading-tight">
                  Typical spec — confirm with supplier datasheet
                </div>
              )}

              {showProductList && (
                <div className="rounded-[6px] border border-[var(--accent)]/40 bg-[var(--bg)] p-1.5 space-y-1.5">
                  <div className="relative">
                    <Search className="size-3 text-[var(--text-2)] absolute left-2 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search pitch, nits, indoor..."
                      className="w-full pl-6 pr-2 py-1 rounded bg-[var(--panel)] border border-[var(--edge)] text-[12px] font-sans text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1">
                    {filteredProducts.map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => {
                          onUpdateScreen(selectedScreen.id, {
                            productId: prod.id,
                            pitchMm: prod.pitchMm,
                          });
                          setShowProductList(false);
                          onChecklistAction?.("product");
                          logTimingEvent("product_chosen");
                        }}
                        className={`w-full text-left p-1.5 rounded text-[12px] border transition-colors ${
                          prod.id === activeProduct.id
                            ? "bg-[var(--accent)]/15 border-[var(--accent)] text-white"
                            : "bg-[var(--panel)] border-[var(--raised)] text-[var(--text-2)] hover:text-white"
                        }`}
                      >
                        <div className="flex justify-between font-semibold">
                          <span className="truncate">{prod.name}</span>
                          <span className="font-sans text-[var(--accent)]">
                            {prod.nits} nits
                          </span>
                        </div>
                        <div className="text-[12px] font-sans text-[var(--text-2)]">
                          {prod.cabinetMm.w}×{prod.cabinetMm.h}mm · {prod.cabinetPx.w}×{prod.cabinetPx.h}px · {prod.environment}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 4. Size & Set Scale (Quick + Reference + Homography) */}
            <div className="rounded-[6px] border border-[var(--edge)] bg-[var(--panel)]/70 p-2 space-y-2">
              <div className="flex items-center justify-between text-[12px] font-sans uppercase tracking-wider text-[var(--text-2)]">
                <span
                  className="flex items-center gap-1"
                  title="Target size in mm. Snaps to whole hardware cabinets automatically."
                >
                  <Ruler className="size-3 text-[var(--accent)]" />
                  <span>Size & Set Scale (mm)</span>
                </span>
                {currentShape === "flat" && photo && (
                  <button
                    type="button"
                    onClick={handleAutoHomographyAspect}
                    className="text-[12px] text-[var(--accent)] hover:underline"
                    title="Recover true aspect ratio from the 4 perspective corners"
                  >
                    Auto-Ratio
                  </button>
                )}
              </div>

              {homographyNote && (
                <div className="text-[12px] font-sans text-[var(--accent)] bg-[var(--accent)]/10 border border-[var(--accent)]/30 rounded px-1.5 py-1">
                  {homographyNote}
                </div>
              )}

              {/* Target Width / Lock / Height */}
              <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-1.5 text-[12px] font-sans">
                <div>
                  <label htmlFor="target-width-mm" className="text-[12px] text-[var(--text-2)] uppercase block mb-0.5">
                    Target W (mm)
                  </label>
                  <input
                    id="target-width-mm"
                    type="text"
                    inputMode="numeric"
                    value={draftWidth}
                    onChange={(e) => setDraftWidth(e.target.value)}
                    onBlur={() => commitWidth(draftWidth)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitWidth(draftWidth);
                    }}
                    className="w-full px-1.5 py-1 rounded bg-[var(--bg)] border border-[var(--edge)] text-[var(--text)] text-[12px] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div className="pb-0.5">
                  <button
                    type="button"
                    onClick={() => setIsAspectRatioLocked(!isAspectRatioLocked)}
                    className={`p-1 rounded border transition-colors ${
                      isAspectRatioLocked
                        ? "bg-[var(--accent)]/15 border-[var(--accent)]/70 text-[var(--accent)]"
                        : "bg-[var(--bg)] border-[var(--edge)] text-[var(--text-2)]"
                    }`}
                    title={isAspectRatioLocked ? "Aspect Locked" : "Aspect Unlocked"}
                    aria-label={isAspectRatioLocked ? "Unlock aspect ratio" : "Lock aspect ratio"}
                  >
                    {isAspectRatioLocked ? <Lock className="size-2.5" /> : <Unlock className="size-2.5" />}
                  </button>
                </div>

                <div>
                  <label htmlFor="target-height-mm" className="text-[12px] text-[var(--text-2)] uppercase block mb-0.5">
                    Target H (mm)
                  </label>
                  <input
                    id="target-height-mm"
                    type="text"
                    inputMode="numeric"
                    value={draftHeight}
                    onChange={(e) => setDraftHeight(e.target.value)}
                    onBlur={() => commitHeight(draftHeight)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitHeight(draftHeight);
                    }}
                    className="w-full px-1.5 py-1 rounded bg-[var(--bg)] border border-[var(--edge)] text-[var(--text)] text-[12px] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              {/* Requested vs Buildable live callout */}
              <div className="text-[12px] font-sans bg-[var(--bg)] border border-[var(--raised)] rounded px-2 py-1 text-[var(--text-2)]">
                Drew{" "}
                <span className="text-[var(--text)]">
                  {buildSheet.size.requestedWidthMm.toLocaleString()} ×{" "}
                  {buildSheet.size.requestedHeightMm.toLocaleString()} mm
                </span>{" "}
                → buildable{" "}
                <span className="text-[var(--accent)] font-bold">
                  {buildSheet.size.buildableWidthMm.toLocaleString()} ×{" "}
                  {buildSheet.size.buildableHeightMm.toLocaleString()} mm
                </span>
              </div>

              {(validationError || !buildResult.ok) && (
                <div className="text-[12px] font-sans bg-[var(--raised)] border border-[var(--bad)] text-[var(--bad)] rounded px-2 py-1">
                  {validationError || (!buildResult.ok ? buildResult.error.message : "")}
                </div>
              )}

              {buildSheet.nearest169Option && (
                <div className="text-[12px] font-sans bg-[var(--bg)] border border-[var(--accent)]/30 rounded px-2 py-1 flex items-center justify-between gap-1">
                  <span className="text-[var(--text-2)]">
                    Nearest 16:9 ({buildSheet.nearest169Option.cols}×{buildSheet.nearest169Option.rows}):{" "}
                    <strong className="text-[var(--accent)]">
                      {buildSheet.nearest169Option.resolutionW}×{buildSheet.nearest169Option.resolutionH}px
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateScreen(selectedScreen.id, { productId: "typical-indoor-p094" });
                      onUpdatePhysicalSpec?.(selectedScreen.id, {
                        widthMm: buildSheet.nearest169Option!.buildableWidthMm,
                        heightMm: buildSheet.nearest169Option!.buildableHeightMm,
                      });
                    }}
                    className="text-[var(--accent)] underline shrink-0"
                  >
                    Use 16:9
                  </button>
                </div>
              )}

              {/* Reference Line Scale from Photo */}
              {photo && onStartReferenceScale && (
                <div className="pt-1 border-t border-[var(--edge)] space-y-1">
                  <div className="flex items-center justify-between text-[12px] font-sans text-[var(--text-2)]">
                    <span>Calibrate from photo object:</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <select
                      aria-label="Calibration reference object"
                      value={refPresetLabel}
                      onChange={(e) => {
                        const found = REFERENCE_OBJECT_PRESETS.find((p) => p.id === e.target.value);
                        if (found) {
                          setRefPresetLabel(found.id);
                          setRefPresetMm(found.mm);
                        }
                      }}
                      className="flex-1 px-1.5 py-1 rounded bg-[var(--bg)] border border-[var(--edge)] text-[12px] font-sans text-[var(--text)]"
                    >
                      {REFERENCE_OBJECT_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label} ({p.mm}mm)
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => onStartReferenceScale(refPresetMm, refPresetLabel)}
                      className={`px-2 py-1 rounded text-[12px] font-sans font-bold flex items-center gap-1 border transition-colors ${
                        isReferenceScaleMode
                          ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]"
                          : "bg-[var(--raised)] text-[var(--accent)] border-[var(--accent)]/40 hover:bg-[var(--accent)]/15"
                      }`}
                      title="Draw a line over a known object in the photo to calibrate real-world scale"
                    >
                      <Crosshair className="size-3" />
                      <span>{isReferenceScaleMode ? "Drawing..." : "Draw Line"}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Contextual Shape Modifiers: Real 3D Arc Geometry (Part 3) */}
            {currentShape === "curved" && selectedScreen.geometry.type === "curved" && (() => {
              const geom = selectedScreen.geometry;
              const direction: ArcDirection =
                geom.arcDirection ?? (geom.curveMode === "outside" || (geom.curveIntensity ?? -35) > 0 ? "convex" : "concave");
              const radiusMm = geom.radiusMm ?? 6000;
              const arc = computeArcSpec({
                arcLengthMm: buildSheet.size.buildableWidthMm,
                rows: buildSheet.size.rows,
                cabW: activeProduct.cabinetMm.w,
                cabH: activeProduct.cabinetMm.h,
                radiusMm,
                direction,
              });
              const maxLock = activeProduct.maxLockAngleDeg ?? 7.5;
              const minSafeRM = Math.max(
                1.5,
                Math.ceil((arc.arcLengthMm / Math.PI) / 100) / 10
              );
              const radiusTooTight =
                activeProduct.minCurveRadiusM !== undefined &&
                arc.radiusMm / 1000 < activeProduct.minCurveRadiusM;
              const angleExceeded = arc.anglePerCabinetDeg > maxLock;

              return (
                <div className="rounded-[6px] border border-[var(--accent)]/40 bg-[var(--accent)]/5 p-2 space-y-2">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-bold text-[var(--accent)] flex items-center gap-1 font-sans uppercase">
                      <Spline className="size-3" />
                      Arc Geometry
                    </span>
                    <span className="font-sans text-[var(--accent)] font-bold">
                      R = {(arc.radiusMm / 1000).toFixed(1)} m · {arc.centralAngleDeg.toFixed(1)}°
                    </span>
                  </div>

                  {/* Direction + Radius (m) */}
                  <div className="grid grid-cols-3 gap-1">
                    {(["concave", "convex"] as const).map((dir) => (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => {
                          const nextArc = computeArcSpec({
                            arcLengthMm: buildSheet.size.buildableWidthMm,
                            rows: buildSheet.size.rows,
                            cabW: activeProduct.cabinetMm.w,
                            cabH: activeProduct.cabinetMm.h,
                            radiusMm: arc.radiusMm,
                            direction: dir,
                          });
                          onUpdateScreen(selectedScreen.id, {
                            geometry: {
                              ...geom,
                              arcDirection: dir,
                              curveMode: dir === "concave" ? "inside" : "outside",
                              curveIntensity: dir === "concave" ? -Math.abs(geom.curveIntensity || 35) : Math.abs(geom.curveIntensity || 35),
                              radiusMm: nextArc.radiusMm,
                              centralAngleDeg: nextArc.centralAngleDeg,
                            },
                          });
                        }}
                        className={`py-1 rounded text-[12px] font-sans border capitalize ${
                          direction === dir
                            ? "bg-[var(--accent)]/20 border-[var(--accent)] text-[var(--accent)] font-bold"
                            : "bg-[var(--panel)] border-[var(--edge)] text-[var(--text-2)]"
                        }`}
                      >
                        {dir}
                      </button>
                    ))}
                    <div className="flex items-center bg-[var(--bg)] border border-[var(--edge)] rounded px-1">
                      <input
                        type="number"
                        step={0.1}
                        min={minSafeRM}
                        max={50}
                        value={Number((arc.radiusMm / 1000).toFixed(1))}
                        onChange={(e) => {
                          const rM = parseFloat(e.target.value);
                          if (!Number.isFinite(rM) || rM <= 0.3) return;
                          const newRMm = rM * 1000;
                          const nextArc = computeArcSpec({
                            arcLengthMm: buildSheet.size.buildableWidthMm,
                            rows: buildSheet.size.rows,
                            cabW: activeProduct.cabinetMm.w,
                            cabH: activeProduct.cabinetMm.h,
                            radiusMm: newRMm,
                            direction,
                          });
                          onUpdateScreen(selectedScreen.id, {
                            geometry: {
                              ...geom,
                              radiusMm: nextArc.radiusMm,
                              centralAngleDeg: nextArc.centralAngleDeg,
                              arcDirection: direction,
                            },
                          });
                        }}
                        className="w-full bg-transparent text-[12px] font-sans text-[var(--text)] focus:outline-none text-right"
                        title="Arc radius in metres"
                      />
                      <span className="text-[12px] font-sans text-[var(--text-2)] ml-0.5">m</span>
                    </div>
                  </div>

                  {/* Smooth Radius Slider & Quick Presets */}
                  <div className="space-y-1">
                    <input
                      type="range"
                      aria-label="Arc radius in metres"
                      min={minSafeRM}
                      max={30}
                      step={0.1}
                      value={Math.min(30, Math.max(minSafeRM, Number((arc.radiusMm / 1000).toFixed(1))))}
                      onChange={(e) => {
                        const newRMm = parseFloat(e.target.value) * 1000;
                        const nextArc = computeArcSpec({
                          arcLengthMm: buildSheet.size.buildableWidthMm,
                          rows: buildSheet.size.rows,
                          cabW: activeProduct.cabinetMm.w,
                          cabH: activeProduct.cabinetMm.h,
                          radiusMm: newRMm,
                          direction,
                        });
                        onUpdateScreen(selectedScreen.id, {
                          geometry: {
                            ...geom,
                            radiusMm: nextArc.radiusMm,
                            centralAngleDeg: nextArc.centralAngleDeg,
                            arcDirection: direction,
                          },
                        });
                      }}
                      className="w-full accent-[var(--accent)] cursor-pointer h-1.5 bg-[var(--bg)] rounded-[6px]"
                    />
                    <div className="flex items-center gap-1">
                      {[3, 6, 10, 15].map((presetM) => (
                        <button
                          key={presetM}
                          type="button"
                          onClick={() => {
                            const newRMm = presetM * 1000;
                            const nextArc = computeArcSpec({
                              arcLengthMm: buildSheet.size.buildableWidthMm,
                              rows: buildSheet.size.rows,
                              cabW: activeProduct.cabinetMm.w,
                              cabH: activeProduct.cabinetMm.h,
                              radiusMm: newRMm,
                              direction,
                            });
                            onUpdateScreen(selectedScreen.id, {
                              geometry: {
                                ...geom,
                                radiusMm: nextArc.radiusMm,
                                centralAngleDeg: nextArc.centralAngleDeg,
                                arcDirection: direction,
                              },
                            });
                          }}
                          className={`flex-1 py-0.5 rounded text-[12px] font-sans border ${
                            Math.abs(arc.radiusMm / 1000 - presetM) < 0.25
                              ? "bg-[var(--accent)]/20 border-[var(--accent)] text-[var(--accent)]"
                              : "bg-[var(--bg)] border-[var(--edge)] text-[var(--text-2)] hover:text-white"
                          }`}
                        >
                          {presetM}m
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Derived Arc Readout */}
                  <div className="grid grid-cols-3 gap-1 text-[12px] font-sans bg-[var(--bg)] p-1.5 rounded border border-[var(--raised)]">
                    <div>
                      <span className="text-[var(--text-2)] block text-[12px]">CHORD</span>
                      <span className="text-[var(--text)]">{Math.round(arc.chordWidthMm)}mm</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-2)] block text-[12px]">SAGITTA</span>
                      <span className="text-[var(--accent)]">{Math.round(arc.sagittaMm)}mm</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-2)] block text-[12px]">CAB ANGLE</span>
                      <span className={angleExceeded ? "text-[var(--bad)] font-bold" : "text-[var(--accent)]"}>
                        {arc.anglePerCabinetDeg.toFixed(1)}°
                      </span>
                    </div>
                  </div>

                  {(radiusTooTight || angleExceeded) && (
                    <div className="text-[12px] font-sans text-[var(--warn)] bg-[var(--raised)] border border-[var(--warn)] rounded p-1.5">
                      {radiusTooTight && (
                        <div>Radius {(arc.radiusMm / 1000).toFixed(1)}m &lt; product min {activeProduct.minCurveRadiusM}m.</div>
                      )}
                      {angleExceeded && (
                        <div>Cabinet angle {arc.anglePerCabinetDeg.toFixed(1)}° exceeds {maxLock}° lock limit.</div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {currentShape === "cylindrical" && selectedScreen.geometry.type === "cylindrical" && (() => {
              const cylGeom = selectedScreen.geometry;
              const spinDeg = Math.round(cylGeom.wrapAngleDeg ?? 0);
              return (
                <div className="rounded-[6px] border border-[var(--accent)]/40 bg-[var(--accent)]/5 p-2 space-y-1">
                  <div className="flex items-center justify-between text-[12px] font-sans">
                    <span className="text-[var(--accent)] font-bold">Column Spin</span>
                    <span>{spinDeg}°</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Column spin angle in degrees"
                    min={0}
                    max={360}
                    step={5}
                    value={spinDeg}
                    onChange={(e) =>
                      onUpdateScreen(selectedScreen.id, {
                        geometry: {
                          ...cylGeom,
                          wrapAngleDeg: parseInt(e.target.value, 10),
                        },
                      })
                    }
                    className="w-full accent-[var(--accent)] cursor-pointer h-1.5 bg-[var(--bg)] rounded-[6px]"
                  />
                </div>
              );
            })()}

            {currentShape === "custom" && (
              <div className="rounded-[6px] border border-[var(--accent)]/40 bg-[var(--accent)]/5 p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[12px] font-sans">
                  <span className="text-[var(--accent)] font-bold">
                    Polygon ({customPoints.length} pts)
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={customPoints.length <= 3}
                      onClick={() => onRemoveCustomPoint?.(selectedScreen.id)}
                      className="px-1.5 py-0.5 rounded bg-[var(--panel)] border border-[var(--edge)] text-[12px]"
                    >
                      <Minus className="size-2.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddCustomPoint?.(selectedScreen.id)}
                      className="px-1.5 py-0.5 rounded bg-[var(--accent)] text-[var(--accent-ink)] text-[12px] font-bold"
                    >
                      <Plus className="size-2.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(["triangle", "quad", "chevron", "hexagon"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onApplyCustomPreset?.(selectedScreen.id, p)}
                      className="py-0.5 rounded bg-[var(--panel)] border border-[var(--edge)] text-[12px] font-sans capitalize text-[var(--text-2)] hover:border-[var(--accent)]"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 5. LED Visual Content */}
            <div className="rounded-[6px] border border-[var(--edge)] bg-[var(--panel)]/70 p-2 space-y-1.5">
              <input
                ref={contentFileInputRef}
                type="file"
                accept="image/png, image/jpeg, image/jpg, image/webp, video/mp4, video/webm, video/quicktime"
                className="hidden"
                onChange={handleContentFileChange}
              />
              <div className="flex items-center justify-between text-[12px] font-sans uppercase text-[var(--text-2)]">
                <span className="flex items-center gap-1">
                  <Layers className="size-3 text-[var(--accent)]" />
                  <span>LED Content</span>
                </span>
                {selectedScreen.content && (
                  <button
                    type="button"
                    onClick={() => onRemoveLedContent(selectedScreen.id)}
                    className="text-[12px] text-[var(--bad)] hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={isUploading}
                onClick={() => contentFileInputRef.current?.click()}
                className="w-full py-1 px-2 rounded border border-dashed border-[var(--edge)] hover:border-[var(--accent)] bg-[var(--bg)] text-[var(--text-2)] hover:text-[var(--accent)] text-[12px] font-sans truncate"
              >
                {selectedScreen.content
                  ? `Replace: ${selectedScreen.content.name}`
                  : "Upload Artwork / Video onto Screen"}
              </button>
            </div>

            {/* 6. Lighting Honesty (4 Honest Environments + Real Product Nits) */}
            <div className="rounded-[6px] border border-[var(--edge)] bg-[var(--panel)]/70 p-2 space-y-1.5">
              <div className="flex items-center justify-between text-[12px] font-sans uppercase text-[var(--text-2)]">
                <span
                  className="flex items-center gap-1"
                  title="Physically based simulation using the selected product's real nits against ambient light"
                >
                  <Sun className="size-3 text-[var(--accent)]" />
                  <span>Lighting (Physically Based)</span>
                </span>
                <span className="text-[var(--accent)] font-bold">
                  {activeProduct.nits.toLocaleString()} nits
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1">
                {[
                  { id: "indoor_dark" as const, label: "Indoor / Stage", icon: Moon },
                  { id: "indoor_windows" as const, label: "Indoor Windows", icon: Building2 },
                  { id: "outdoor_shade" as const, label: "Outdoor Shade", icon: CloudSun },
                  { id: "direct_sun" as const, label: "Direct Sun", icon: Sun },
                ].map(({ id, label, icon: Icon }) => {
                  const active = lightingEnv === id;
                  const rec = LIGHTING_ENVIRONMENTS[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() =>
                        onUpdateScreen(selectedScreen.id, {
                          lightingEnv: id,
                          blackLevel: rec.ambientWashoutPct,
                        })
                      }
                      className={`py-1 px-1.5 rounded text-[12px] font-sans border flex items-center gap-1 transition-colors ${
                        active
                          ? "bg-[var(--accent)]/20 border-[var(--accent)] text-[var(--accent)] font-bold"
                          : "bg-[var(--bg)] border-[var(--edge)] text-[var(--text-2)] hover:text-[var(--text)]"
                      }`}
                      title={`Recommended: ${rec.minNits.toLocaleString()}–${rec.maxNits.toLocaleString()} nits`}
                    >
                      <Icon className="size-2.5 shrink-0" />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 6B. Occlusion Masks ("Hide behind object") */}
            <div className="rounded-[6px] border border-[var(--edge)] bg-[var(--panel)]/70 p-2 space-y-1.5">
              <div className="flex items-center justify-between text-[12px] font-sans uppercase text-[var(--text-2)]">
                <span>Occlusion Masks</span>
                <span className="text-[var(--text-2)]">
                  {(selectedScreen.occlusionMasks ?? []).length} active
                </span>
              </div>
              <button
                type="button"
                onClick={() => onToggleOcclusionMode?.()}
                className={`w-full py-1.5 px-2 rounded text-[12px] font-sans border transition-colors ${
                  isOcclusionMode
                    ? "bg-[var(--accent)]/20 border-[var(--accent)] text-[var(--accent)] font-bold"
                    : "bg-[var(--bg)] border-[var(--edge)] text-[var(--text)] hover:border-[var(--accent)]"
                }`}
              >
                {isOcclusionMode ? "Drawing Mask (Click Finish on Canvas)" : "Hide behind object"}
              </button>
              {(selectedScreen.occlusionMasks ?? []).length > 0 && (
                <div className="space-y-1 pt-1">
                  {(selectedScreen.occlusionMasks ?? []).map((mask, idx) => (
                    <div
                      key={mask.id}
                      className="flex items-center justify-between gap-2 bg-[var(--bg)] border border-[var(--edge)] rounded px-2 py-1 text-[12px] font-sans"
                    >
                      <span className="text-[var(--text-2)] shrink-0">
                        Mask {idx + 1} ({mask.points.length}p)
                      </span>
                      <div className="flex items-center gap-1 flex-1">
                        <span className="text-[12px] text-[var(--text-2)]">Feather</span>
                        <input
                          type="range"
                          aria-label={`Feather mask ${idx + 1}`}
                          min={0}
                          max={4}
                          step={0.5}
                          value={mask.featherPx ?? 0}
                          onChange={(e) =>
                            onUpdateOcclusionMaskFeather?.(
                              selectedScreen.id,
                              mask.id,
                              Number(e.target.value)
                            )
                          }
                          className="w-full accent-[var(--accent)]"
                        />
                        <span className="text-[var(--text)] w-6 text-right">
                          {mask.featherPx ?? 0}px
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveOcclusionMask?.(selectedScreen.id, mask.id)}
                        className="text-[var(--text-2)] hover:text-[var(--bad)]"
                        title="Remove mask"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 7. Structured Build Sheet Readout (Right-Aligned Monospace, 1 Unit Per Line) */}
            <div className="rounded-[6px] border border-[var(--accent)]/40 bg-[var(--bg)] p-2.5 space-y-2 text-[12px]">
              <div className="flex items-center justify-between border-b border-[var(--edge)] pb-1">
                <span className="font-sans font-bold uppercase text-[var(--accent)]">
                  Buildable Specs
                </span>
                <span className="font-sans text-[12px] text-[var(--text-2)]">
                  {buildSheet.size.aspectFraction} ({buildSheet.size.aspectDecimal}:1)
                </span>
              </div>

              <div className="space-y-1 font-sans">
                <div className="flex justify-between">
                  <span className="text-[var(--text-2)]">Size</span>
                  <span className="text-right text-[var(--text)]">
                    {buildSheet.size.buildableWidthMm} × {buildSheet.size.buildableHeightMm} mm
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-2)]">Cabinets</span>
                  <span className="text-right text-[var(--accent)]">
                    {buildSheet.size.cols} × {buildSheet.size.rows} ({buildSheet.size.cabinetCount} pcs)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-2)]">Area</span>
                  <span className="text-right text-[var(--text)]">
                    {buildSheet.size.areaM2.toFixed(2)} m²
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-2)]">Pixels</span>
                  <span className="text-right text-[var(--text)]">
                    {buildSheet.pixels.resolutionW.toLocaleString()} ×{" "}
                    {buildSheet.pixels.resolutionH.toLocaleString()} px
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-2)]">Standard</span>
                  <span className="text-right text-[var(--text-2)]">
                    {buildSheet.pixels.nearestStandard.relation}{" "}
                    {buildSheet.pixels.nearestStandard.name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-2)]">Power (Max)</span>
                  <span className="text-right text-[var(--accent)]">
                    {buildSheet.power.maxKw.toFixed(2)} kW
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-2)]">Power (Typ)</span>
                  <span className="text-right text-[var(--text)]">
                    {buildSheet.power.typicalKw.toFixed(2)} kW ({buildSheet.power.circuits} circ)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-2)]">Heat</span>
                  <span className="text-right text-[var(--text-2)]">
                    {buildSheet.power.heatBtuPerHourMax.toLocaleString()} BTU/h
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-2)]">Weight</span>
                  <span className="text-right text-[var(--text)]">
                    {buildSheet.weight.totalKg.toFixed(1)} kg ({buildSheet.weight.kgPerM2Total} kg/m²)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-2)]">Data Ports</span>
                  <span className="text-right text-[var(--accent)]">
                    {buildSheet.data.portsNeeded} ports ({buildSheet.data.controllersCount} ctrl)
                  </span>
                </div>
                <div className="flex justify-between">
                  <span
                    className="text-[var(--text-2)] flex items-center gap-0.5"
                    title="Rule of thumb: minimum = pitch in metres, comfortable = 2–3×"
                  >
                    <span>Viewing</span>
                    <HelpCircle className="size-2.5" />
                  </span>
                  <span className="text-right text-[var(--text)]">
                    {buildSheet.viewingDistance.minMeters}m – {buildSheet.viewingDistance.comfortableMaxMeters}m
                  </span>
                </div>
              </div>

              {/* Warnings Engine */}
              {buildSheet.warnings.length > 0 && (
                <div className="space-y-1 pt-1.5 border-t border-[var(--edge)]">
                  {buildSheet.warnings.map((w) => (
                    <div
                      key={w.code}
                      className={`p-1.5 rounded border text-[12px] leading-snug flex items-start gap-1.5 ${
                        w.severity === "error"
                          ? "bg-rose-950/50 border-rose-700/60 text-[var(--bad)]"
                          : "bg-amber-950/40 border-amber-700/50 text-[var(--warn)]"
                      }`}
                    >
                      <AlertTriangle className="size-3 shrink-0 mt-0.5" />
                      <span>{w.message}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Pitch Action Buttons: Copy Specs, Export PDF, Share Link */}
              <div className="grid grid-cols-3 gap-1 pt-1.5 border-t border-[var(--edge)]">
                <button
                  type="button"
                  onClick={handleCopyQuotation}
                  className="py-1.5 px-1 rounded bg-[var(--panel)] hover:bg-[var(--raised)] border border-[var(--edge)] text-[12px] font-sans text-[var(--text)] flex items-center justify-center gap-1"
                >
                  {copiedBOM ? <Check className="size-3 text-[var(--ok)]" /> : <Copy className="size-3 text-[var(--accent)]" />}
                  <span>{copiedBOM ? "Copied" : "Copy"}</span>
                </button>
                <button
                  type="button"
                  disabled={!photo || pdfExporting}
                  onClick={handleExportPdf}
                  className="py-1.5 px-1 rounded bg-[var(--panel)] hover:bg-[var(--raised)] border border-[var(--edge)] disabled:opacity-40 text-[12px] font-sans text-[var(--text)] flex items-center justify-center gap-1"
                >
                  <FileText className="size-3 text-[var(--accent)]" />
                  <span>{pdfExporting ? "..." : "PDF"}</span>
                </button>
                <button
                  type="button"
                  disabled={!photo}
                  onClick={handleCreateShare}
                  className="py-1.5 px-1 rounded bg-[var(--accent)] hover:bg-[var(--accent)]/90 disabled:opacity-40 text-[var(--bg)] text-[12px] font-sans font-bold flex items-center justify-center gap-1"
                >
                  <Share2 className="size-3" />
                  <span>Share</span>
                </button>
              </div>

              {shareInfo && (
                <div className="rounded bg-[var(--panel)] border border-[var(--accent)]/40 p-1.5 space-y-1 text-[12px] font-sans">
                  <div className="flex items-center justify-between text-[var(--accent)]">
                    <span>View-only link copied!</span>
                    <button
                      type="button"
                      onClick={async () => {
                        const { revokeShareLink } = await import("@/lib/share/shareStorage");
                        revokeShareLink(shareInfo.id);
                        setShareInfo(null);
                      }}
                      className="text-[var(--bad)] hover:underline"
                    >
                      Revoke
                    </button>
                  </div>
                  <a
                    href={shareInfo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block truncate text-[var(--text-2)] underline hover:text-white"
                  >
                    {shareInfo.url}
                  </a>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="text-center py-8 space-y-2">
            <p className="text-[12px] font-sans text-[var(--text-2)]">[No display selected]</p>
            <button
              type="button"
              onClick={onAddLedScreen}
              className="px-3 py-1.5 rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] font-sans text-[12px] font-bold uppercase tracking-wider flex items-center justify-center gap-1 mx-auto"
            >
              <Plus className="size-3" />
              <span>Add Display</span>
            </button>
          </div>
        )}
      </div>

      {/* Hardware Catalog Manager Modal (Add / Edit / Import / Export JSON & CSV) */}
      {showCatalogModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[var(--panel)] border border-[var(--edge)] rounded-[6px] max-w-lg w-full p-5 text-[var(--text)] space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-sans font-bold text-sm uppercase text-[var(--accent)]">
                Dealer Hardware Catalog ({catalog.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowCatalogModal(false)}
                className="text-[13px] font-sans text-[var(--text-2)] hover:text-white"
              >
                Close
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <input
                ref={catalogImportRef}
                type="file"
                accept=".json,.csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    try {
                      const txt = String(reader.result || "");
                      const imported = file.name.endsWith(".csv")
                        ? importCatalogFromCsv(txt)
                        : importCatalogFromJson(txt);
                      setCatalog(imported);
                      saveCatalog(imported);
                      setCatalogStatus(`Imported ${imported.length} products.`);
                    } catch (err: unknown) {
                      setCatalogStatus(err instanceof Error ? err.message : "Import failed.");
                    }
                  };
                  reader.readAsText(file);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => catalogImportRef.current?.click()}
                className="px-2.5 py-1 rounded bg-[var(--raised)] border border-[var(--edge)] text-[12px] font-sans hover:border-[var(--accent)]"
              >
                Import JSON / CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([exportCatalogToJson(catalog)], { type: "application/json" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "ledview-catalog.json";
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-2.5 py-1 rounded bg-[var(--raised)] border border-[var(--edge)] text-[12px] font-sans hover:border-[var(--accent)]"
              >
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([exportCatalogToCsv(catalog)], { type: "text/csv" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "ledview-catalog.csv";
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-2.5 py-1 rounded bg-[var(--raised)] border border-[var(--edge)] text-[12px] font-sans hover:border-[var(--accent)]"
              >
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setCatalog(DEFAULT_CATALOG);
                  saveCatalog(DEFAULT_CATALOG);
                  setCatalogStatus("Reset to typical defaults.");
                }}
                className="px-2.5 py-1 rounded bg-[var(--raised)] border border-[var(--edge)] text-[12px] font-sans text-[var(--accent)]"
              >
                Reset Defaults
              </button>
            </div>

            {catalogStatus && (
              <div className="text-[12px] font-sans text-[var(--accent)]">{catalogStatus}</div>
            )}

            <div className="space-y-1.5">
              {catalog.map((p) => (
                <div
                  key={p.id}
                  className="p-2 rounded bg-[var(--bg)] border border-[var(--edge)] text-[12px] font-sans flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[var(--text)] truncate">{p.name}</div>
                    <div className="text-[var(--text-2)]">
                      {p.cabinetMm.w}×{p.cabinetMm.h}mm · {p.cabinetPx.w}×{p.cabinetPx.h}px · P{p.pitchMm.toFixed(2)} · {p.nits} nits · {p.ip}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <select
                      value={p.environment}
                      onChange={(e) => {
                        const updated = catalog.map((item) =>
                          item.id === p.id
                            ? { ...item, environment: e.target.value as ProductEnvironment, isTypical: false }
                            : item
                        );
                        setCatalog(updated);
                        saveCatalog(updated);
                      }}
                      className="bg-[var(--panel)] border border-[var(--edge)] rounded px-1 py-0.5 text-[12px]"
                    >
                      <option value="indoor">indoor</option>
                      <option value="outdoor">outdoor</option>
                      <option value="transparent">transparent</option>
                      <option value="flexible">flexible</option>
                    </select>
                    <input
                      type="number"
                      value={p.nits}
                      onChange={(e) => {
                        const n = parseInt(e.target.value, 10) || 1000;
                        const updated = catalog.map((item) =>
                          item.id === p.id ? { ...item, nits: n, isTypical: false } : item
                        );
                        setCatalog(updated);
                        saveCatalog(updated);
                      }}
                      className="w-14 bg-[var(--panel)] border border-[var(--edge)] rounded px-1 py-0.5 text-[12px] text-right"
                      title="Nits"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
