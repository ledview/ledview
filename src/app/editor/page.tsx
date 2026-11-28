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
  CheckCircle2,
  Circle,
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
      loadSamplePhoto("/showcase/showcase_01.png", "sample-auditorium.png");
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

  const completedStepsCount = [
    checklist.placed,
    checklist.scaled,
    checklist.product,
    checklist.grid,
    checklist.shared,
  ].filter(Boolean).length;

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#121013] text-[#f3eee9] font-sans selection:bg-[#38e1ff]/30">
      {/* Top Navigation Bar */}
      <header className="h-11 border-b border-[#2d2830] bg-[#161418] px-3.5 flex items-center justify-between z-20 font-sans">
        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            className="flex items-center gap-1.5 text-[#8c8681] hover:text-[#f3eee9] transition-colors text-xs font-mono font-medium mr-1"
          >
            <ArrowLeft className="size-3" />
            <span>Home</span>
          </Link>

          <div className="h-3.5 w-px bg-[#2d2830]" />

          <div className="flex items-center gap-2">
            <div className="size-5 rounded-full border border-[#38e1ff]/70 bg-[#38e1ff]/10 flex items-center justify-center relative shadow-[0_0_8px_#38e1ff]">
              <div className="w-2.5 h-[2px] bg-[#38e1ff] rounded-full" />
            </div>
            <h1 className="text-xs font-black tracking-tight uppercase font-mono text-[#f3eee9] flex items-center gap-1.5">
              <span>LEDVIEW</span>
              <span className="text-[10px] text-[#8c8681] font-normal lowercase tracking-normal">
                studio
              </span>
            </h1>
          </div>

          <div className="h-3.5 w-px bg-[#2d2830] mx-0.5" />

          {/* Undo / Redo Buttons */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={!canUndo}
              onClick={undo}
              className="p-1 rounded hover:bg-[#252227] disabled:opacity-30 text-[#a59f99] hover:text-white transition-colors"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="size-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={redo}
              className="p-1 rounded hover:bg-[#252227] disabled:opacity-30 text-[#a59f99] hover:text-white transition-colors"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="size-3.5" />
            </button>
          </div>

          <span className="hidden md:inline-block text-[9px] font-mono uppercase bg-[#1c191d] px-2 py-0.5 rounded border border-[#2d2830] text-[#a59f99]">
            {screens.length} {screens.length === 1 ? "Display" : "Displays"} · 1:1 MM
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowDemoModal(true)}
            className="hidden sm:flex h-6 px-2 rounded bg-[#1c191d] hover:bg-[#252227] border border-[#2d2830] text-[10px] font-mono text-[#38e1ff] items-center gap-1"
            title="Watch 90-second walkthrough"
          >
            <PlayCircle className="size-3" />
            <span>90s Demo</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            className="h-6 w-6 rounded bg-[#1c191d] hover:bg-[#252227] border border-[#2d2830] text-[#a59f99] hover:text-white flex items-center justify-center"
            title="Keyboard shortcuts (?)"
          >
            <HelpCircle className="size-3.5" />
          </button>

          {hasAutosavedProject && !background && screens.length === 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={loadAutosavedProject}
              className="h-6 text-[10.5px] font-mono border-[#ffab3d]/50 bg-[#ffab3d]/10 hover:bg-[#ffab3d]/20 text-[#ffab3d] font-bold px-2.5 rounded"
              title="Resume previously autosaved scene"
            >
              <RotateCcw className="size-2.5 mr-1" />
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
            className="h-6 px-2.5 rounded bg-[#1c191d] hover:bg-[#252227] border border-[#2d2830] text-[10px] font-mono text-[#a59f99] hover:text-[#f3eee9] flex items-center gap-1 transition-colors"
            title="Open an existing .ledview project file"
          >
            <FolderOpen className="size-3 text-[#38e1ff]" />
            <span>Open</span>
          </button>

          <button
            type="button"
            disabled={!background && screens.length === 0}
            onClick={() => saveProjectToFile()}
            className="h-6 px-2.5 rounded bg-[#1c191d] hover:bg-[#252227] border border-[#2d2830] text-[10px] font-mono text-[#a59f99] hover:text-[#f3eee9] disabled:opacity-40 flex items-center gap-1 transition-colors"
            title="Save scene to .ledview file & browser storage"
          >
            <Save className="size-3 text-[#38e1ff]" />
            <span>Save</span>
          </button>

          <div className="h-3.5 w-px bg-[#2d2830] mx-0.5" />

          {error && (
            <button
              type="button"
              onClick={clearError}
              className="text-[10px] font-mono text-rose-300 bg-rose-950/60 border border-rose-800/50 px-2 py-0.5 rounded flex items-center gap-1"
              title="Click to dismiss"
            >
              <span>{error}</span>
              <X className="size-2.5" />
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

        {/* First-Run Onboarding Checklist (Part G — Dismissible, remembers progress) */}
        {!checklist.dismissed && completedStepsCount < 5 && (
          <div className="absolute bottom-4 left-[252px] z-20 w-64 rounded-xl border border-[#2d2830] bg-[#1c191d]/95 backdrop-blur-md p-3 shadow-2xl text-[10.5px] font-mono">
            <div className="flex items-center justify-between mb-2">
              <div>
                <div className="font-bold text-[#f3eee9] uppercase text-[10px]">
                  First Quote Checklist
                </div>
                <div className="text-[9px] text-[#38e1ff]">
                  about 12 minutes · {completedStepsCount}/5 done
                </div>
              </div>
              <button
                type="button"
                onClick={() => updateChecklist({ dismissed: true })}
                className="text-[#8c8681] hover:text-white p-0.5"
                title="Dismiss checklist"
              >
                <X className="size-3.5" />
              </button>
            </div>
            <div className="space-y-1.5">
              {[
                { key: "placed", label: "Place an LED screen", done: checklist.placed },
                { key: "scaled", label: "Set the real size (mm)", done: checklist.scaled },
                { key: "product", label: "Choose a hardware product", done: checklist.product },
                { key: "grid", label: "Toggle the cabinet grid", done: checklist.grid },
                { key: "shared", label: "Copy, PDF, or share link", done: checklist.shared },
              ].map((item) => (
                <div
                  key={item.key}
                  className={`flex items-center gap-2 ${
                    item.done ? "text-emerald-400 line-through opacity-75" : "text-[#d4cfc9]"
                  }`}
                >
                  {item.done ? (
                    <CheckCircle2 className="size-3 text-emerald-400 shrink-0" />
                  ) : (
                    <Circle className="size-3 text-[#544e57] shrink-0" />
                  )}
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Keyboard Shortcuts (?) Modal */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1c191d] border border-[#2d2830] rounded-xl max-w-md w-full p-5 text-[#f3eee9] shadow-2xl space-y-3 font-mono text-xs">
            <div className="flex items-center justify-between border-b border-[#2d2830] pb-2">
              <h3 className="font-bold uppercase text-[#38e1ff]">Studio Shortcuts</h3>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="text-[#8c8681] hover:text-white"
              >
                Close
              </button>
            </div>
            <div className="space-y-1.5 text-[11px]">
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
                <div key={k} className="flex justify-between py-1 border-b border-[#2d2830]/60">
                  <span className="text-[#38e1ff] font-bold">{k}</span>
                  <span className="text-[#a59f99]">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 90-Second Demo Walkthrough Modal */}
      {showDemoModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1c191d] border border-[#2d2830] rounded-xl max-w-md w-full p-5 text-[#f3eee9] shadow-2xl space-y-3 font-sans text-xs">
            <div className="flex items-center justify-between border-b border-[#2d2830] pb-2">
              <h3 className="font-mono font-bold uppercase text-[#38e1ff]">
                90-Second Dealer Quickstart
              </h3>
              <button
                type="button"
                onClick={() => setShowDemoModal(false)}
                className="text-[#8c8681] hover:text-white font-mono"
              >
                Close
              </button>
            </div>
            <ol className="space-y-2 text-[#d4cfc9] list-decimal pl-4 leading-relaxed">
              <li>
                <strong>Upload or try a sample photo</strong> on the center canvas.
              </li>
              <li>
                <strong>Pick a topology</strong> (Flat, Curved, Column, L-Corner, or Custom Poly) and drag the corners onto the wall.
              </li>
              <li>
                <strong>Set real-world scale</strong> in the Build Sheet by typing Width (mm) or drawing a reference line over a door/person.
              </li>
              <li>
                <strong>Select a product &amp; lighting</strong> to inspect real cabinets, power, weight, data ports, and nits washout.
              </li>
              <li>
                <strong>Send to customer</strong> using Share Link (Day/Night + Before/After) or Export A4 PDF Proposal.
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
