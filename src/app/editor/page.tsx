"use client";

import React, { useState, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEditor } from "@/hooks/useEditor";
import { LeftSidebar } from "@/components/editor/LeftSidebar";
import { ControlsPanel } from "@/components/editor/ControlsPanel";
import { ExportButton } from "@/components/editor/ExportButton";
import {
  ArrowLeft,
  Save,
  FolderOpen,
  RotateCcw,
  Undo2,
  Redo2,
  HelpCircle,
  PlayCircle,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getGeometryBounds } from "@/lib/perspective";
import { computeMmPerPixelFromReference } from "@/lib/scale/homographyScale";
import { logTimingEvent, startTimingSessionIfNeeded } from "@/lib/analytics/timingEvents";
import { computeFocalFromVanishingLines } from "@/lib/camera/vanishing";
import type { Point, VanishingLinesData } from "@/types/editor";

const CanvasEditor = dynamic(
  () => import("@/components/editor/CanvasEditor").then((mod) => mod.CanvasEditor),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 h-full w-full bg-[#121013] flex items-center justify-center text-[#8c8681] text-xs font-mono">
        Loading Canvas Engine...
      </div>
    ),
  }
);

interface ChecklistProgress {
  placed: boolean;
  scaled: boolean;
  product: boolean;
  grid: boolean;
  shared: boolean;
  dismissed: boolean;
}

const CHECKLIST_STORAGE_KEY = "ledview_onboarding_checklist_v1";

export default function EditorPage() {
  const {
    background,
    screens,
    selectedId,
    isUploading,
    isExporting,
    exportProgress,
    isAnimated,
    error,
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
    updateSingleCorner,
    moveScreen,
    updateScreen,
    updatePhysicalSpec,
    resetScreenPerspective,
    handleBackgroundUpload,
    removeBackground,
    handleLedContentUpload,
    removeLedContent,
    setSelectedId,
    exportMockup,
    cancelExport,
    saveProjectToFile,
    loadProjectFromFile,
    loadAutosavedProject,
    hasAutosavedProject,
    loadSamplePhoto,
    undo,
    redo,
    canUndo,
    canRedo,
    addOcclusionMask,
    removeOcclusionMask,
    updateOcclusionMaskFeather,
    clearError,
  } = useEditor();

  const projectFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const didInitQueryRef = React.useRef<boolean>(false);
  const pendingModelRef = React.useRef<string | null>(null);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showDemoModal, setShowDemoModal] = useState(false);
  const [isOcclusionMode, setIsOcclusionMode] = useState(false);
  const [isLensCalibMode, setIsLensCalibMode] = useState(false);
  const [lensStatusNote, setLensStatusNote] = useState<string | null>(null);

  // Reference Scale Mode State
  const [refScaleConfig, setRefScaleConfig] = useState<{
    active: boolean;
    lengthMm: number;
    label: string;
  }>({ active: false, lengthMm: 2100, label: "door" });

  // First-run checklist state (Part G)
  const [checklist, setChecklist] = useState<ChecklistProgress>(() => {
    if (typeof window === "undefined") {
      return { placed: false, scaled: false, product: false, grid: false, shared: false, dismissed: false };
    }
    try {
      const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as ChecklistProgress;
    } catch {
      // ignore
    }
    return { placed: false, scaled: false, product: false, grid: false, shared: false, dismissed: false };
  });

  const updateChecklist = useCallback((patch: Partial<ChecklistProgress>) => {
    setChecklist((prev) => {
      const next = { ...prev, ...patch };
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  }, []);

  // Auto-tick "Place a screen" when screens.length > 0
  useEffect(() => {
    startTimingSessionIfNeeded();
    if (screens.length > 0 && !checklist.placed) {
      updateChecklist({ placed: true });
    }
  }, [screens.length, checklist.placed, updateChecklist]);

  // Global Ctrl+Z / Ctrl+Y Undo/Redo shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA" ||
        document.activeElement?.tagName === "SELECT"
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (e.key === "?" && !e.ctrlKey && !e.metaKey) {
        setShowHelpModal((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  // Auto-instantiate model preset or sample photo once if specified in URL query
  useEffect(() => {
    if (typeof window === "undefined" || didInitQueryRef.current) return;
    didInitQueryRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const model = params.get("model");
    const sample = params.get("sample");

    if (sample && !background) {
      if (model) pendingModelRef.current = model;
      const sampleMap: Record<string, { url: string; file: string }> = {
        auditorium: {
          url: "/api/fixture-photo?name=auditorium-stage.jpg",
          file: "auditorium-stage.jpg",
        },
        facade: {
          url: "/api/fixture-photo?name=brown-facade.jpg",
          file: "brown-facade.jpg",
        },
        corner: {
          url: "/api/fixture-photo?name=ksfe-corner.jpg",
          file: "ksfe-corner.jpg",
        },
        storefront: {
          url: "/api/fixture-photo?name=feroze-storefront.jpg",
          file: "feroze-storefront.jpg",
        },
        window: {
          url: "/api/fixture-photo?name=window-opening.jpg",
          file: "window-opening.jpg",
        },
      };
      const picked = sampleMap[sample] || sampleMap.auditorium;
      loadSamplePhoto(picked.url, picked.file);
      return;
    }

    if (model && screens.length === 0) {
      if (model === "column_wrap") {
        addLedScreen("cylindrical");
      } else if (model === "corner_90") {
        addLedScreen("l-shape");
      } else if (model === "curved_stage") {
        addLedScreen("curved");
      } else if (model === "custom_poly") {
        addLedScreen("custom");
      } else if (model === "multi_screen") {
        addLedScreen("flat");
        setTimeout(() => addLedScreen("curved"), 60);
      } else if (model === "flat_wall") {
        addLedScreen("flat");
      }
    }
  }, [background, screens.length, addLedScreen, loadSamplePhoto]);

  // Place requested query-param screen centered once the sample photo finishes decoding
  useEffect(() => {
    const model = pendingModelRef.current;
    if (!model || !background || screens.length > 0) return;
    pendingModelRef.current = null;
    if (model === "column_wrap") {
      addLedScreen("cylindrical");
    } else if (model === "corner_90") {
      addLedScreen("l-shape");
    } else if (model === "curved_stage") {
      addLedScreen("curved");
    } else if (model === "custom_poly") {
      addLedScreen("custom");
    } else if (model === "multi_screen") {
      addLedScreen("flat");
      setTimeout(() => addLedScreen("curved"), 60);
    } else if (model === "flat_wall") {
      addLedScreen("flat");
    }
  }, [background, screens.length, addLedScreen]);

  const handleReferenceScaleComplete = (p1: Point, p2: Point) => {
    const mmPerPx = computeMmPerPixelFromReference(p1, p2, refScaleConfig.lengthMm);
    const activeScreen = screens.find((s) => s.id === selectedId) || screens[0];
    if (mmPerPx > 0 && activeScreen) {
      const bounds = getGeometryBounds(activeScreen.geometry);
      const widthMm = Math.max(100, Math.round(bounds.width * mmPerPx));
      const heightMm = Math.max(100, Math.round(bounds.height * mmPerPx));
      updatePhysicalSpec(activeScreen.id, { widthMm, heightMm });
      updateScreen(activeScreen.id, {
        scaleSource: "reference",
        referencePoints: [p1, p2],
        scaleBadge: `Scale: reference ${refScaleConfig.label}, ±5%`,
      });
      updateChecklist({ scaled: true });
      logTimingEvent("scale_set");
    }
    setRefScaleConfig((prev) => ({ ...prev, active: false }));
  };

  const handleLensCalibComplete = (data: VanishingLinesData) => {
    const activeScreen = screens.find((s) => s.id === selectedId) || screens[0];
    if (background && activeScreen) {
      const res = computeFocalFromVanishingLines(data, background.width, background.height);
      if (res.ok) {
        updateScreen(activeScreen.id, {
          vanishingLines: data,
          focal35mm: res.focal35mm,
          lensSource: "vanishing_lines",
        });
        setLensStatusNote(`Calibrated: ${res.focal35mm.toFixed(1)}mm eq`);
      } else {
        updateScreen(activeScreen.id, {
          vanishingLines: undefined,
          focal35mm: res.focal35mm,
          lensSource: "assumed",
        });
        setLensStatusNote(res.reason || "Unstable — kept 26 mm");
      }
    }
    setIsLensCalibMode(false);
  };

  return (
    <div className="editor-theme dark flex flex-col h-screen w-screen overflow-hidden bg-[var(--bg)] text-[var(--text)] font-sans text-[14px]">
      {/* Top Navigation Bar */}
      <header className="min-h-[52px] border-b border-[var(--edge)] bg-[var(--panel)] px-4 flex items-center justify-between z-20">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="min-h-[40px] px-2 flex items-center gap-1.5 text-[var(--text-2)] hover:text-[var(--text)] transition-colors duration-150 text-[13px] font-medium rounded-[6px]"
          >
            <ArrowLeft className="size-4" strokeWidth={1.5} />
            <span>Home</span>
          </Link>

          <div className="h-4 w-px bg-[var(--edge)]" />

          <h1 className="text-[14px] font-semibold tracking-tight text-[var(--text)] flex items-center gap-2">
            <span>LEDVIEW</span>
          </h1>

          <div className="h-4 w-px bg-[var(--edge)]" />

          {/* Undo / Redo Buttons */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canUndo}
              onClick={undo}
              className="min-h-[40px] min-w-[40px] p-2 rounded-[6px] hover:bg-[var(--raised)] disabled:opacity-40 text-[var(--text-2)] hover:text-[var(--text)] transition-colors duration-150 flex items-center justify-center"
              title="Undo (Ctrl+Z)"
              aria-label="Undo (Ctrl+Z)"
            >
              <Undo2 className="size-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={redo}
              className="min-h-[40px] min-w-[40px] p-2 rounded-[6px] hover:bg-[var(--raised)] disabled:opacity-40 text-[var(--text-2)] hover:text-[var(--text)] transition-colors duration-150 flex items-center justify-center"
              title="Redo (Ctrl+Y)"
              aria-label="Redo (Ctrl+Y)"
            >
              <Redo2 className="size-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDemoModal(true)}
            className="hidden sm:flex min-h-[40px] px-3 rounded-[6px] bg-[var(--raised)] hover:opacity-90 border border-[var(--edge)] text-[13px] font-medium text-[var(--text)] items-center gap-1.5"
            title="Watch 90-second walkthrough"
          >
            <PlayCircle className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
            <span>90s Demo</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            className="min-h-[40px] min-w-[40px] rounded-[6px] bg-[var(--raised)] hover:opacity-90 border border-[var(--edge)] text-[var(--text-2)] hover:text-[var(--text)] flex items-center justify-center"
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts (?)"
          >
            <HelpCircle className="size-4" strokeWidth={1.5} />
          </button>

          {hasAutosavedProject && !background && screens.length === 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={loadAutosavedProject}
              className="text-[13px] border-[var(--accent)] text-[var(--accent)]"
              title="Resume previously autosaved scene"
            >
              <RotateCcw className="size-4 mr-1" strokeWidth={1.5} />
              Resume
            </Button>
          )}

          <input
            ref={projectFileInputRef}
            type="file"
            accept=".ledview,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) loadProjectFromFile(file);
              e.target.value = "";
            }}
          />

          <button
            type="button"
            onClick={() => projectFileInputRef.current?.click()}
            className="min-h-[40px] px-3 rounded-[6px] bg-[var(--raised)] hover:opacity-90 border border-[var(--edge)] text-[13px] font-medium text-[var(--text)] flex items-center gap-1.5 transition-colors duration-150"
            title="Open an existing .ledview project file"
          >
            <FolderOpen className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
            <span>Open</span>
          </button>

          <button
            type="button"
            disabled={!background && screens.length === 0}
            onClick={() => saveProjectToFile()}
            className="min-h-[40px] px-3 rounded-[6px] bg-[var(--raised)] hover:opacity-90 border border-[var(--edge)] text-[13px] font-medium text-[var(--text)] disabled:opacity-40 flex items-center gap-1.5 transition-colors duration-150"
            title="Save scene to .ledview file & browser storage"
          >
            <Save className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
            <span>Save</span>
          </button>

          <div className="h-4 w-px bg-[var(--edge)] mx-0.5" />

          {error && (
            <button
              type="button"
              onClick={clearError}
              className="min-h-[40px] text-[13px] text-[var(--bad)] bg-[var(--raised)] border border-[var(--bad)] px-3 py-1 rounded-[6px] flex items-center gap-1.5"
              title="Click to dismiss"
            >
              <span>{error}</span>
              <X className="size-4" strokeWidth={1.5} />
            </button>
          )}

          <ExportButton
            disabled={!background || screens.length === 0}
            isExporting={isExporting}
            exportProgress={exportProgress}
            isAnimated={isAnimated}
            onExport={(mode, videoOpts) => {
              exportMockup(mode, videoOpts);
            }}
            onCancelExport={cancelExport}
          />
        </div>
      </header>

      {/* Main Studio Workspace: 3-Panel Layout */}
      <main className="flex-1 flex overflow-hidden relative">
        <LeftSidebar
          screens={screens}
          selectedId={selectedId}
          onSelectId={setSelectedId}
          onAddScreen={addLedScreen}
          onRemoveScreen={removeLedScreen}
          onToggleVisibility={(id, visible) => updateScreen(id, { visible })}
          onChangeShape={changeScreenShape}
        />

        <CanvasEditor
          photo={background}
          onPhotoUpload={handleBackgroundUpload}
          screens={screens}
          selectedId={selectedId}
          onSelectId={setSelectedId}
          onCornerChange={updateSingleCorner}
          onMoveScreen={moveScreen}
          onRotateScreen={rotateScreen}
          onScaleScreen={scaleScreen}
          onUpdateCurveIntensity={updateCurveIntensity}
          onRemoveScreen={removeLedScreen}
          transformMode={transformMode}
          onSetTransformMode={setTransformMode}
          hasActiveVideo={hasActiveVideo}
          isUploading={isUploading}
          onLoadSamplePhoto={loadSamplePhoto}
          isReferenceScaleMode={refScaleConfig.active}
          onReferenceScaleComplete={handleReferenceScaleComplete}
          onCancelReferenceScale={() => setRefScaleConfig((p) => ({ ...p, active: false }))}
          isOcclusionMode={isOcclusionMode}
          onOcclusionMaskComplete={(points) => {
            const targetId = selectedId || screens[0]?.id;
            if (targetId) addOcclusionMask(targetId, points, 1.5);
            setIsOcclusionMode(false);
          }}
          onCancelOcclusionMode={() => setIsOcclusionMode(false)}
          isLensCalibMode={isLensCalibMode}
          onLensCalibComplete={handleLensCalibComplete}
          onCancelLensCalib={() => setIsLensCalibMode(false)}
        />

        <ControlsPanel
          photo={background}
          onPhotoUpload={handleBackgroundUpload}
          onRemovePhoto={removeBackground}
          screens={screens}
          selectedId={selectedId}
          onSelectId={setSelectedId}
          onAddLedScreen={() => addLedScreen("flat")}
          onRemoveLedScreen={removeLedScreen}
          onUpdateScreen={updateScreen}
          onUpdateCorner={updateSingleCorner}
          onResetPerspective={resetScreenPerspective}
          onLedContentUpload={handleLedContentUpload}
          onRemoveLedContent={removeLedContent}
          transformMode={transformMode}
          onSetTransformMode={setTransformMode}
          onRotateScreen={rotateScreen}
          onScaleScreen={scaleScreen}
          onChangeShape={changeScreenShape}
          onUpdatePhysicalSpec={updatePhysicalSpec}
          onAddCustomPoint={addCustomPoint}
          onRemoveCustomPoint={removeCustomPoint}
          onApplyCustomPreset={applyCustomPreset}
          isUploading={isUploading}
          isReferenceScaleMode={refScaleConfig.active}
          onStartReferenceScale={(lengthMm, label) =>
            setRefScaleConfig({ active: true, lengthMm, label })
          }
          isOcclusionMode={isOcclusionMode}
          onToggleOcclusionMode={() => setIsOcclusionMode((v) => !v)}
          onRemoveOcclusionMask={removeOcclusionMask}
          onUpdateOcclusionMaskFeather={updateOcclusionMaskFeather}
          isLensCalibMode={isLensCalibMode}
          onToggleLensCalibMode={() => setIsLensCalibMode((v) => !v)}
          lensStatusNote={lensStatusNote}
          onChecklistAction={(action) => {
            if (action === "scale") updateChecklist({ scaled: true });
            if (action === "product") updateChecklist({ product: true });
            if (action === "grid") updateChecklist({ grid: true });
            if (action === "share") updateChecklist({ shared: true });
          }}
        />
      </main>

      {/* Keyboard Shortcuts (?) Modal */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[var(--panel)] border border-[var(--edge)] rounded-[6px] max-w-md w-full p-5 text-[var(--text)] space-y-3 text-[13px]">
            <div className="flex items-center justify-between border-b border-[var(--edge)] pb-2">
              <h3 className="font-semibold text-[15px] text-[var(--text)]">Studio Shortcuts</h3>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="min-h-[40px] px-3 rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] text-[var(--text)] hover:opacity-90 text-[13px]"
              >
                Close
              </button>
            </div>
            <div className="space-y-1.5 text-[13px]">
              {[
                ["Space + Drag", "Pan around site photo"],
                ["Mouse Wheel", "Zoom canvas view"],
                ["Alt + Wheel / + / -", "Scale selected screen"],
                ["T / R / S", "Move / Rotate / Scale mode"],
                ["Arrow Keys", "Nudge screen 1px (Shift = 10px)"],
                ["Ctrl+Z / Ctrl+Y", "Undo / Redo (50 steps)"],
                ["Delete / Backspace", "Remove selected screen"],
                ["?", "Toggle this shortcuts sheet"],
              ].map(([k, desc]) => (
                <div key={k} className="flex justify-between py-1.5 border-b border-[var(--edge)]">
                  <span className="spec-num text-[var(--accent)] font-medium">{k}</span>
                  <span className="text-[var(--text-2)]">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 90-Second Demo Walkthrough Modal */}
      {showDemoModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-[var(--panel)] border border-[var(--edge)] rounded-[6px] max-w-md w-full p-5 text-[var(--text)] space-y-3 text-[14px]">
            <div className="flex items-center justify-between border-b border-[var(--edge)] pb-2">
              <h3 className="font-semibold text-[15px] text-[var(--text)]">
                90-Second Dealer Quickstart
              </h3>
              <button
                type="button"
                onClick={() => setShowDemoModal(false)}
                className="min-h-[40px] px-3 rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] text-[var(--text)] hover:opacity-90 text-[13px]"
              >
                Close
              </button>
            </div>
            <ol className="space-y-2 text-[var(--text-2)] list-decimal pl-5 leading-relaxed">
              <li>
                <strong className="text-[var(--text)]">Upload or try a sample photo</strong> on the center canvas.
              </li>
              <li>
                <strong className="text-[var(--text)]">Pick a screen shape</strong> and drag the corners onto the wall.
              </li>
              <li>
                <strong className="text-[var(--text)]">Set real-world scale</strong> in the Quote Sheet by typing Width (mm) or drawing a reference line over a door.
              </li>
              <li>
                <strong className="text-[var(--text)]">Select a product and lighting</strong> to inspect real cabinets, power, weight, data ports, and washout warnings.
              </li>
              <li>
                <strong className="text-[var(--text)]">Send to customer</strong> using Share Link or Export PDF Proposal.
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
