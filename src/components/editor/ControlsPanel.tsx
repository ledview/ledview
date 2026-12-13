"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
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
import { FirstRunTour } from "@/components/editor/FirstRunTour";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import { markContentStage } from "@/lib/perf/contentMarks";
import {
  formatArea,
  formatCurrencyAmount,
  formatDimensionsPair,
  loadUserSettings,
  saveUserSettings,
  type AreaUnit,
  type CurrencyCode,
  type LengthUnit,
  type NumberLocaleFormat,
  type UserSettings,
} from "@/config/units";
import type { PricingBasis } from "@/lib/hardware/distribution";
import {
  loadDealerProfile,
  saveDealerProfile,
  type DealerProfile,
} from "@/lib/export/dealerProfile";
import type { PdfTemplateMode, ProposalOptionEntry } from "@/lib/export/pdfProposal";
import { downloadBlob, generateExportFileName } from "@/lib/export/exportEngine";
import {
  Upload,
  Trash2,
  Sliders,
  RotateCcw,
  Spline,
  Sun,
  Moon,
  Building2,
  Ruler,
  Minus,
  Lock,
  LockOpen,
  Copy,
  Check,
  CheckCircle2,
  Plus,
  Grid3X3,
  FileText,
  Share2,
  AlertTriangle,
  Search,
  Database,
  Crosshair,
  CloudSun,
  ChevronDown,
} from "lucide-react";
import {
  getGeometryBounds,
  getGeometryShapeType,
} from "@/lib/perspective";
import { computeArcSpec, type ArcDirection } from "@/lib/geometry/arcMath";
import { solveSafeCurvedArcPose } from "@/lib/geometry/curvedPose";
import {
  checkColumnSilhouetteAspectMismatch,
  clampEllipseOpenness,
  computeColumnPhysicalModel,
  defaultEllipseOpennessFromPhoto,
  matchColumnCornersToRatio,
  snapCircumferenceToCabinets,
  snapDiameterToCabinets,
} from "@/lib/geometry/columnMath";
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

export type ControlsTabId = "quote" | "look" | "advanced";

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
  uploadProgress?: { fileName: string; stage: string; pct: number } | null;
  isPlanMode?: boolean;
  onStartPlanMode?: () => void;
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
  requestedActionNonce?: { action: "scale" | "share"; nonce: number } | null;
}

const CORNER_HUMAN_NAMES: Record<string, string> = {
  TL: "Corner 1 (top-left)",
  TR: "Corner 2 (top-right)",
  BR: "Corner 3 (bottom-right)",
  BL: "Corner 4 (bottom-left)",
  ST: "Corner fold top",
  SB: "Corner fold bottom",
};

export const ControlsPanel: React.FC<ControlsPanelProps> = React.memo(function ControlsPanel({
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
  uploadProgress = null,
  isPlanMode = false,
  onStartPlanMode,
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
  requestedActionNonce = null,
}) {
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const contentFileInputRef = useRef<HTMLInputElement | null>(null);
  const catalogImportRef = useRef<HTMLInputElement | null>(null);
  const widthInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<ControlsTabId>("quote");
  const [userSettings, setUserSettings] = useState<UserSettings>(() => loadUserSettings());
  const [showWhyAccuracy, setShowWhyAccuracy] = useState(false);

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
  const [threePhaseBalancing, setThreePhaseBalancing] = useState<boolean>(true);
  const [pricingBasis, setPricingBasis] = useState<PricingBasis>("cabinet");
  const [unitPriceDraft, setUnitPriceDraft] = useState<string>("");
  const [pdfTemplate, setPdfTemplate] = useState<PdfTemplateMode>("detailed");
  const [dealerProfile, setDealerProfile] = useState<DealerProfile>(() => loadDealerProfile());
  const [compareProductIds, setCompareProductIds] = useState<string[]>([]);
  const [extraExportBusy, setExtraExportBusy] = useState<string | null>(null);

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

  useEffect(() => {
    setDraftWidth(String(physicalSpec.widthMm));
  }, [physicalSpec.widthMm]);

  useEffect(() => {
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

  const customPolygonMm: Point2DMm[] | undefined = useMemo(() => {
    if (
      currentShape !== "custom" ||
      !bounds ||
      customPoints.length < 3 ||
      bounds.width <= 0 ||
      bounds.height <= 0
    ) {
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

  const parsedUnitRate = parseFloat(unitPriceDraft);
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
      viewingMultiplierMin: userSettings.viewingMultiplierMin,
      viewingMultiplierMax: userSettings.viewingMultiplierMax,
      operatingBrightnessPct: selectedScreen?.brightness ?? 100,
      brightnessPowerExponent: userSettings.brightnessPowerExponent,
      sparePct: userSettings.defaultSparePct,
      threePhaseBalancing,
      pricingBasis,
      unitPriceOverride: Number.isFinite(parsedUnitRate) && parsedUnitRate > 0 ? parsedUnitRate : undefined,
      taxRatePct: userSettings.taxRatePct,
      currency: userSettings.currency,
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
    selectedScreen?.brightness,
    userSettings.viewingMultiplierMin,
    userSettings.viewingMultiplierMax,
    userSettings.brightnessPowerExponent,
    userSettings.defaultSparePct,
    threePhaseBalancing,
    pricingBasis,
    parsedUnitRate,
    userSettings.taxRatePct,
    userSettings.currency,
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
        p.environment.toLowerCase().includes(q) ||
        String(p.pitchMm).includes(q) ||
        String(p.nits).includes(q)
    );
  }, [catalog, productSearch]);

  const handleUpdateUserSettings = (patch: Partial<UserSettings>) => {
    const next = { ...userSettings, ...patch };
    setUserSettings(next);
    saveUserSettings(next);
  };

  const handleBgFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await onPhotoUpload(file);
    }
    e.target.value = "";
  };

  const handleContentFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && selectedScreen) {
      markContentStage("file_chosen", file.name);
      await onLedContentUpload(selectedScreen.id, file);
      markContentStage("inspector_render");
    }
    e.target.value = "";
  };

  const commitWidth = () => {
    if (!selectedScreen) return;
    const val = parseFloat(draftWidth);
    if (!Number.isFinite(val) || val <= 0 || val > 100_000) {
      setValidationError("Width must be between 1 and 100,000 mm.");
      setDraftWidth(String(physicalSpec.widthMm));
      return;
    }
    setValidationError(null);
    if (val !== physicalSpec.widthMm) {
      if (isAspectRatioLocked && physicalSpec.widthMm > 0) {
        const newH = Math.max(
          100,
          Math.round(val / (physicalSpec.widthMm / physicalSpec.heightMm))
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

  const commitHeight = () => {
    if (!selectedScreen) return;
    const val = parseFloat(draftHeight);
    if (!Number.isFinite(val) || val <= 0 || val > 100_000) {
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
      scaleSource: "quick",
    });
    setHomographyNote(
      res.method === "homography"
        ? `Matched building aspect ${res.aspectRatio}:1 from corners.`
        : res.reason || "Used 2D pixel aspect fallback."
    );
    onChecklistAction?.("scale");
    logTimingEvent("scale_set");
  };

  const handleCopyQuotation = () => {
    if (!selectedScreen) return;
    const s = buildSheet;
    const lines = [
      `LEDVIEW QUOTE SHEET - ${selectedScreen.name}`,
      `Product: ${s.product.name} (${s.product.brand}, P${s.product.pitchMm.toFixed(2)}, ${s.product.nits.toLocaleString()} nits, ${s.product.ip})`,
      `Buildable: ${formatDimensionsPair(s.size.buildableWidthMm, s.size.buildableHeightMm, userSettings.lengthUnit, userSettings.numberFormat)} (${s.size.cols} × ${s.size.rows} = ${s.size.cabinetCount} cabinets, ${formatArea(s.size.areaM2, userSettings.areaUnit, userSettings.numberFormat)})`,
      `Resolution: ${s.pixels.resolutionW} × ${s.pixels.resolutionH} px (${s.pixels.megapixels} MP, ${s.pixels.nearestStandard.relation} ${s.pixels.nearestStandard.name})`,
      `Power: Max ${s.power.maxKw.toFixed(2)} kW / Typical ${s.power.typicalKw.toFixed(2)} kW | ${s.power.circuits} circuits (${s.power.mainsVoltage}V/${s.power.circuitAmps}A)`,
      `Weight: ${s.weight.netKg} kg net / ${s.weight.totalKg} kg total`,
      `Data: ${s.data.portsNeeded} ports | ${s.data.controllersCount} × ${s.data.controller.name} | ${s.data.receivingCardsCount} receiving cards`,
      `Viewing Distance (${s.viewingDistance.note}): ${s.viewingDistance.minMeters} m min · ${s.viewingDistance.comfortableMinMeters}-${s.viewingDistance.comfortableMaxMeters} m comfortable`,
      s.product.isTypical ? `Note: Typical specs - confirm with supplier datasheet.` : "",
    ].filter(Boolean);

    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(lines.join("\n")).then(() => {
        setCopiedBOM(true);
        onChecklistAction?.("share");
        setTimeout(() => setCopiedBOM(false), 2500);
      });
    }
  };

  const buildComparisonEntries = (): ProposalOptionEntry[] | undefined => {
    if (compareProductIds.length === 0) return undefined;
    const tiers: ("Good" | "Better" | "Best")[] = ["Good", "Better", "Best"];
    const pickedIds = [activeProduct.id, ...compareProductIds.filter((id) => id !== activeProduct.id)].slice(0, 3);
    if (pickedIds.length < 2) return undefined;
    return pickedIds.map((pid, idx) => {
      const prod = getProductById(catalog, pid);
      return {
        tierLabel: tiers[idx] ?? "Best",
        sheet: computeBuild({
          product: prod,
          targetWidthMm: physicalSpec.widthMm,
          targetHeightMm: physicalSpec.heightMm,
          shape: currentShape,
          polygonMm: customPolygonMm,
          lightingEnv,
          operatingBrightnessPct: selectedScreen?.brightness ?? 100,
          brightnessPowerExponent: userSettings.brightnessPowerExponent,
          sparePct: userSettings.defaultSparePct,
          threePhaseBalancing,
          pricingBasis,
          taxRatePct: userSettings.taxRatePct,
          currency: userSettings.currency,
        }),
      };
    });
  };

  const handleExportPdf = async () => {
    if ((!photo && !isPlanMode) || !selectedScreen) return;
    try {
      setPdfExporting(true);
      const { exportPdfProposal } = await import("@/lib/export/pdfProposal");
      await exportPdfProposal({
        template: pdfTemplate,
        background: photo ?? undefined,
        screens,
        buildSheet,
        screenName: selectedScreen.name,
        scaleBadge: selectedScreen.scaleBadge,
        accuracyLabel: accuracyStatus.label,
        isIndicative: Boolean(reliability?.showIndicativeBanner),
        includePricingPage: Boolean(buildSheet.cost),
        dealerBranding: dealerProfile,
        userSettings,
        comparisonOptions: buildComparisonEntries(),
      });
      onChecklistAction?.("share");
      logTimingEvent("pdf_exported");
      logTimingEvent("export_completed");
    } finally {
      setPdfExporting(false);
    }
  };

  const handleDownloadElevationSvg = async () => {
    if (!selectedScreen) return;
    const { buildElevationSvg } = await import("@/lib/export/cadElevation");
    const svg = buildElevationSvg({
      buildSheet,
      screenName: selectedScreen.name,
      accuracyLabel: accuracyStatus.label,
    });
    downloadBlob(
      new Blob([svg], { type: "image/svg+xml" }),
      generateExportFileName("png").replace(/\.png$/, "-elevation.svg")
    );
  };

  const handleDownloadElevationDxf = async () => {
    if (!selectedScreen) return;
    const { buildElevationDxf } = await import("@/lib/export/cadElevation");
    const dxf = buildElevationDxf({
      buildSheet,
      screenName: selectedScreen.name,
      accuracyLabel: accuracyStatus.label,
    });
    downloadBlob(
      new Blob([dxf], { type: "application/dxf" }),
      generateExportFileName("png").replace(/\.png$/, "-elevation.dxf")
    );
  };

  const handleDownloadContentPackZip = async () => {
    if (!photo || !selectedScreen) return;
    try {
      setExtraExportBusy("zip");
      const {
        renderWallTemplatePngBytes,
        renderVariantPngBytes,
        buildContentPackZipBytes,
      } = await import("@/lib/export/contentPackZip");
      const [wallTemplatePngBytes, dayPngBytes, nightPngBytes, beforeAfterPngBytes] =
        await Promise.all([
          renderWallTemplatePngBytes(buildSheet),
          renderVariantPngBytes(photo, screens, "day"),
          renderVariantPngBytes(photo, screens, "night"),
          renderVariantPngBytes(photo, screens, "before_after"),
        ]);
      const zipBytes = await buildContentPackZipBytes({
        buildSheet,
        screenName: selectedScreen.name,
        accuracyLabel: accuracyStatus.label,
        wallTemplatePngBytes,
        dayPngBytes,
        nightPngBytes,
        beforeAfterPngBytes,
      });
      const ab = new ArrayBuffer(zipBytes.byteLength);
      new Uint8Array(ab).set(zipBytes);
      downloadBlob(
        new Blob([ab], { type: "application/zip" }),
        generateExportFileName("png").replace(/\.png$/, "-content-pack.zip")
      );
    } finally {
      setExtraExportBusy(null);
    }
  };

  const handleDownloadProcurementXlsx = async () => {
    if (!selectedScreen) return;
    try {
      setExtraExportBusy("xlsx");
      const { buildProcurementXlsxBytes } = await import("@/lib/export/procurementSheet");
      const bytes = await buildProcurementXlsxBytes({
        buildSheet,
        screenName: selectedScreen.name,
        accuracyLabel: accuracyStatus.label,
        dealerProfile,
      });
      const ab = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(ab).set(bytes);
      downloadBlob(
        new Blob([ab], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        generateExportFileName("png").replace(/\.png$/, "-bom.xlsx")
      );
    } finally {
      setExtraExportBusy(null);
    }
  };

  const handleDownloadProcurementCsv = async () => {
    if (!selectedScreen) return;
    const { buildProcurementCsv } = await import("@/lib/export/procurementSheet");
    const csv = buildProcurementCsv(buildSheet, selectedScreen.name, accuracyStatus.label);
    downloadBlob(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
      generateExportFileName("png").replace(/\.png$/, "-bom.csv")
    );
  };

  const handleCreateShare = async () => {
    if ((!photo && !isPlanMode) || !selectedScreen) return;
    const { createShareLink, syncShareToServer } = await import("@/lib/share/shareStorage");
    const payload = createShareLink(
      photo,
      screens,
      buildSheet,
      `${selectedScreen.name} (${buildSheet.size.buildableWidthMm}×${buildSheet.size.buildableHeightMm} mm)`,
      selectedScreen.scaleBadge
    );
    const localUrl = `${window.location.origin}/share?id=${payload.id}`;
    const synced = await syncShareToServer(payload);
    const finalUrl = synced ? `${window.location.origin}/share/${synced.id}` : localUrl;
    setShareInfo({ id: synced?.id ?? payload.id, url: finalUrl });
    navigator?.clipboard?.writeText(finalUrl).catch(() => {});
    onChecklistAction?.("share");
    logTimingEvent("share_created");
  };

  const shareTriggerRef = useRef(handleCreateShare);
  shareTriggerRef.current = handleCreateShare;

  useEffect(() => {
    if (!requestedActionNonce) return;
    setActiveTab("quote");
    if (requestedActionNonce.action === "scale") {
      setTimeout(() => widthInputRef.current?.focus(), 60);
    } else if (requestedActionNonce.action === "share") {
      shareTriggerRef.current();
    }
  }, [requestedActionNonce]);

  const applyWarningFix = (code: string) => {
    if (!selectedScreen) return;
    if (code === "insufficient_nits" || code === "non_ip65_outdoor") {
      const outdoor7k =
        catalog.find((p) => p.environment === "outdoor" && p.nits >= 7000) ??
        catalog.find((p) => p.id === "typical-outdoor-p6") ??
        DEFAULT_CATALOG.find((p) => p.id === "typical-outdoor-p6");
      if (outdoor7k) {
        onUpdateScreen(selectedScreen.id, {
          productId: outdoor7k.id,
          pitchMm: outdoor7k.pitchMm,
        });
        onChecklistAction?.("product");
      }
      return;
    }
    if (code === "curve_radius_tight" || code === "column_facet_angle_too_large") {
      const flex =
        catalog.find((p) => p.id === "typical-flexible-p125") ??
        DEFAULT_CATALOG.find((p) => p.id === "typical-flexible-p125");
      if (flex) {
        onUpdateScreen(selectedScreen.id, { productId: flex.id, pitchMm: flex.pitchMm });
      }
      return;
    }
    if (code === "pitch_too_coarse") {
      const fine =
        catalog.find((p) => p.id === "typical-indoor-p195") ??
        DEFAULT_CATALOG.find((p) => p.id === "typical-indoor-p195");
      if (fine) {
        onUpdateScreen(selectedScreen.id, { productId: fine.id, pitchMm: fine.pitchMm });
      }
      return;
    }
    if ((code === "content_aspect_crop" || code === "content_aspect_letterbox") && selectedScreen.content) {
      const targetH = Math.max(
        activeProduct.cabinetMm.h,
        Math.round(physicalSpec.widthMm / selectedScreen.content.aspectRatio)
      );
      onUpdatePhysicalSpec?.(selectedScreen.id, {
        widthMm: physicalSpec.widthMm,
        heightMm: targetH,
      });
    }
  };

  const accuracyStatus = useMemo(() => {
    if (!photo && isPlanMode && selectedScreen) {
      return {
        tone: "ok" as const,
        label: "Plan elevation (no photo)",
        why: "Working in architectural Plan mode without a site photo. Upload a building photo anytime to align corners onto a facade.",
      };
    }
    if (!reliability) {
      return {
        tone: "neutral" as const,
        label: "Photo accuracy: Place a screen",
        why: "Add a building photo or start in Plan mode and place a screen shape to check specs and scale.",
      };
    }
    if (reliability.scaleSource === "none") {
      return {
        tone: "warn" as const,
        label: "Photo accuracy: Set real size",
        why: "No real-world measurement is set yet. Enter a wall width or click Set real size so cabinet counts match fabrication.",
      };
    }
    if (reliability.cameraConfidence === "high") {
      return {
        tone: "ok" as const,
        label: "Photo accuracy: Good",
        why:
          reliability.worstCorner && reliability.worstCorner.errPx >= 1
            ? `${CORNER_HUMAN_NAMES[reliability.worstCorner.key] ?? reliability.worstCorner.key} is within ${Math.round(reliability.worstCorner.errPx)} px (${reliability.scaleLabel} scale).`
            : `Corners align cleanly with the building perspective (${reliability.scaleLabel} scale).`,
      };
    }
    const worst = reliability.worstCorner;
    return {
      tone: "warn" as const,
      label: "Photo accuracy: Check corners",
      why: worst
        ? `${CORNER_HUMAN_NAMES[worst.key] ?? worst.key} may be off by about ${Math.max(1, Math.round(worst.errPx))} px. Drag corners onto true building edges, or open Advanced to improve photo accuracy.`
        : "Screen perspective looks skewed against the photo. Adjust the four corner handles or open Advanced to improve photo accuracy.",
    };
  }, [reliability, photo, isPlanMode, selectedScreen]);

  return (
    <aside
      aria-label="Quote sheet and screen controls"
      className="w-80 shrink-0 border-l border-[var(--edge)] bg-[var(--panel)] flex flex-col h-full overflow-y-auto select-none font-sans text-[13px] text-[var(--text)]"
    >
      {/* Keep file inputs mounted cleanly across tab switches */}
      <input
        ref={bgFileInputRef}
        type="file"
        accept="image/png, image/jpeg, image/jpg, image/webp, video/mp4, video/webm, video/quicktime"
        className="hidden"
        onChange={handleBgFileChange}
      />
      <input
        ref={contentFileInputRef}
        data-testid="content-file-input"
        type="file"
        accept="image/png, image/jpeg, image/jpg, image/webp, image/gif, video/mp4, video/webm, video/quicktime"
        className="hidden"
        onChange={handleContentFileChange}
      />

      {/* Panel Header */}
      <div className="px-3.5 py-2.5 border-b border-[var(--edge)] bg-[var(--panel)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Sliders className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
            <h2 className="text-[14px] font-semibold text-[var(--text)]">
              Quote sheet
            </h2>
            <InfoTooltip
              label="Quote sheet"
              text="Live cabinet dimensions, resolution, power circuits and weight computed for this screen."
            />
          </div>

          {selectedScreen && (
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
                className={`min-h-[40px] px-2.5 rounded-[6px] border text-[13px] flex items-center gap-1.5 transition-colors cursor-pointer ${
                  selectedScreen.showCabinetGrid ?? true
                    ? "bg-[var(--raised)] border-[var(--accent)] text-[var(--accent)] font-semibold"
                    : "bg-[var(--bg)] border-[var(--edge)] text-[var(--text-2)]"
                }`}
                title="Toggle real cols × rows cabinet seam overlay on the screen"
              >
                <Grid3X3 className="size-3.5" strokeWidth={1.5} />
                <span className="spec-num">{buildSheet.size.cols}×{buildSheet.size.rows}</span>
              </button>
              <button
                type="button"
                onClick={() => onResetPerspective(selectedScreen.id)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[6px] bg-[var(--raised)] border border-[var(--edge)] text-[var(--text-2)] hover:text-[var(--text)]"
                title="Reset screen corners back to a straight rectangle"
                aria-label="Reset corners"
              >
                <RotateCcw className="size-4" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={() => onRemoveLedScreen(selectedScreen.id)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[6px] bg-[var(--raised)] border border-[var(--edge)] text-[var(--text-2)] hover:text-[var(--bad)]"
                title="Remove selected screen"
                aria-label="Remove selected screen"
              >
                <Trash2 className="size-4" strokeWidth={1.5} />
              </button>
            </div>
          )}
        </div>

        {/* Single Traffic-Light Photo Accuracy Chip + Plain "Why?" Link */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div
              data-testid="photo-accuracy-chip"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] border text-[13px] font-medium ${
                accuracyStatus.tone === "ok"
                  ? "bg-[var(--raised)] border-[var(--ok)] text-[var(--ok)]"
                  : accuracyStatus.tone === "warn"
                  ? "bg-[var(--raised)] border-[var(--warn)] text-[var(--warn)]"
                  : "bg-[var(--bg)] border-[var(--edge)] text-[var(--text-2)]"
              }`}
            >
              {accuracyStatus.tone === "ok" ? (
                <CheckCircle2 className="size-4 shrink-0" strokeWidth={1.5} />
              ) : (
                <AlertTriangle className="size-4 shrink-0" strokeWidth={1.5} />
              )}
              <span>{accuracyStatus.label}</span>
            </div>

            <button
              type="button"
              onClick={() => setShowWhyAccuracy((v) => !v)}
              data-testid="accuracy-why-btn"
              className="min-h-[40px] px-2 rounded-[6px] text-[13px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              {showWhyAccuracy ? "Hide" : "Why?"}
            </button>
          </div>

          {showWhyAccuracy && (
            <div
              data-testid="accuracy-why-text"
              className="p-2.5 rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] text-[13px] text-[var(--text-2)] leading-snug"
            >
              {accuracyStatus.why}
            </div>
          )}
        </div>
      </div>

      {/* Dismissible 5-line inline first-run tour (never covers canvas) */}
      <FirstRunTour />

      {/* 3-Tab Switcher: Quote | Look | Advanced */}
      <div
        role="tablist"
        aria-label="Quote sheet sections"
        className="grid grid-cols-3 border-b border-[var(--edge)] bg-[var(--bg)] p-1.5 gap-1.5 shrink-0"
      >
        {(
          [
            { id: "quote", label: "Quote" },
            { id: "look", label: "Look" },
            { id: "advanced", label: "Advanced" },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              data-testid={`tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] rounded-[6px] text-[13px] font-medium transition-colors duration-150 cursor-pointer ${
                selected
                  ? "bg-[var(--raised)] border border-[var(--accent)] text-[var(--text)]"
                  : "border border-transparent text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--panel)]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB BODY */}
      <div className="p-3.5 space-y-4 flex-1">
        {!photo && !isPlanMode ? (
          <div className="p-4 rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] space-y-3 text-[13px]">
            <p className="font-semibold text-[var(--text)]">Next step: Add a building photo</p>
            <p className="text-[var(--text-2)] leading-snug">
              Drop a customer building photo onto the workspace, upload a file, or start in Plan mode without a photo.
            </p>
            <button
              type="button"
              disabled={isUploading}
              onClick={() => bgFileInputRef.current?.click()}
              className="w-full min-h-[42px] px-3 rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Upload className="size-4" strokeWidth={1.5} />
              <span>Upload photo</span>
            </button>
            {onStartPlanMode && (
              <button
                type="button"
                onClick={onStartPlanMode}
                className="w-full min-h-[40px] px-3 rounded-[6px] border border-[var(--edge)] bg-[var(--panel)] hover:border-[var(--accent)] text-[var(--text)] text-[13px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Start without a photo</span>
              </button>
            )}
          </div>
        ) : screens.length === 0 || !selectedScreen || !bounds ? (
          <div className="p-4 rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] space-y-3 text-[13px]">
            <p className="font-semibold text-[var(--text)]">Next step: Place an LED screen</p>
            <p className="text-[var(--text-2)] leading-snug">
              Pick a shape from the Screen shape rail on the left, or click below to place a flat wall on this photo.
            </p>
            <button
              type="button"
              onClick={onAddLedScreen}
              className="w-full min-h-[42px] px-3 rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="size-4" strokeWidth={1.5} />
              <span>Place screen</span>
            </button>
          </div>
        ) : activeTab === "quote" ? (
          <div className="space-y-4">
            {!photo && isPlanMode && (
              <div
                data-testid="plan-mode-banner"
                className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 flex items-center justify-between gap-2 text-[13px]"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-[var(--accent)] block">Plan mode (no photo)</span>
                  <span className="text-[var(--text-2)] leading-snug block">
                    Live specs &amp; elevation drawing.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => bgFileInputRef.current?.click()}
                  className="min-h-[36px] px-2.5 rounded-[6px] border border-[var(--edge)] bg-[var(--panel)] hover:border-[var(--accent)] text-[var(--text)] text-[13px] font-medium shrink-0 cursor-pointer"
                >
                  Add photo
                </button>
              </div>
            )}
            {/* QUOTE ORDER 1: SIZE (Large Input + Set real size) */}
            <section className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Ruler className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
                  <h3 className="text-[14px] font-semibold text-[var(--text)]">Size</h3>
                  <InfoTooltip
                    label="Size"
                    text="Enter width or height in millimetres, or draw a reference line over a door or object in the photo."
                  />
                </div>
                {onStartReferenceScale && (
                  <button
                    type="button"
                    data-testid="set-real-size-btn"
                    onClick={() => onStartReferenceScale(refPresetMm, refPresetLabel)}
                    className={`min-h-[40px] px-2.5 rounded-[6px] border text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                      isReferenceScaleMode
                        ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-ink)] font-semibold"
                        : "bg-[var(--raised)] border-[var(--accent)] text-[var(--accent)] hover:opacity-90"
                    }`}
                  >
                    <Crosshair className="size-3.5" strokeWidth={1.5} />
                    <span>{isReferenceScaleMode ? "Drawing line..." : "Set real size"}</span>
                  </button>
                )}
              </div>

              {currentShape === "cylindrical" ? (() => {
                const colModel = computeColumnPhysicalModel(
                  buildSheet.size.cols,
                  activeProduct.cabinetMm.w,
                  activeProduct
                );
                return (
                  <div className="grid grid-cols-3 gap-2 items-end">
                    <div>
                      <label
                        htmlFor="column-circumference-mm"
                        className="flex items-center gap-1 text-[13px] text-[var(--text-2)] mb-1"
                      >
                        <span>Circumference (mm)</span>
                      </label>
                      <input
                        id="column-circumference-mm"
                        type="number"
                        data-testid="column-circumference-input"
                        key={`circ-${Math.round(colModel.circumferenceMm)}`}
                        defaultValue={Math.round(colModel.circumferenceMm)}
                        min={activeProduct.cabinetMm.w * 3}
                        step={activeProduct.cabinetMm.w}
                        onBlur={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v) && v > 0) {
                            const snapped = snapCircumferenceToCabinets(v, activeProduct.cabinetMm.w, 3);
                            onUpdatePhysicalSpec?.(selectedScreen.id, {
                              widthMm: snapped.snappedCircumferenceMm,
                            });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                        }}
                        className="w-full min-h-[44px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[15px] font-semibold spec-num text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="column-diameter-mm"
                        className="flex items-center gap-1 text-[13px] text-[var(--text-2)] mb-1"
                      >
                        <span>Diameter (mm)</span>
                      </label>
                      <input
                        id="column-diameter-mm"
                        type="number"
                        data-testid="column-diameter-input"
                        key={`diam-${Math.round(colModel.diameterMm)}`}
                        defaultValue={Math.round(colModel.diameterMm)}
                        min={150}
                        step={50}
                        onBlur={(e) => {
                          const d = parseFloat(e.target.value);
                          if (Number.isFinite(d) && d > 0) {
                            const snapped = snapDiameterToCabinets(d, activeProduct.cabinetMm.w, 3);
                            onUpdatePhysicalSpec?.(selectedScreen.id, {
                              widthMm: snapped.snappedCircumferenceMm,
                            });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                        }}
                        className="w-full min-h-[44px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[15px] font-semibold spec-num text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="quote-height-mm"
                        className="flex items-center gap-1 text-[13px] text-[var(--text-2)] mb-1"
                      >
                        <span>Height (mm)</span>
                      </label>
                      <input
                        id="quote-height-mm"
                        type="number"
                        min={100}
                        max={100000}
                        step={50}
                        value={draftHeight}
                        onChange={(e) => setDraftHeight(e.target.value)}
                        onBlur={commitHeight}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") commitHeight();
                        }}
                        className="w-full min-h-[44px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[15px] font-semibold spec-num text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                  </div>
                );
              })() : (
              <div className="grid grid-cols-[1fr_auto_1fr] gap-2 items-end">
                <div>
                  <label
                    htmlFor="quote-width-mm"
                    className="flex items-center gap-1 text-[13px] text-[var(--text-2)] mb-1"
                  >
                    <span>Width (mm)</span>
                    <InfoTooltip
                      label="Width in millimetres"
                      text="Requested screen width before snapping to whole cabinet modules."
                    />
                  </label>
                  <input
                    id="quote-width-mm"
                    ref={widthInputRef}
                    type="number"
                    min={100}
                    max={100000}
                    step={50}
                    value={draftWidth}
                    onChange={(e) => setDraftWidth(e.target.value)}
                    onBlur={commitWidth}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitWidth();
                    }}
                    className="w-full min-h-[44px] px-2.5 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[16px] font-semibold spec-num text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setIsAspectRatioLocked(!isAspectRatioLocked)}
                  className="min-h-[44px] min-w-[42px] rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] flex items-center justify-center text-[var(--text-2)] hover:text-[var(--text)] cursor-pointer"
                  title={isAspectRatioLocked ? "Aspect ratio locked" : "Aspect ratio free"}
                  aria-label="Toggle width-to-height aspect lock"
                >
                  {isAspectRatioLocked ? (
                    <Lock className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
                  ) : (
                    <LockOpen className="size-4" strokeWidth={1.5} />
                  )}
                </button>

                <div>
                  <label
                    htmlFor="quote-height-mm"
                    className="flex items-center gap-1 text-[13px] text-[var(--text-2)] mb-1"
                  >
                    <span>Height (mm)</span>
                    <InfoTooltip
                      label="Height in millimetres"
                      text="Requested screen height before snapping to whole cabinet rows."
                    />
                  </label>
                  <input
                    id="quote-height-mm"
                    type="number"
                    min={100}
                    max={100000}
                    step={50}
                    value={draftHeight}
                    onChange={(e) => setDraftHeight(e.target.value)}
                    onBlur={commitHeight}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitHeight();
                    }}
                    className="w-full min-h-[44px] px-2.5 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[16px] font-semibold spec-num text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>
              )}

              {/* Calibrate from known photo reference preset */}
              {onStartReferenceScale && (
                <div className="flex items-center gap-2 pt-1 border-t border-[var(--edge)]">
                  <select
                    aria-label="Reference object preset"
                    value={refPresetLabel}
                    onChange={(e) => {
                      const found = REFERENCE_OBJECT_PRESETS.find((p) => p.id === e.target.value);
                      if (found) {
                        setRefPresetLabel(found.id);
                        setRefPresetMm(found.mm);
                      }
                    }}
                    className="flex-1 min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[13px] text-[var(--text)]"
                  >
                    {REFERENCE_OBJECT_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        Ref: {p.label} ({p.mm} mm)
                      </option>
                    ))}
                  </select>

                  {currentShape === "flat" && (
                    <button
                      type="button"
                      onClick={handleAutoHomographyAspect}
                      title="Estimate screen height ratio from how the four corners sit in perspective"
                      className="min-h-[40px] px-2.5 rounded-[6px] bg-[var(--raised)] border border-[var(--edge)] text-[13px] text-[var(--text)] hover:border-[var(--accent)] cursor-pointer shrink-0"
                    >
                      Match corners
                    </button>
                  )}
                </div>
              )}

              {homographyNote && (
                <p className="text-[13px] text-[var(--text-2)]">{homographyNote}</p>
              )}

              {(validationError || !buildResult.ok) && (
                <div className="text-[13px] bg-[var(--panel)] border border-[var(--bad)] text-[var(--bad)] rounded-[6px] p-2">
                  {validationError || (!buildResult.ok ? buildResult.error.message : "")}
                </div>
              )}

              {buildSheet.nearest169Option && (
                <div className="text-[13px] bg-[var(--panel)] border border-[var(--edge)] rounded-[6px] p-2 flex items-center justify-between gap-2">
                  <span className="text-[var(--text-2)]">
                    Nearest 16:9: {buildSheet.nearest169Option.resolutionW}×{buildSheet.nearest169Option.resolutionH} px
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
                    className="min-h-[40px] px-2 text-[var(--accent)] underline shrink-0"
                  >
                    Use 16:9
                  </button>
                </div>
              )}
            </section>

            {/* Curved / Column / Custom Controls when relevant shape is active */}
            {currentShape === "curved" && selectedScreen.geometry.type === "curved" && (() => {
              const geom = selectedScreen.geometry;
              const direction: ArcDirection =
                geom.arcDirection ??
                (geom.curveMode === "outside" || (geom.curveIntensity ?? -35) > 0
                  ? "convex"
                  : "concave");
              const radiusMm = geom.radiusMm ?? 6000;
              const safeCurvePose = solveSafeCurvedArcPose({
                corners: geom.corners,
                cols: buildSheet.size.cols,
                rows: buildSheet.size.rows,
                cabW: activeProduct.cabinetMm.w,
                cabH: activeProduct.cabinetMm.h,
                requestedRadiusMm: radiusMm,
                curveIntensity: geom.curveIntensity,
                direction,
                curveMode: geom.curveMode,
                imageWidthPx: photo?.width,
                imageHeightPx: photo?.height,
                focal35mm: selectedScreen.focal35mm,
                lensSource: selectedScreen.lensSource,
              });
              const arc = safeCurvePose.arc;
              const maxLock = activeProduct.maxLockAngleDeg ?? 7.5;
              const minSafeRM = Math.max(1.5, Math.ceil((arc.arcLengthMm / Math.PI) / 100) / 10);
              const radiusTooTight =
                activeProduct.minCurveRadiusM !== undefined &&
                arc.radiusMm / 1000 < activeProduct.minCurveRadiusM;
              const angleExceeded = arc.anglePerCabinetDeg > maxLock;

              return (
                <section className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                      <Spline className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
                      <span>Wall curve</span>
                      <InfoTooltip
                        label="Wall curve"
                        text="How much the wall curves inward toward or outward from viewers."
                      />
                    </span>
                    <span className="font-mono spec-num text-[var(--accent)] font-semibold">
                      R = {(arc.radiusMm / 1000).toFixed(1)} m · {arc.centralAngleDeg.toFixed(1)}°
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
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
                              curveIntensity:
                                dir === "concave"
                                  ? -Math.abs(geom.curveIntensity || 35)
                                  : Math.abs(geom.curveIntensity || 35),
                              radiusMm: nextArc.radiusMm,
                              centralAngleDeg: nextArc.centralAngleDeg,
                            },
                          });
                        }}
                        className={`min-h-[40px] rounded-[6px] text-[13px] border capitalize cursor-pointer ${
                          direction === dir
                            ? "bg-[var(--raised)] border-[var(--accent)] text-[var(--accent)] font-bold"
                            : "bg-[var(--panel)] border-[var(--edge)] text-[var(--text-2)]"
                        }`}
                      >
                        {dir}
                      </button>
                    ))}
                    <input
                      type="number"
                      aria-label="Arc radius number in metres"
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
                        const maxSagPx = 110;
                        const sagFrac = Math.min(1, nextArc.sagittaMm / Math.max(1, buildSheet.size.buildableWidthMm * 0.35));
                        const intensity =
                          Math.round(Math.max(8, Math.min(maxSagPx, sagFrac * maxSagPx))) *
                          (direction === "concave" ? -1 : 1);
                        onUpdateScreen(selectedScreen.id, {
                          geometry: {
                            ...geom,
                            radiusMm: nextArc.radiusMm,
                            centralAngleDeg: nextArc.centralAngleDeg,
                            curveIntensity: intensity,
                          },
                        });
                      }}
                      className="min-h-[40px] bg-[var(--panel)] border border-[var(--edge)] rounded-[6px] text-[13px] px-2 text-right font-mono spec-num"
                    />
                  </div>

                  <input
                    type="range"
                    aria-label="Arc radius in metres"
                    min={minSafeRM}
                    max={25}
                    step={0.1}
                    value={Math.min(25, Math.max(minSafeRM, Number((arc.radiusMm / 1000).toFixed(1))))}
                    onChange={(e) => {
                      const rM = parseFloat(e.target.value);
                      const nextArc = computeArcSpec({
                        arcLengthMm: buildSheet.size.buildableWidthMm,
                        rows: buildSheet.size.rows,
                        cabW: activeProduct.cabinetMm.w,
                        cabH: activeProduct.cabinetMm.h,
                        radiusMm: rM * 1000,
                        direction,
                      });
                      const maxSagPx = 110;
                      const sagFrac = Math.min(1, nextArc.sagittaMm / Math.max(1, buildSheet.size.buildableWidthMm * 0.35));
                      const intensity =
                        Math.round(Math.max(8, Math.min(maxSagPx, sagFrac * maxSagPx))) *
                        (direction === "concave" ? -1 : 1);
                      onUpdateScreen(selectedScreen.id, {
                        geometry: {
                          ...geom,
                          radiusMm: nextArc.radiusMm,
                          centralAngleDeg: nextArc.centralAngleDeg,
                          curveIntensity: intensity,
                        },
                      });
                    }}
                    className="w-full accent-[var(--accent)] cursor-pointer"
                  />

                  <div className="grid grid-cols-4 gap-1">
                    {[3, 6, 10, 18].map((rM) => (
                      <button
                        key={rM}
                        type="button"
                        onClick={() => {
                          const safeR = Math.max(minSafeRM, rM);
                          const nextArc = computeArcSpec({
                            arcLengthMm: buildSheet.size.buildableWidthMm,
                            rows: buildSheet.size.rows,
                            cabW: activeProduct.cabinetMm.w,
                            cabH: activeProduct.cabinetMm.h,
                            radiusMm: safeR * 1000,
                            direction,
                          });
                          const maxSagPx = 110;
                          const sagFrac = Math.min(1, nextArc.sagittaMm / Math.max(1, buildSheet.size.buildableWidthMm * 0.35));
                          const intensity =
                            Math.round(Math.max(8, Math.min(maxSagPx, sagFrac * maxSagPx))) *
                            (direction === "concave" ? -1 : 1);
                          onUpdateScreen(selectedScreen.id, {
                            geometry: {
                              ...geom,
                              radiusMm: nextArc.radiusMm,
                              centralAngleDeg: nextArc.centralAngleDeg,
                              curveIntensity: intensity,
                            },
                          });
                        }}
                        className="min-h-[40px] rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[13px] text-[var(--text-2)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        {rM}m
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[13px] bg-[var(--panel)] border border-[var(--edge)] rounded-[6px] p-2 spec-num">
                    <div>
                      <span className="text-[var(--text-2)] block text-[13px]">CHORD</span>
                      <span className="text-[var(--text)] font-medium">{Math.round(arc.chordWidthMm)}mm</span>
                    </div>
                    <div title="How much the wall curves">
                      <span className="text-[var(--text-2)] block text-[13px]">SAGITTA</span>
                      <span className="text-[var(--accent)] font-medium block">{Math.round(arc.sagittaMm)}mm</span>
                    </div>
                    <div title="How much the wall curves">
                      <span className="text-[var(--text-2)] block text-[13px]">CAB ANGLE</span>
                      <span className={angleExceeded ? "text-[var(--bad)] font-bold block" : "text-[var(--accent)] font-medium block"}>
                        {arc.anglePerCabinetDeg.toFixed(1)}°
                      </span>
                    </div>
                  </div>

                  {safeCurvePose.curveLimited && (
                    <div
                      data-testid="curve-reduced-banner"
                      className="text-[13px] text-[var(--warn)] bg-[var(--raised)] border border-[var(--warn)] rounded-[6px] p-2"
                    >
                      Curve reduced so the screen stays in front of the camera.
                    </div>
                  )}

                  {(radiusTooTight || angleExceeded) && (
                    <div className="text-[13px] text-[var(--warn)] bg-[var(--raised)] border border-[var(--warn)] rounded-[6px] p-2 space-y-1.5">
                      {radiusTooTight && (
                        <div>Radius {(arc.radiusMm / 1000).toFixed(1)}m is tighter than product minimum ({activeProduct.minCurveRadiusM}m).</div>
                      )}
                      {angleExceeded && (
                        <div>Cabinet angle {arc.anglePerCabinetDeg.toFixed(1)}° exceeds {maxLock}° lock limit.</div>
                      )}
                      <button
                        type="button"
                        onClick={() => applyWarningFix("curve_radius_tight")}
                        className="min-h-[40px] px-2.5 rounded-[6px] bg-[var(--panel)] border border-[var(--accent)] text-[var(--accent)] text-[13px] font-medium cursor-pointer"
                      >
                        Switch to flexible curve module
                      </button>
                    </div>
                  )}
                </section>
              );
            })()}

            {currentShape === "cylindrical" && selectedScreen.geometry.type === "cylindrical" && (() => {
              const cylGeom = selectedScreen.geometry;
              const spinDeg = Math.round(cylGeom.wrapAngleDeg ?? 0);
              const openness = clampEllipseOpenness(
                cylGeom.ellipseOpenness ??
                  defaultEllipseOpennessFromPhoto(cylGeom.corners, photo?.height ?? 900)
              );
              const colModel = computeColumnPhysicalModel(
                buildSheet.size.cols,
                activeProduct.cabinetMm.w,
                activeProduct
              );
              const aspectCheck = checkColumnSilhouetteAspectMismatch(
                cylGeom.corners,
                colModel.diameterMm,
                buildSheet.size.buildableHeightMm
              );

              return (
                <section
                  data-testid="round-column-panel"
                  className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-semibold text-[var(--text)]">Round column wrap</span>
                    <span className="text-[13px] px-2 py-0.5 rounded-[6px] border border-[var(--edge)] bg-[var(--panel)] text-[var(--text-2)]">
                      Visible side: Front half
                    </span>
                  </div>

                  {aspectCheck.isOff && (
                    <div
                      data-testid="column-aspect-mismatch-warning"
                      className="text-[13px] text-[var(--warn)] bg-[var(--raised)] border border-[var(--warn)] rounded-[6px] p-2 space-y-1.5"
                    >
                      <div>Column edges look off: check the left and right edges</div>
                      <button
                        type="button"
                        data-testid="column-match-to-size-btn"
                        onClick={() => {
                          const matched = matchColumnCornersToRatio(
                            cylGeom.corners,
                            colModel.diameterMm,
                            buildSheet.size.buildableHeightMm,
                            false
                          );
                          onUpdateScreen(selectedScreen.id, {
                            geometry: {
                              ...cylGeom,
                              corners: matched,
                            },
                          });
                        }}
                        className="min-h-[40px] px-2.5 rounded-[6px] bg-[var(--panel)] border border-[var(--accent)] text-[var(--accent)] text-[13px] font-medium cursor-pointer"
                      >
                        Match to size
                      </button>
                    </div>
                  )}

                  {/* Ellipse Openness (0 to 0.35) */}
                  <div className="space-y-1 text-[13px]">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-2)] flex items-center gap-1">
                        <span>Ellipse openness</span>
                        <InfoTooltip
                          label="Ellipse openness"
                          text="How round the top and bottom column edges appear from camera elevation (0 = flat edge, 0.35 = steep circle view)."
                        />
                      </span>
                      <span className="font-mono spec-num text-[var(--accent)]">
                        {openness.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      data-testid="column-openness-slider"
                      aria-label="Ellipse openness"
                      min={0}
                      max={0.35}
                      step={0.01}
                      value={openness}
                      onChange={(e) =>
                        onUpdateScreen(selectedScreen.id, {
                          geometry: {
                            ...cylGeom,
                            ellipseOpenness: parseFloat(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-[var(--accent)] cursor-pointer"
                    />
                  </div>

                  {/* Spin (0 to 360 deg) */}
                  <div className="space-y-1 text-[13px]">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-2)] flex items-center gap-1">
                        <span>Spin</span>
                        <InfoTooltip
                          label="Spin"
                          text="Rotate the wrapped content and column seams smoothly 0 to 360 degrees around the cylinder."
                        />
                      </span>
                      <span className="font-mono spec-num">{spinDeg}°</span>
                    </div>
                    <input
                      type="range"
                      data-testid="column-spin-slider"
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
                      className="w-full accent-[var(--accent)] cursor-pointer"
                    />
                  </div>

                  {/* Column polygon geometry summary + facet angle warning */}
                  <div className="grid grid-cols-3 gap-1.5 text-[13px] font-mono spec-num bg-[var(--panel)] p-2 rounded-[6px] border border-[var(--edge)]">
                    <div>
                      <span className="text-[var(--text-2)] block">CIRCUMF.</span>
                      <span>{(colModel.circumferenceMm / 1000).toFixed(2)} m</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-2)] block">DIAMETER</span>
                      <span>{(colModel.diameterMm / 1000).toFixed(2)} m</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-2)] block">ANG/CAB</span>
                      <span className={colModel.exceedsFacetAngleLimit ? "text-[var(--warn)] font-bold" : "text-[var(--accent)]"}>
                        {colModel.anglePerCabinetDeg.toFixed(1)}°
                      </span>
                    </div>
                  </div>

                  {colModel.exceedsFacetAngleLimit && (
                    <div className="text-[13px] text-[var(--warn)] bg-[var(--raised)] border border-[var(--warn)] rounded-[6px] p-2 space-y-1.5">
                      <div>
                        Angle per cabinet ({colModel.anglePerCabinetDeg.toFixed(1)}°) exceeds {colModel.rigidLimitDeg}° limit for rigid cabinets.
                      </div>
                      <button
                        type="button"
                        data-testid="switch-flexible-product-btn"
                        onClick={() => applyWarningFix("column_facet_angle_too_large")}
                        className="min-h-[40px] px-2.5 rounded-[6px] bg-[var(--panel)] border border-[var(--accent)] text-[var(--accent)] text-[13px] font-medium cursor-pointer"
                      >
                        Switch to a flexible module product
                      </button>
                    </div>
                  )}
                </section>
              );
            })()}

            {currentShape === "custom" && (
              <section className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-2">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold text-[var(--text)]">
                    Polygon ({customPoints.length} pts)
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={customPoints.length <= 3}
                      onClick={() => onRemoveCustomPoint?.(selectedScreen.id)}
                      aria-label="Remove polygon point"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[13px]"
                    >
                      <Minus className="size-4" strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddCustomPoint?.(selectedScreen.id)}
                      aria-label="Add polygon point"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] text-[13px]"
                    >
                      <Plus className="size-4" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(["triangle", "quad", "chevron", "hexagon"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onApplyCustomPreset?.(selectedScreen.id, p)}
                      className="min-h-[40px] rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[13px] capitalize text-[var(--text-2)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* QUOTE ORDER 2: PRODUCT (Card) */}
            <section className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Database className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
                  <h3 className="text-[14px] font-semibold text-[var(--text)]">Product</h3>
                  <InfoTooltip
                    label="LED product"
                    text="Cabinet pitch, module dimensions and brightness used to compute exact buildable numbers."
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("advanced")}
                  className="min-h-[40px] px-2 text-[13px] text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Edit catalog
                </button>
              </div>

              <button
                type="button"
                data-testid="product-picker-btn"
                onClick={() => setShowProductList((v) => !v)}
                className="w-full min-h-[44px] text-left bg-[var(--panel)] hover:bg-[var(--raised)] border border-[var(--edge)] rounded-[6px] p-2.5 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[var(--text)] truncate">
                    {activeProduct.name}
                  </span>
                  <span className="text-[13px] px-2 py-0.5 rounded-[6px] bg-[var(--raised)] border border-[var(--edge)] text-[var(--accent)] shrink-0 capitalize">
                    {activeProduct.environment}
                  </span>
                </div>
                <div className="text-[13px] text-[var(--text-2)] mt-1 spec-num">
                  P{activeProduct.pitchMm.toFixed(2)} · {activeProduct.nits.toLocaleString()} nits · {activeProduct.cabinetMm.w}×{activeProduct.cabinetMm.h} mm · {activeProduct.ip}
                </div>
              </button>

              {activeProduct.isTypical && (
                <p className="text-[13px] text-[var(--warn)]">
                  Typical values — confirm with your supplier datasheet.
                </p>
              )}

              {showProductList && (
                <div className="rounded-[6px] border border-[var(--accent)] bg-[var(--panel)] p-2 space-y-2">
                  <div className="relative">
                    <Search className="size-4 text-[var(--text-2)] absolute left-2.5 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search pitch, indoor, outdoor..."
                      className="w-full min-h-[40px] pl-8 pr-2.5 rounded-[6px] bg-[var(--bg)] border border-[var(--edge)] text-[13px] text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-1.5">
                    {filteredProducts.map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        data-testid={`product-option-${prod.id}`}
                        onClick={() => {
                          onUpdateScreen(selectedScreen.id, {
                            productId: prod.id,
                            pitchMm: prod.pitchMm,
                          });
                          setShowProductList(false);
                          onChecklistAction?.("product");
                          logTimingEvent("product_chosen");
                        }}
                        className={`w-full min-h-[42px] text-left p-2 rounded-[6px] text-[13px] border transition-colors cursor-pointer ${
                          prod.id === activeProduct.id
                            ? "bg-[var(--raised)] border-[var(--accent)] text-[var(--text)]"
                            : "bg-[var(--bg)] border-[var(--edge)] text-[var(--text-2)] hover:text-[var(--text)]"
                        }`}
                      >
                        <div className="flex justify-between font-semibold">
                          <span className="truncate">{prod.name}</span>
                          <span className="text-[var(--accent)] shrink-0 ml-2">
                            {prod.nits.toLocaleString()} nits
                          </span>
                        </div>
                        <div className="text-[13px] text-[var(--text-2)] spec-num">
                          {prod.cabinetMm.w}×{prod.cabinetMm.h}mm · {prod.cabinetPx.w}×{prod.cabinetPx.h}px · {prod.environment}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* QUOTE ORDER 3: FOUR BIG RESULT CARDS (Size, Resolution, Cabinets, Power) */}
            <section aria-label="Primary buildable summary" className="grid grid-cols-2 gap-2">
              <div className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-1">
                <div className="flex items-center justify-between text-[13px] text-[var(--text-2)]">
                  <span>Size</span>
                  <InfoTooltip
                    label="Buildable size"
                    text="Actual wall size rounded to whole LED cabinets."
                  />
                </div>
                <div className="text-[15px] font-semibold text-[var(--text)] spec-num leading-tight">
                  {formatDimensionsPair(
                    buildSheet.size.buildableWidthMm,
                    buildSheet.size.buildableHeightMm,
                    userSettings.lengthUnit,
                    userSettings.numberFormat
                  )}
                </div>
                <div className="text-[13px] text-[var(--text-2)] spec-num">
                  {formatArea(buildSheet.size.areaM2, userSettings.areaUnit, userSettings.numberFormat)}
                </div>
              </div>

              <div className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-1">
                <div className="flex items-center justify-between text-[13px] text-[var(--text-2)]">
                  <span>Resolution</span>
                  <InfoTooltip
                    label="Resolution"
                    text="Total physical LED dots wide by tall across all cabinets."
                  />
                </div>
                <div className="text-[15px] font-semibold text-[var(--text)] spec-num leading-tight">
                  {buildSheet.pixels.resolutionW.toLocaleString()} × {buildSheet.pixels.resolutionH.toLocaleString()} px
                </div>
                <div className="text-[13px] text-[var(--text-2)] spec-num">
                  {buildSheet.pixels.megapixels} MP
                </div>
              </div>

              <div className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-1">
                <div className="flex items-center justify-between text-[13px] text-[var(--text-2)]">
                  <span>Cabinets</span>
                  <InfoTooltip
                    label="Cabinets"
                    text="Total active LED cabinets in columns by rows, plus spares."
                  />
                </div>
                <div className="text-[15px] font-semibold text-[var(--accent)] spec-num leading-tight">
                  {buildSheet.size.cabinetCount} cabinets
                </div>
                <div className="text-[13px] text-[var(--text-2)] spec-num">
                  {buildSheet.size.cols} × {buildSheet.size.rows} (+{Math.max(1, Math.ceil(buildSheet.size.cabinetCount * (userSettings.defaultSparePct / 100)))} spare)
                </div>
              </div>

              <div className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-1">
                <div className="flex items-center justify-between text-[13px] text-[var(--text-2)]">
                  <span>Power</span>
                  <InfoTooltip
                    label="Electrical power"
                    text="Typical average load during video playback, peak load, and required breaker circuits."
                  />
                </div>
                <div className="text-[15px] font-semibold text-[var(--accent)] spec-num leading-tight">
                  {buildSheet.power.typicalKw.toFixed(2)} kW typ
                </div>
                <div className="text-[13px] text-[var(--text-2)] spec-num">
                  {buildSheet.power.maxKw.toFixed(2)} kW max · {buildSheet.power.circuits} circ
                </div>
              </div>
            </section>

            {/* Actionable Warnings with One-Click Fixes */}
            {buildSheet.warnings.length > 0 && (
              <section className="space-y-2" aria-label="Quote warnings and quick fixes">
                {buildSheet.warnings.map((w) => {
                  let fixLabel: string | null = null;
                  if (w.code === "insufficient_nits") {
                    fixLabel = "Switch to an outdoor 7,000-nit product";
                  } else if (w.code === "non_ip65_outdoor") {
                    fixLabel = "Switch to an IP65 weatherproof cabinet";
                  } else if (w.code === "curve_radius_tight") {
                    fixLabel = "Switch to flexible curve module";
                  } else if (w.code === "column_facet_angle_too_large") {
                    fixLabel = "Switch to a flexible module product";
                  } else if (w.code === "pitch_too_coarse") {
                    fixLabel = "Switch to finer-pitch P1.95";
                  } else if (w.code === "content_aspect_crop" || w.code === "content_aspect_letterbox") {
                    fixLabel = "Match screen height to artwork ratio";
                  }

                  return (
                    <div
                      key={w.code}
                      className={`p-3 rounded-[6px] border text-[13px] space-y-2 ${
                        w.severity === "error"
                          ? "bg-[var(--raised)] border-[var(--bad)] text-[var(--bad)]"
                          : "bg-[var(--raised)] border-[var(--warn)] text-[var(--warn)]"
                      }`}
                    >
                      <div className="flex items-start gap-2 leading-snug">
                        <AlertTriangle className="size-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                        <span>{w.message}</span>
                      </div>
                      {fixLabel && (
                        <button
                          type="button"
                          onClick={() => applyWarningFix(w.code)}
                          className="min-h-[40px] px-3 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] hover:border-[var(--accent)] text-[var(--text)] text-[13px] font-medium cursor-pointer"
                        >
                          {fixLabel}
                        </button>
                      )}
                    </div>
                  );
                })}
              </section>
            )}

            {/* QUOTE ORDER 4: COLLAPSIBLE DETAILS */}
            <details className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] group">
              <summary className="px-3 min-h-[42px] flex items-center justify-between cursor-pointer text-[13px] font-medium text-[var(--text)] list-none">
                <span>Full engineering &amp; mounting details</span>
                <ChevronDown className="size-4 text-[var(--text-2)] group-open:rotate-180 transition-transform" strokeWidth={1.5} />
              </summary>
              <div className="px-3 pb-3 pt-2 border-t border-[var(--edge)] space-y-3 text-[13px] spec-num">
                <div className="space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-2)]">Requested</span>
                    <span className="text-right text-[var(--text)]">
                      {formatDimensionsPair(
                        buildSheet.size.requestedWidthMm,
                        buildSheet.size.requestedHeightMm,
                        userSettings.lengthUnit,
                        userSettings.numberFormat
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-2)]">Weight (total)</span>
                    <span className="text-right text-[var(--text)]">
                      {buildSheet.weight.totalKg.toFixed(1)} kg ({buildSheet.weight.kgPerM2Total} kg/m²)
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-2)]">Data runs</span>
                    <span className="text-right text-[var(--accent)]">
                      {buildSheet.dataMap.physicalPortCount} ports · {buildSheet.data.controllersCount} × {buildSheet.data.controller.name}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-2)]">Power runs</span>
                    <span className="text-right text-[var(--text)]">
                      {buildSheet.powerMap.physicalCircuitsCount} circuits ({buildSheet.power.mainsVoltage}V/{buildSheet.power.circuitAmps}A)
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-2)]">Heat output</span>
                    <span className="text-right text-[var(--text)]">
                      {buildSheet.power.heatBtuPerHourMax.toLocaleString()} BTU/h max
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-2)]">Viewing range</span>
                    <span className="text-right text-[var(--text)]">
                      {buildSheet.viewingDistance.minMeters}m min · {buildSheet.viewingDistance.comfortableMinMeters}–{buildSheet.viewingDistance.comfortableMaxMeters}m
                    </span>
                  </div>
                  <p className="text-[13px] text-[var(--text-2)] font-sans">
                    {buildSheet.viewingDistance.ruleText}
                  </p>
                </div>

                {/* 3-phase balancing */}
                <div className="pt-2 border-t border-[var(--edge)] space-y-1.5 font-sans">
                  <label className="flex items-center justify-between gap-2 cursor-pointer min-h-[40px]">
                    <span className="font-medium text-[var(--text)]">Three-phase balance (R/Y/B)</span>
                    <input
                      type="checkbox"
                      checked={threePhaseBalancing}
                      onChange={(e) => setThreePhaseBalancing(e.target.checked)}
                      className="size-4 accent-[var(--accent)]"
                    />
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 text-center text-[13px] spec-num">
                    {(["R", "Y", "B"] as const).map((ph) => (
                      <div key={ph} className="p-1.5 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)]">
                        <span className="text-[var(--text-2)] block">Phase {ph}</span>
                        <span className="font-semibold text-[var(--text)]">
                          {(buildSheet.powerMap.threePhase.phaseLoadsWatts[ph] / 1000).toFixed(2)} kW
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="text-[13px] text-[var(--text-2)]">
                    Phase imbalance: {buildSheet.powerMap.threePhase.imbalancePct}%
                  </p>
                </div>

                {/* Spares & BOM */}
                <div className="pt-2 border-t border-[var(--edge)] space-y-1.5 font-sans">
                  <div className="font-medium text-[var(--text)]">BOM &amp; spares</div>
                  <div className="space-y-1 text-[13px]">
                    {buildSheet.bom.items.map((item) => (
                      <div key={item.key} className="flex items-center justify-between gap-2">
                        <span className="text-[var(--text-2)] truncate">
                          {item.label}
                          {item.assumed ? " (assumed)" : ""}
                        </span>
                        <span className="spec-num text-[var(--text)] shrink-0">
                          {item.quantity} {item.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Internal dealer price estimate */}
                <div className="pt-2 border-t border-[var(--edge)] space-y-2 font-sans">
                  <div className="font-medium text-[var(--text)]">
                    Internal dealer estimate (not shared)
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Pricing unit basis"
                      value={pricingBasis}
                      onChange={(e) => setPricingBasis(e.target.value as PricingBasis)}
                      className="min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[13px] text-[var(--text)]"
                    >
                      <option value="cabinet">Per cabinet</option>
                      <option value="sqft">Per sq ft</option>
                      <option value="m2">Per m²</option>
                    </select>
                    <input
                      type="number"
                      aria-label="Dealer unit price rate"
                      placeholder={`Rate (${userSettings.currency})`}
                      value={unitPriceDraft}
                      onChange={(e) => setUnitPriceDraft(e.target.value)}
                      className="min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[13px] text-[var(--text)] spec-num"
                    />
                  </div>
                  {buildSheet.cost && (
                    <div className="p-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] space-y-1 text-[13px] spec-num">
                      <div className="flex justify-between">
                        <span className="text-[var(--text-2)]">Subtotal (w/ spares &amp; install)</span>
                        <span>{formatCurrencyAmount(buildSheet.cost.subtotalCost, userSettings.currency, userSettings.numberFormat)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--text-2)]">Tax ({buildSheet.cost.taxRatePct}%)</span>
                        <span>{formatCurrencyAmount(buildSheet.cost.taxAmount, userSettings.currency, userSettings.numberFormat)}</span>
                      </div>
                      <div className="flex justify-between font-semibold text-[var(--accent)]">
                        <span>Total incl. tax</span>
                        <span>{formatCurrencyAmount(buildSheet.cost.totalWithTax, userSettings.currency, userSettings.numberFormat)}</span>
                      </div>
                      <p className="text-[13px] font-sans text-[var(--text-2)]">
                        {buildSheet.cost.taxNote}
                      </p>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-[var(--edge)] font-sans">
                  <Link
                    href="/how-calculated"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] inline-flex items-center text-[13px] text-[var(--accent)] underline"
                  >
                    How these numbers are calculated
                  </Link>
                </div>
              </div>
            </details>

            {/* QUOTE ORDER 5: ACTIONS (Copy, PDF Template Pack, Engineering Exports, Share) */}
            <section className="space-y-2.5 pt-1">
              <div className="flex items-center gap-2">
                <label htmlFor="pdf-template-select" className="text-[13px] text-[var(--text-2)] shrink-0">
                  PDF format
                </label>
                <select
                  id="pdf-template-select"
                  value={pdfTemplate}
                  onChange={(e) => setPdfTemplate(e.target.value as PdfTemplateMode)}
                  className="flex-1 min-h-[40px] px-2 rounded-[6px] bg-[var(--bg)] border border-[var(--edge)] text-[13px] text-[var(--text)]"
                >
                  <option value="summary">Summary (1 page)</option>
                  <option value="detailed">Detailed Proposal (3-5 pages)</option>
                  <option value="technical">Technical Pack (CAD + Maps + BOM)</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleCopyQuotation}
                  data-testid="quote-copy-btn"
                  className="min-h-[42px] px-2 rounded-[6px] bg-[var(--raised)] hover:opacity-90 border border-[var(--edge)] text-[13px] font-medium text-[var(--text)] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedBOM ? (
                    <Check className="size-4 text-[var(--ok)]" strokeWidth={1.5} />
                  ) : (
                    <Copy className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
                  )}
                  <span>{copiedBOM ? "Copied" : "Copy"}</span>
                </button>
                <button
                  type="button"
                  disabled={(!photo && !isPlanMode) || pdfExporting}
                  onClick={handleExportPdf}
                  data-testid="quote-pdf-btn"
                  className="min-h-[42px] px-2 rounded-[6px] bg-[var(--raised)] hover:opacity-90 border border-[var(--edge)] disabled:opacity-40 text-[13px] font-medium text-[var(--text)] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FileText className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
                  <span>{pdfExporting ? "..." : "PDF"}</span>
                </button>
                <button
                  type="button"
                  disabled={!photo && !isPlanMode}
                  onClick={handleCreateShare}
                  data-testid="quote-share-btn"
                  className="min-h-[42px] px-2 rounded-[6px] bg-[var(--accent)] hover:opacity-90 disabled:opacity-40 text-[var(--accent-ink)] text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="size-4" strokeWidth={1.5} />
                  <span>Share</span>
                </button>
              </div>

              {/* Technical CAD / Designer Content Pack / Procurement Downloads */}
              <details className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] group">
                <summary className="px-3 min-h-[40px] flex items-center justify-between cursor-pointer text-[13px] font-medium text-[var(--text)] list-none">
                  <span>CAD elevation, content ZIP &amp; procurement BOM</span>
                  <ChevronDown className="size-4 text-[var(--text-2)] group-open:rotate-180 transition-transform" strokeWidth={1.5} />
                </summary>
                <div className="px-3 pb-3 pt-2 border-t border-[var(--edge)] space-y-2.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={handleDownloadElevationSvg}
                      data-testid="export-svg-btn"
                      className="min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] hover:border-[var(--accent)] text-[13px] text-[var(--text)] cursor-pointer"
                    >
                      Elevation SVG
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadElevationDxf}
                      data-testid="export-dxf-btn"
                      className="min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] hover:border-[var(--accent)] text-[13px] text-[var(--text)] cursor-pointer"
                    >
                      Elevation DXF
                    </button>
                    <button
                      type="button"
                      disabled={!photo || extraExportBusy === "zip"}
                      onClick={handleDownloadContentPackZip}
                      data-testid="export-zip-btn"
                      className="min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] hover:border-[var(--accent)] disabled:opacity-40 text-[13px] text-[var(--text)] cursor-pointer"
                    >
                      {extraExportBusy === "zip" ? "Packing..." : "Content ZIP"}
                    </button>
                    <button
                      type="button"
                      disabled={extraExportBusy === "xlsx"}
                      onClick={handleDownloadProcurementXlsx}
                      data-testid="export-xlsx-btn"
                      className="min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] hover:border-[var(--accent)] disabled:opacity-40 text-[13px] text-[var(--text)] cursor-pointer"
                    >
                      {extraExportBusy === "xlsx" ? "Writing..." : "BOM XLSX"}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadProcurementCsv}
                    data-testid="export-csv-btn"
                    className="w-full min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] hover:border-[var(--accent)] text-[13px] text-[var(--text)] cursor-pointer"
                  >
                    Download BOM CSV
                  </button>

                  {/* Good / Better / Best Comparison selector */}
                  <div className="pt-2 border-t border-[var(--edge)] space-y-1">
                    <span className="text-[13px] font-medium text-[var(--text-2)] block">
                      Include PDF comparison (Good / Better / Best)
                    </span>
                    <div className="space-y-1 max-h-28 overflow-y-auto">
                      {catalog
                        .filter((p) => p.id !== activeProduct.id)
                        .slice(0, 5)
                        .map((p) => {
                          const checked = compareProductIds.includes(p.id);
                          return (
                            <label key={p.id} className="flex items-center gap-2 text-[13px] text-[var(--text)] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setCompareProductIds((prev) => [...prev.slice(0, 1), p.id]);
                                  } else {
                                    setCompareProductIds((prev) => prev.filter((id) => id !== p.id));
                                  }
                                }}
                                className="size-4 accent-[var(--accent)]"
                              />
                              <span className="truncate">{p.name}</span>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                </div>
              </details>

              {shareInfo && (
                <div
                  data-testid="share-link-banner"
                  className="rounded-[6px] bg-[var(--bg)] border border-[var(--accent)] p-2.5 space-y-1.5 text-[13px]"
                >
                  <div className="flex items-center justify-between text-[var(--ok)] font-medium">
                    <span>Customer link ready (copied)</span>
                    <button
                      type="button"
                      onClick={async () => {
                        const { revokeShareLink } = await import("@/lib/share/shareStorage");
                        revokeShareLink(shareInfo.id);
                        setShareInfo(null);
                      }}
                      className="min-h-[40px] px-2 text-[var(--bad)] hover:underline cursor-pointer"
                    >
                      Revoke
                    </button>
                  </div>
                  <a
                    href={shareInfo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="share-created-url"
                    className="block truncate text-[var(--accent)] underline"
                  >
                    {shareInfo.url}
                  </a>
                </div>
              )}
            </section>
          </div>
        ) : activeTab === "look" ? (
          <div className="space-y-4">
            {/* Lighting environment */}
            <section className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Sun className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
                  <h3 className="text-[14px] font-semibold text-[var(--text)]">Site lighting</h3>
                  <InfoTooltip
                    label="Site lighting"
                    text="Simulates how bright the selected product looks against ambient daylight or indoor light."
                  />
                </div>
                <span className="text-[13px] font-semibold text-[var(--accent)] spec-num">
                  {activeProduct.nits.toLocaleString()} nits
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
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
                      title={`Recommended: ${rec.minNits.toLocaleString()}–${rec.maxNits.toLocaleString()} nits`}
                      className={`min-h-[42px] px-2.5 rounded-[6px] text-[13px] border flex items-center gap-1.5 transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--raised)] border-[var(--accent)] text-[var(--text)] font-semibold"
                          : "bg-[var(--panel)] border-[var(--edge)] text-[var(--text-2)] hover:text-[var(--text)]"
                      }`}
                    >
                      <Icon className="size-4 shrink-0" strokeWidth={1.5} />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Artwork / Video on Screen */}
            <section className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-[14px] font-semibold text-[var(--text)]">Screen content</h3>
                  <InfoTooltip
                    label="Screen content"
                    text="Upload an image or video to preview your customer's branding or media on the wall."
                  />
                </div>
                {selectedScreen.content && (
                  <button
                    type="button"
                    onClick={() => onRemoveLedContent(selectedScreen.id)}
                    className="min-h-[40px] px-2 text-[13px] text-[var(--bad)] hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={isUploading}
                onClick={() => contentFileInputRef.current?.click()}
                className="w-full min-h-[42px] px-3 rounded-[6px] border border-dashed border-[var(--edge)] hover:border-[var(--accent)] bg-[var(--panel)] text-[var(--text)] text-[13px] truncate cursor-pointer"
              >
                {uploadProgress
                  ? `${uploadProgress.stage} (${uploadProgress.fileName})`
                  : selectedScreen.content
                  ? `Replace: ${selectedScreen.content.name}`
                  : "Upload artwork or video"}
              </button>
              {uploadProgress && (
                <div className="w-full h-1.5 rounded bg-[var(--edge)] overflow-hidden" role="progressbar" aria-valuenow={uploadProgress.pct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full bg-[var(--accent)] transition-all duration-150" style={{ width: `${uploadProgress.pct}%` }} />
                </div>
              )}
            </section>

            {/* Brightness & Ambient Glare Sliders */}
            <section className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-3">
              <div>
                <div className="flex items-center justify-between text-[13px] mb-1">
                  <span className="flex items-center gap-1 text-[var(--text)] font-medium">
                    <span>Operating brightness</span>
                    <InfoTooltip
                      label="Operating brightness"
                      text="Adjust screen brightness output relative to full capacity."
                    />
                  </span>
                  <span className="spec-num text-[var(--accent)]">{selectedScreen.brightness}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Operating brightness percentage"
                  min={30}
                  max={150}
                  step={5}
                  value={selectedScreen.brightness}
                  onChange={(e) =>
                    onUpdateScreen(selectedScreen.id, { brightness: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-[var(--accent)] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[13px] mb-1">
                  <span className="flex items-center gap-1 text-[var(--text)] font-medium">
                    <span>Daylight glare veil</span>
                    <InfoTooltip
                      label="Daylight glare veil"
                      text="Controls how much ambient sunlight softens black contrast on the display."
                    />
                  </span>
                  <span className="spec-num text-[var(--text-2)]">{selectedScreen.blackLevel}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Daylight glare level"
                  min={0}
                  max={80}
                  step={2}
                  value={selectedScreen.blackLevel}
                  onChange={(e) =>
                    onUpdateScreen(selectedScreen.id, { blackLevel: parseInt(e.target.value, 10) })
                  }
                  className="w-full accent-[var(--accent)] cursor-pointer"
                />
              </div>
            </section>
          </div>
        ) : (
          /* ADVANCED TAB */
          <div className="space-y-4">
            {/* Improve photo accuracy (Vanishing Lines Calibration) + Per-Corner Residuals */}
            {onToggleLensCalibMode && (
              <section className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-[14px] font-semibold text-[var(--text)]">
                    Advanced: Improve photo accuracy
                  </h3>
                  <InfoTooltip
                    label="Improve photo accuracy"
                    text="Mark two pairs of parallel edges on the building so LedView estimates focal length without camera EXIF data."
                  />
                </div>
                <button
                  type="button"
                  onClick={onToggleLensCalibMode}
                  className={`w-full min-h-[42px] px-3 rounded-[6px] text-[13px] font-medium border cursor-pointer ${
                    isLensCalibMode
                      ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-ink)] font-semibold"
                      : "bg-[var(--panel)] border-[var(--edge)] text-[var(--text)] hover:border-[var(--accent)]"
                  }`}
                >
                  {isLensCalibMode
                    ? "Drawing parallel lines on photo..."
                    : "Advanced: Improve photo accuracy"}
                </button>
                {lensStatusNote && (
                  <p className="text-[13px] text-[var(--accent)]">{lensStatusNote}</p>
                )}

                <label className="block space-y-1 text-[13px]">
                  <span className="text-[var(--text-2)] block">Camera lens focal length (35mm eq)</span>
                  <select
                    data-testid="lens-focal-select"
                    value={Math.round(selectedScreen.focal35mm ?? 26)}
                    onChange={(e) => {
                      const f = Number(e.target.value) || 26;
                      onUpdateScreen(selectedScreen.id, {
                        focal35mm: f,
                        lensSource: f === 26 ? "assumed" : "estimated",
                      });
                    }}
                    className="w-full min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[var(--text)] spec-num"
                  >
                    <option value={18}>18 mm (Wide)</option>
                    <option value={24}>24 mm (Architectural)</option>
                    <option value={26}>26 mm (Phone wide default)</option>
                    <option value={35}>35 mm (Standard)</option>
                    <option value={50}>50 mm (Normal)</option>
                    <option value={85}>85 mm (Telephoto)</option>
                  </select>
                </label>

                {reliability && reliability.cornerResiduals.length > 0 && (
                  <div className="pt-2 border-t border-[var(--edge)] space-y-1 text-[13px]">
                    <div className="font-medium text-[var(--text-2)]">
                      Per-corner fit check (RMS {reliability.reprojectionRmsPx.toFixed(1)} px):
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 spec-num">
                      {reliability.cornerResiduals.map((cr) => (
                        <div
                          key={cr.key}
                          className="flex justify-between px-2 py-1 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)]"
                        >
                          <span className="text-[var(--text-2)]">{cr.key}</span>
                          <span className="text-[var(--text)]">{cr.errPx.toFixed(1)} px</span>
                        </div>
                      ))}
                    </div>
                    {reliability.spineResidualPx !== undefined && (
                      <div className="text-[13px] text-[var(--text-2)]">
                        Corner ridge fold: {reliability.spineResidualPx.toFixed(1)} px
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Hide behind objects (Occlusion Masks) */}
            <section className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-[14px] font-semibold text-[var(--text)]">
                    Hide behind objects
                  </h3>
                  <InfoTooltip
                    label="Hide behind objects"
                    text="Trace foreground poles, trees or beams that sit in front of the LED wall."
                  />
                </div>
                <span className="text-[13px] text-[var(--text-2)]">
                  {(selectedScreen.occlusionMasks ?? []).length} active
                </span>
              </div>
              <button
                type="button"
                onClick={() => onToggleOcclusionMode?.()}
                className={`w-full min-h-[42px] px-3 rounded-[6px] text-[13px] font-medium border cursor-pointer ${
                  isOcclusionMode
                    ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-ink)] font-semibold"
                    : "bg-[var(--panel)] border-[var(--edge)] text-[var(--text)] hover:border-[var(--accent)]"
                }`}
              >
                {isOcclusionMode ? "Tracing on canvas (click Finish)" : "Trace foreground object"}
              </button>

              {(selectedScreen.occlusionMasks ?? []).length > 0 && (
                <div className="space-y-1.5">
                  {(selectedScreen.occlusionMasks ?? []).map((mask, idx) => (
                    <div
                      key={mask.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[13px]"
                    >
                      <span className="truncate text-[var(--text)]">
                        Cutout {idx + 1} ({mask.points.length} pts)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <label className="text-[13px] text-[var(--text-2)] flex items-center gap-1">
                          <span>Softness</span>
                          <input
                            type="number"
                            min={0}
                            max={12}
                            step={0.5}
                            value={mask.featherPx}
                            onChange={(e) =>
                              onUpdateOcclusionMaskFeather?.(
                                selectedScreen.id,
                                mask.id,
                                parseFloat(e.target.value) || 0
                              )
                            }
                            className="w-12 min-h-[40px] bg-[var(--bg)] border border-[var(--edge)] rounded-[6px] px-1 text-right spec-num"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => onRemoveOcclusionMask?.(selectedScreen.id, mask.id)}
                          aria-label={`Remove cutout ${idx + 1}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--bad)]"
                        >
                          <Trash2 className="size-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Site photo management */}
            <section className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[14px] font-semibold text-[var(--text)]">Site photo</h3>
                <InfoTooltip
                  label="Site photo"
                  text="Replace the building photo or clear the scene."
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => bgFileInputRef.current?.click()}
                  className="flex-1 min-h-[40px] px-3 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[13px] hover:border-[var(--accent)] cursor-pointer"
                >
                  Change photo
                </button>
                <button
                  type="button"
                  onClick={onRemovePhoto}
                  className="min-h-[40px] px-3 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[13px] text-[var(--bad)] cursor-pointer"
                >
                  Clear photo
                </button>
              </div>
            </section>

            {/* Hardware Catalog + Units & Locale */}
            <section className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[14px] font-semibold text-[var(--text)]">
                  Units &amp; catalog
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCatalogModal(true)}
                  className="min-h-[40px] px-3 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[13px] text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                >
                  Manage catalog ({catalog.length})
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[13px]">
                <label className="space-y-1">
                  <span className="text-[var(--text-2)] block">Length display</span>
                  <select
                    value={userSettings.lengthUnit}
                    onChange={(e) =>
                      handleUpdateUserSettings({ lengthUnit: e.target.value as LengthUnit })
                    }
                    className="w-full min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[var(--text)]"
                  >
                    <option value="mm">Millimetres (mm)</option>
                    <option value="m">Metres (m)</option>
                    <option value="ft-in">Feet &amp; inches (ft-in)</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-2)] block">Area unit</span>
                  <select
                    value={userSettings.areaUnit}
                    onChange={(e) =>
                      handleUpdateUserSettings({ areaUnit: e.target.value as AreaUnit })
                    }
                    className="w-full min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[var(--text)]"
                  >
                    <option value="m2">Square metres (m²)</option>
                    <option value="sqft">Square feet (sq ft)</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-2)] block">Currency</span>
                  <select
                    value={userSettings.currency}
                    onChange={(e) =>
                      handleUpdateUserSettings({ currency: e.target.value as CurrencyCode })
                    }
                    className="w-full min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[var(--text)]"
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="AED">AED</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-2)] block">Number format</span>
                  <select
                    value={userSettings.numberFormat}
                    onChange={(e) =>
                      handleUpdateUserSettings({ numberFormat: e.target.value as NumberLocaleFormat })
                    }
                    className="w-full min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[var(--text)]"
                  >
                    <option value="en-IN">India (1,50,000)</option>
                    <option value="en-US">International (150,000)</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-2)] block">Tax % (confirm w/ accountant)</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={userSettings.taxRatePct}
                    onChange={(e) =>
                      handleUpdateUserSettings({
                        taxRatePct: Math.max(0, parseFloat(e.target.value) || 0),
                      })
                    }
                    className="w-full min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[var(--text)] spec-num"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-2)] block">Spare cabinets (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={25}
                    step={0.5}
                    value={userSettings.defaultSparePct}
                    onChange={(e) =>
                      handleUpdateUserSettings({
                        defaultSparePct: Math.max(0, parseFloat(e.target.value) || 0),
                      })
                    }
                    className="w-full min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[var(--text)] spec-num"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-2)] block">Brightness power factor</span>
                  <input
                    type="number"
                    min={0.2}
                    max={2.5}
                    step={0.1}
                    value={userSettings.brightnessPowerExponent}
                    onChange={(e) =>
                      handleUpdateUserSettings({
                        brightnessPowerExponent: Math.max(0.2, Math.min(2.5, parseFloat(e.target.value) || 1)),
                      })
                    }
                    className="w-full min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[var(--text)] spec-num"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-2)] block">Comfortable distance max (×)</span>
                  <input
                    type="number"
                    min={2}
                    max={6}
                    step={0.5}
                    value={userSettings.viewingMultiplierMax}
                    onChange={(e) =>
                      handleUpdateUserSettings({
                        viewingMultiplierMax: Math.max(2, parseFloat(e.target.value) || 3),
                      })
                    }
                    className="w-full min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[var(--text)] spec-num"
                  />
                </label>
              </div>
              <div className="pt-1">
                <Link
                  href="/how-calculated"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[13px] text-[var(--accent)] underline"
                >
                  How these numbers are calculated
                </Link>
              </div>
            </section>

            {/* Dealer Proposal Branding Profile */}
            <section className="rounded-[6px] border border-[var(--edge)] bg-[var(--bg)] p-3 space-y-2.5 text-[13px]">
              <h3 className="text-[14px] font-semibold text-[var(--text)]">
                Dealer proposal profile
              </h3>
              <div className="space-y-2">
                <label className="block space-y-1">
                  <span className="text-[var(--text-2)] block">Company name</span>
                  <input
                    type="text"
                    value={dealerProfile.companyName}
                    onChange={(e) => {
                      const next = { ...dealerProfile, companyName: e.target.value };
                      setDealerProfile(next);
                      saveDealerProfile(next);
                    }}
                    className="w-full min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[var(--text)]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[var(--text-2)] block">Contact email / phone</span>
                  <input
                    type="text"
                    value={dealerProfile.contactLine}
                    onChange={(e) => {
                      const next = { ...dealerProfile, contactLine: e.target.value };
                      setDealerProfile(next);
                      saveDealerProfile(next);
                    }}
                    className="w-full min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[var(--text)]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[var(--text-2)] block">Quote #</span>
                    <input
                      type="text"
                      value={dealerProfile.quoteNumber}
                      onChange={(e) => {
                        const next = { ...dealerProfile, quoteNumber: e.target.value };
                        setDealerProfile(next);
                        saveDealerProfile(next);
                      }}
                      className="w-full min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[var(--text)]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[var(--text-2)] block">Customer name</span>
                    <input
                      type="text"
                      value={dealerProfile.customerName}
                      onChange={(e) => {
                        const next = { ...dealerProfile, customerName: e.target.value };
                        setDealerProfile(next);
                        saveDealerProfile(next);
                      }}
                      className="w-full min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[var(--text)]"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-[var(--text-2)] block">Validity / terms</span>
                  <input
                    type="text"
                    value={dealerProfile.termsText}
                    onChange={(e) => {
                      const next = { ...dealerProfile, termsText: e.target.value };
                      setDealerProfile(next);
                      saveDealerProfile(next);
                    }}
                    className="w-full min-h-[40px] px-2 rounded-[6px] bg-[var(--panel)] border border-[var(--edge)] text-[var(--text)]"
                  />
                </label>
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Hardware Catalog Manager Modal */}
      {showCatalogModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[var(--panel)] border border-[var(--edge)] rounded-[6px] max-w-lg w-full p-5 text-[var(--text)] space-y-4 max-h-[85vh] overflow-y-auto text-[13px]">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-[15px] text-[var(--text)]">
                Dealer Hardware Catalog ({catalog.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowCatalogModal(false)}
                className="min-h-[40px] px-3 rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] text-[13px] text-[var(--text)]"
              >
                Close
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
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
                className="min-h-[40px] px-3 rounded-[6px] bg-[var(--raised)] border border-[var(--edge)] text-[13px]"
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
                className="min-h-[40px] px-3 rounded-[6px] bg-[var(--raised)] border border-[var(--edge)] text-[13px]"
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
                className="min-h-[40px] px-3 rounded-[6px] bg-[var(--raised)] border border-[var(--edge)] text-[13px]"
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
                className="min-h-[40px] px-3 rounded-[6px] bg-[var(--raised)] border border-[var(--edge)] text-[13px] text-[var(--accent)]"
              >
                Reset Defaults
              </button>
            </div>

            {catalogStatus && (
              <div className="text-[13px] text-[var(--accent)]">{catalogStatus}</div>
            )}

            <div className="space-y-2">
              {catalog.map((p) => (
                <div
                  key={p.id}
                  className="p-2.5 rounded-[6px] bg-[var(--bg)] border border-[var(--edge)] text-[13px] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text)] truncate">{p.name}</div>
                    <div className="text-[var(--text-2)] spec-num">
                      {p.cabinetMm.w}×{p.cabinetMm.h}mm · P{p.pitchMm.toFixed(2)} · {p.nits} nits · {p.ip}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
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
                      className="min-h-[40px] bg-[var(--panel)] border border-[var(--edge)] rounded-[6px] px-2 text-[13px]"
                    >
                      <option value="indoor">indoor</option>
                      <option value="outdoor">outdoor</option>
                      <option value="transparent">transparent</option>
                      <option value="flexible">flexible</option>
                    </select>
                    <input
                      type="number"
                      aria-label={`${p.name} brightness in nits`}
                      value={p.nits}
                      onChange={(e) => {
                        const n = parseInt(e.target.value, 10) || 1000;
                        const updated = catalog.map((item) =>
                          item.id === p.id ? { ...item, nits: n, isTypical: false } : item
                        );
                        setCatalog(updated);
                        saveCatalog(updated);
                      }}
                      className="w-20 min-h-[40px] bg-[var(--panel)] border border-[var(--edge)] rounded-[6px] px-2 text-right spec-num"
                      title="Brightness in nits"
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
});
