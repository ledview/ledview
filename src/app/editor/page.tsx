"use client";

import React, { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEditor } from "@/hooks/useEditor";
import { LeftSidebar } from "@/components/editor/LeftSidebar";
import { ControlsPanel } from "@/components/editor/ControlsPanel";
import { ExportButton } from "@/components/editor/ExportButton";
import { AccountButton } from "@/components/editor/AccountButton";
import { HistoryDrawer } from "@/components/editor/HistoryDrawer";
import { StepGuideBar, type EditorWorkflowStep } from "@/components/editor/StepGuideBar";
import {
  ArrowLeft,
  Save,
  FolderOpen,
  History,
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
      <div className="flex-1 h-full w-full bg-[var(--bg)] flex items-center justify-center text-[var(--text-2)] text-[13px] font-sans">
        Loading workspace...
      </div>
    ),
  }
);

export default function EditorPage() {
  const {
    background,
    isPlanMode,
    startPlanMode,
    exitPlanMode,
    screens,
    selectedId,
    isUploading,
    uploadProgress,
    isExporting,
    exportProgress,
    isAnimated,
    error,
    notice,
    clearNotice,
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
    projectHistory,
    activeProjectId,
    lastSavedAt,
    loadProjectFromHistory,
    deleteHistoryProject,
    renameHistoryProject,
    startNewProject,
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
  const trackedPhotoIdRef = React.useRef<string | null>(null);
  const trackedScreenCountRef = React.useRef<number>(0);

  useEffect(() => {
    if (background?.id && trackedPhotoIdRef.current !== background.id) {
      trackedPhotoIdRef.current = background.id;
      logTimingEvent("photo_added");
    }
  }, [background]);

  useEffect(() => {
    if (screens.length > trackedScreenCountRef.current) {
      logTimingEvent("screen_placed");
    }
    trackedScreenCountRef.current = screens.length;
  }, [screens.length]);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showDemoModal, setShowDemoModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showPerfHud, setShowPerfHud] = useState(false);
  const [perfHudSnapshot, setPerfHudSnapshot] = useState<{
    qualityLevel: number;
    fps: number;
    frameMs: number;
    renderScale: number;
    bloomEnabled: boolean;
    videoFpsCap: number;
    gpuMemoryMb: number;
    gpuMemoryWarn: boolean;
  } | null>(null);
  const [isOcclusionMode, setIsOcclusionMode] = useState(false);
  const [isLensCalibMode, setIsLensCalibMode] = useState(false);
  const [lensStatusNote, setLensStatusNote] = useState<string | null>(null);

  // Reference Scale Mode State
  const [refScaleConfig, setRefScaleConfig] = useState<{
    active: boolean;
    lengthMm: number;
    label: string;
  }>({ active: false, lengthMm: 2100, label: "door" });

  const photoQuickInputRef = useRef<HTMLInputElement | null>(null);
  const [requestedActionNonce, setRequestedActionNonce] = useState<{
    action: "scale" | "share";
    nonce: number;
  } | null>(null);

  useEffect(() => {
    startTimingSessionIfNeeded();
  }, []);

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
      } else if (e.shiftKey && e.key.toUpperCase() === "P" && !e.ctrlKey && !e.metaKey) {
        setShowPerfHud((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  useEffect(() => {
    if (!showPerfHud) return;
    const id = window.setInterval(() => {
      const p = (window as unknown as { __ledviewPerf?: typeof perfHudSnapshot }).__ledviewPerf;
      if (p) setPerfHudSnapshot({ ...p });
    }, 250);
    return () => window.clearInterval(id);
  }, [showPerfHud]);

  // Auto-instantiate model preset or sample photo once if specified in URL query
  useEffect(() => {
    if (typeof window === "undefined" || didInitQueryRef.current) return;
    didInitQueryRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const model = params.get("model");
    const mode = params.get("mode");

    if ((mode === "plan" || model) && screens.length === 0) {
      if (model === "column_wrap") {
        startPlanMode("cylindrical");
      } else if (model === "corner_90") {
        startPlanMode("l-shape");
      } else if (model === "curved_stage") {
        startPlanMode("curved");
      } else if (model === "custom_poly") {
        startPlanMode("custom");
      } else if (model === "multi_screen") {
        startPlanMode("flat");
        setTimeout(() => addLedScreen("curved"), 60);
      } else {
        startPlanMode("flat");
      }
    }
  }, [screens.length, addLedScreen, startPlanMode]);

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

  const activeScreen = screens.find((s) => s.id === selectedId) || screens[0] || null;
  const hasRealSize = Boolean(
    activeScreen &&
      ((activeScreen.scaleSource && activeScreen.scaleSource !== "none") ||
        (activeScreen.physicalSpec?.widthMm && activeScreen.scaleBadge))
  );
  const hasWorkspace = Boolean(background) || isPlanMode;
  const currentWorkflowStep: EditorWorkflowStep = !hasWorkspace
    ? 1
    : screens.length === 0
    ? 2
    : !hasRealSize
    ? 3
    : 4;

  const handleWorkflowStepAction = (step: EditorWorkflowStep) => {
    if (step === 1) {
      photoQuickInputRef.current?.click();
    } else if (step === 2) {
      addLedScreen("flat");
    } else if (step === 3) {
      setRequestedActionNonce({ action: "scale", nonce: Date.now() });
    } else {
      setRequestedActionNonce({ action: "share", nonce: Date.now() });
    }
  };

  return (
    <div className="editor-theme dark flex flex-col h-screen w-screen overflow-hidden bg-[var(--bg)] text-[var(--text)] font-sans text-[14px]">
      <input
        ref={photoQuickInputRef}
        type="file"
        accept="image/png, image/jpeg, image/jpg, image/webp, video/mp4, video/webm, video/quicktime"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleBackgroundUpload(file);
          e.target.value = "";
        }}
      />

      {/* Mobile Viewport Gate (< 768px) */}
      <div className="flex md:hidden flex-1 flex-col items-center justify-center p-6 text-center space-y-4 bg-[var(--bg)]">
        <h1 className="text-[20px] font-semibold text-[var(--text)]">LEDVIEW</h1>
        <p className="text-[15px] leading-relaxed text-[var(--text)] max-w-sm">
          Open on a laptop to build mockups. Shared links and proposals work on phones.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="min-h-[42px] px-4 rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] text-[14px] font-semibold inline-flex items-center"
          >
            Back to overview
          </Link>
        </div>
      </div>

      {/* Top Navigation Bar (Desktop / Laptop) */}
      <header className="hidden md:flex flex-wrap min-h-[54px] border-b border-[var(--edge)] bg-[var(--panel)] px-3 py-1 items-center justify-between gap-1.5 z-20">
        <div className="flex items-center gap-2">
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

        {/* 4-Step Guided Top Workflow Bar */}
        <StepGuideBar
          currentStep={currentWorkflowStep}
          hasBackground={hasWorkspace}
          hasScreen={screens.length > 0}
          hasRealSize={hasRealSize}
          onPrimaryAction={handleWorkflowStepAction}
          onSelectStep={handleWorkflowStepAction}
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            className="min-h-[40px] min-w-[40px] rounded-[6px] bg-[var(--raised)] hover:opacity-90 border border-[var(--edge)] text-[var(--text-2)] hover:text-[var(--text)] flex items-center justify-center"
            title="Keyboard shortcuts & demo (?)"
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
            data-testid="history-btn"
            onClick={() => setShowHistoryModal(true)}
            className="min-h-[40px] px-3 rounded-[6px] bg-[var(--raised)] hover:opacity-90 border border-[var(--edge)] text-[13px] font-medium text-[var(--text)] flex items-center gap-1.5 transition-colors duration-150 cursor-pointer"
            title="View previous saved projects"
          >
            <History className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
            <span>History</span>
            {projectHistory.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-[4px] bg-[var(--panel)] border border-[var(--edge)] text-[11px] spec-num text-[var(--text-2)]">
                {projectHistory.length}
              </span>
            )}
          </button>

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
            title={lastSavedAt ? "Autosaved in browser · Click to download .ledview backup" : "Save scene to .ledview file & browser storage"}
          >
            <Save className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
            <span>Save</span>
            {lastSavedAt && (
              <span className="hidden xl:inline text-[11px] text-[var(--ok)] font-normal">
                · Saved
              </span>
            )}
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

          {notice && (
            <div
              data-testid="keep-in-view-notice"
              className="min-h-[40px] text-[13px] text-[var(--warn)] bg-[var(--raised)] border border-[var(--warn)] px-3 py-1 rounded-[6px] flex items-center gap-2"
            >
              <span>{notice.message}</span>
              {notice.canUndo && (
                <button
                  type="button"
                  onClick={() => {
                    undo();
                    clearNotice();
                  }}
                  className="text-[var(--accent)] underline font-semibold cursor-pointer"
                >
                  Undo
                </button>
              )}
              <button
                type="button"
                onClick={clearNotice}
                aria-label="Dismiss notice"
                className="text-[var(--text-2)] hover:text-[var(--text)]"
              >
                <X className="size-3.5" strokeWidth={1.5} />
              </button>
            </div>
          )}

          <AccountButton />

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
      <main className="hidden md:flex flex-1 overflow-hidden relative">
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
          onCornersChange={updateScreenCorners}
          onMoveScreen={moveScreen}
          onRotateScreen={rotateScreen}
          onScaleScreen={scaleScreen}
          onUpdateCurveIntensity={updateCurveIntensity}
          onRemoveScreen={removeLedScreen}
          onResetScreen={resetScreenPerspective}
          transformMode={transformMode}
          onSetTransformMode={setTransformMode}
          hasActiveVideo={hasActiveVideo}
          isUploading={isUploading}
          isPlanMode={isPlanMode}
          onStartPlanMode={startPlanMode}
          onExitPlanMode={exitPlanMode}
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
          uploadProgress={uploadProgress}
          isPlanMode={isPlanMode}
          onStartPlanMode={() => startPlanMode("flat")}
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
          requestedActionNonce={requestedActionNonce}
        />
      </main>

      {/* Dev Perf HUD (Shift+P) */}
      {showPerfHud && (
        <div
          data-testid="perf-hud"
          className="fixed bottom-4 left-4 z-50 bg-[var(--panel)] border border-[var(--edge)] rounded-[6px] px-3 py-2 text-[12px] spec-num text-[var(--text)] space-y-0.5 pointer-events-none"
        >
          <div className="font-semibold text-[var(--accent)]">PERF HUD (Shift+P)</div>
          <div>
            {perfHudSnapshot
              ? `L${perfHudSnapshot.qualityLevel} · ${perfHudSnapshot.fps} fps (${perfHudSnapshot.frameMs} ms) · scale ${perfHudSnapshot.renderScale} · bloom ${perfHudSnapshot.bloomEnabled ? "on" : "off"} · cap ${perfHudSnapshot.videoFpsCap}fps`
              : "Waiting for WebGL frames..."}
          </div>
          {perfHudSnapshot && (
            <div className={perfHudSnapshot.gpuMemoryWarn ? "text-[var(--bad)]" : "text-[var(--text-2)]"}>
              {`GPU est: ${perfHudSnapshot.gpuMemoryMb} MB${perfHudSnapshot.gpuMemoryWarn ? " (HIGH)" : ""}`}
            </div>
          )}
        </div>
      )}

      {/* Saved Project History Modal */}
      <HistoryDrawer
        open={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        projects={projectHistory}
        activeProjectId={activeProjectId}
        onOpenProject={loadProjectFromHistory}
        onDeleteProject={deleteHistoryProject}
        onRenameProject={renameHistoryProject}
        onNewProject={startNewProject}
      />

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
            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowHelpModal(false);
                  setShowDemoModal(true);
                }}
                className="min-h-[38px] px-3 rounded-[6px] bg-[var(--raised)] hover:opacity-90 border border-[var(--edge)] text-[13px] font-medium text-[var(--text)] inline-flex items-center gap-1.5"
              >
                <PlayCircle className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
                <span>Watch 90s walkthrough</span>
              </button>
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
                <strong className="text-[var(--text)]">Upload a site photo</strong> or click Start without a photo on the center canvas.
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
