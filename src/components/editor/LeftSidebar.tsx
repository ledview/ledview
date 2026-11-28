"use client";

import React from "react";
import type { LedScreenConfig, ScreenShapeType } from "@/types/editor";
import { getGeometryShapeType } from "@/lib/perspective";
import { loadCatalog, getProductById } from "@/lib/hardware/catalog";
import {
  Square,
  Spline,
  Columns,
  Box,
  Sliders,
  Layers,
  Eye,
  EyeOff,
  Trash2,
  Plus,
  GripVertical,
  Cpu,
} from "lucide-react";

interface LeftSidebarProps {
  screens: LedScreenConfig[];
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  onAddScreen: (shapeType?: ScreenShapeType) => void;
  onRemoveScreen: (id: string) => void;
  onToggleVisibility: (id: string, visible: boolean) => void;
  onChangeShape?: (id: string, shapeType: ScreenShapeType) => void;
}

interface ShapeItem {
  type: ScreenShapeType;
  label: string;
  code: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CORE_MODELS: ShapeItem[] = [
  { type: "flat", label: "Flat 4P", code: "FLAT", icon: Square },
  { type: "curved", label: "Curved Arc", code: "CURV", icon: Spline },
  { type: "cylindrical", label: "360° Column", code: "CYL", icon: Columns },
  { type: "l-shape", label: "90° Corner", code: "L-90", icon: Box },
  { type: "custom", label: "Custom Poly", code: "POLY", icon: Sliders },
];

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  screens,
  selectedId,
  onSelectId,
  onAddScreen,
  onRemoveScreen,
  onToggleVisibility,
  onChangeShape,
}) => {
  const selectedScreen = screens.find((s) => s.id === selectedId) || null;
  const currentShape = selectedScreen ? getGeometryShapeType(selectedScreen.geometry) : null;

  // Calculate live cumulative BOM quick stats from each screen's selected Product
  const catalog = React.useMemo(() => loadCatalog(), []);

  const { totalAreaM2, totalCabinets, totalPowerKw } = React.useMemo(() => {
    let area = 0;
    let cabs = 0;
    let typWatts = 0;

    for (const s of screens) {
      const prod = getProductById(catalog, s.productId);
      const w = s.physicalSpec?.widthMm ?? 4000;
      const h = s.physicalSpec?.heightMm ?? 2250;
      const cols = Math.max(1, Math.round(w / prod.cabinetMm.w));
      const rows = Math.max(1, Math.round(h / prod.cabinetMm.h));
      const screenCabs = cols * rows;
      cabs += screenCabs;
      area += (screenCabs * prod.cabinetMm.w * prod.cabinetMm.h) / 1_000_000;
      typWatts += screenCabs * prod.maxWattsPerCabinet * prod.avgPowerFactor;
    }

    return {
      totalAreaM2: area,
      totalCabinets: cabs,
      totalPowerKw: (typWatts / 1000).toFixed(1),
    };
  }, [screens, catalog]);

  return (
    <aside className="w-60 bg-[var(--panel)] border-r border-[var(--edge)] flex flex-col h-full shrink-0 select-none z-10 font-sans text-[var(--text)]">
      {/* Top Header: Topology Shelf Title */}
      <div className="px-3.5 py-2.5 border-b border-[var(--edge)] bg-[var(--panel)]/80 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <div className="size-2 rounded-[6px] bg-[var(--accent)]" />
          <span className="text-[12px] font-extrabold uppercase tracking-wider font-sans text-[var(--text)]">
            Topology Shelf
          </span>
        </div>
        <span className="text-[12px] font-sans text-[var(--text-2)] uppercase tracking-widest">
          5 Models
        </span>
      </div>

      {/* Lit Acrylic Shelf Model Grid (Compact & Professional) */}
      <div className="p-2 border-b border-[var(--edge)] bg-[var(--panel)]/40">
        <div className="grid grid-cols-2 gap-1.5">
          {CORE_MODELS.map(({ type, label, code, icon: Icon }) => {
            const isSelectedShape = currentShape === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => {
                  if (selectedScreen && onChangeShape) {
                    onChangeShape(selectedScreen.id, type);
                  } else {
                    onAddScreen(type);
                  }
                }}
                className={`relative px-2 py-1.5 rounded-[6px] border text-left transition-colors duration-150 flex items-center gap-2 group ${
                  isSelectedShape
                    ? "bg-[var(--raised)] border-[var(--accent)]/70 text-[var(--text)]"
                    : "bg-[var(--panel)] border-[var(--edge)] text-[var(--text-2)] hover:bg-[var(--raised)] hover:border-[var(--edge)] hover:text-[var(--text)]"
                }`}
                title={
                  selectedScreen
                    ? isSelectedShape
                      ? `Active topology is ${label}`
                      : `Morph selected screen into ${label}`
                    : `Add new ${label} to scene`
                }
              >
                {/* Lit bottom neon acrylic edge */}
                {isSelectedShape && (
                  <div className="absolute -bottom-px left-1.5 right-1.5 h-[2px] bg-[var(--accent)] rounded-[6px]" />
                )}

                <div
                  className={`size-5 rounded flex items-center justify-center shrink-0 border ${
                    isSelectedShape
                      ? "border-[var(--accent)]/50 bg-[var(--accent)]/10 text-[var(--accent)]"
                      : "border-[var(--edge)] bg-[var(--bg)] text-[var(--text-2)] group-hover:text-[var(--text)]"
                  }`}
                >
                  <Icon className="size-3" />
                </div>
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold leading-tight truncate">
                    {label}
                  </div>
                  <div className="text-[12px] font-sans text-[var(--text-2)] leading-none mt-0.5">
                    {code}
                  </div>
                </div>
              </button>
            );
          })}

          {/* Quick Add Custom Screen Button */}
          <button
            type="button"
            onClick={() => onAddScreen("flat")}
            className="px-2 py-1.5 rounded-[6px] border border-dashed border-[var(--edge)] hover:border-[var(--accent)] bg-[var(--panel)]/60 hover:bg-[var(--accent)]/10 text-[var(--text-2)] hover:text-[var(--accent)] transition-colors duration-150 flex items-center justify-center gap-1.5"
            title="Add another LED screen to canvas"
          >
            <Plus className="size-3 text-[var(--accent)]" />
            <span className="text-[12px] font-sans font-bold uppercase tracking-wider">
              + New Screen
            </span>
          </button>
        </div>
      </div>

      {/* Scene Layers Section */}
      <div className="flex-1 flex flex-col min-h-0 p-2.5">
        <div className="flex items-center justify-between mb-1.5 px-1">
          <span className="text-[12px] font-bold uppercase font-sans tracking-wider text-[var(--text-2)] flex items-center gap-1.5">
            <Layers className="size-3 text-[var(--accent)]" />
            <span>Displays ({screens.length})</span>
          </span>
          <button
            type="button"
            onClick={() => onAddScreen("flat")}
            className="text-[12px] font-sans uppercase text-[var(--accent)] hover:underline flex items-center gap-0.5"
            title="Add a new flat display layer"
          >
            <Plus className="size-2.5" />
            <span>Add</span>
          </button>
        </div>

        {/* Compact Layer List (28px strip height) */}
        <div className="flex-1 overflow-y-auto space-y-1 pr-0.5">
          {screens.length === 0 ? (
            <div className="text-center py-8 text-[var(--text-2)] text-[12px] font-sans">
              [No displays in scene]
            </div>
          ) : (
            screens.map((screen) => {
              const isSelected = screen.id === selectedId;
              const shape = getGeometryShapeType(screen.geometry);

              return (
                <div
                  key={screen.id}
                  onClick={() => onSelectId(screen.id)}
                  className={`flex items-center justify-between px-2 py-1.5 rounded-[6px] border transition-colors duration-150 cursor-pointer group ${
                    isSelected
                      ? "bg-[var(--raised)] border-[var(--accent)]/70 text-[var(--text)]"
                      : "bg-[var(--panel)]/70 border-[var(--edge)] text-[var(--text-2)] hover:bg-[var(--raised)] hover:text-[var(--text)]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <GripVertical className="size-2.5 text-[var(--text-2)] shrink-0" />
                    <div className="size-4 rounded bg-[var(--bg)] border border-[var(--edge)] flex items-center justify-center shrink-0">
                      {shape === "cylindrical" ? (
                        <Columns className="size-2 text-[var(--accent)]" />
                      ) : shape === "curved" ? (
                        <Spline className="size-2 text-[var(--accent)]" />
                      ) : shape === "l-shape" ? (
                        <Box className="size-2 text-[var(--accent)]" />
                      ) : shape === "custom" ? (
                        <Sliders className="size-2 text-[var(--accent)]" />
                      ) : (
                        <Square className="size-2 text-[var(--accent)]" />
                      )}
                    </div>
                    <span className="text-[12px] font-medium truncate font-sans">
                      {screen.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0 ml-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleVisibility(screen.id, !screen.visible);
                      }}
                      className="p-1 rounded text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--raised)]"
                      title={screen.visible ? "Hide display" : "Show display"}
                    >
                      {screen.visible ? (
                        <Eye className="size-3" />
                      ) : (
                        <EyeOff className="size-3 text-[var(--accent)]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveScreen(screen.id);
                      }}
                      className="p-1 rounded text-[var(--text-2)] hover:text-[var(--bad)] hover:bg-[var(--raised)]"
                      title="Delete display"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Summary Totals */}
      <div className="p-2.5 border-t border-[var(--edge)] bg-[var(--panel)]/90">
        <div className="flex items-center justify-between text-[12px] font-sans uppercase tracking-wider text-[var(--text-2)] mb-1.5">
          <span className="flex items-center gap-1">
            <Cpu className="size-3 text-[var(--accent)]" />
            Project Totals
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1 text-[12px] font-sans bg-[var(--bg)] p-1.5 rounded border border-[var(--edge)]">
          <div>
            <div className="text-[12px] text-[var(--text-2)]">AREA</div>
            <div className="text-[var(--text)] font-bold truncate">{totalAreaM2.toFixed(1)}m²</div>
          </div>
          <div>
            <div className="text-[12px] text-[var(--text-2)]">CABS</div>
            <div className="text-[var(--accent)] font-bold truncate">{totalCabinets}x</div>
          </div>
          <div>
            <div className="text-[12px] text-[var(--text-2)]">POWER</div>
            <div className="text-[var(--accent)] font-bold truncate">~{totalPowerKw}kW</div>
          </div>
        </div>
      </div>
    </aside>
  );
};
