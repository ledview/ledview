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
    <aside className="w-60 bg-[#1c191d] border-r border-[#2d2830] flex flex-col h-full shrink-0 select-none z-10 font-sans text-[#f3eee9]">
      {/* Top Header: Topology Shelf Title */}
      <div className="px-3.5 py-2.5 border-b border-[#2d2830] bg-[#161418]/80 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <div className="size-2 rounded-full bg-[#38e1ff] shadow-[0_0_8px_#38e1ff]" />
          <span className="text-[11px] font-extrabold uppercase tracking-wider font-mono text-[#f3eee9]">
            Topology Shelf
          </span>
        </div>
        <span className="text-[9px] font-mono text-[#8c8681] uppercase tracking-widest">
          5 Models
        </span>
      </div>

      {/* Lit Acrylic Shelf Model Grid (Compact & Professional) */}
      <div className="p-2 border-b border-[#2d2830] bg-[#1a171b]/40">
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
                className={`relative px-2 py-1.5 rounded-md border text-left transition-all flex items-center gap-2 group ${
                  isSelectedShape
                    ? "bg-[#252227] border-[#38e1ff]/70 text-[#f3eee9] shadow-[0_0_12px_rgba(56,225,255,0.18)]"
                    : "bg-[#181519] border-[#2d2830] text-[#a59f99] hover:bg-[#232025] hover:border-[#3d3742] hover:text-[#f3eee9]"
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
                  <div className="absolute -bottom-px left-1.5 right-1.5 h-[2px] bg-[#38e1ff] rounded-full shadow-[0_0_6px_#38e1ff]" />
                )}

                <div
                  className={`size-5 rounded flex items-center justify-center shrink-0 border ${
                    isSelectedShape
                      ? "border-[#38e1ff]/50 bg-[#38e1ff]/10 text-[#38e1ff]"
                      : "border-[#2d2830] bg-[#121013] text-[#8c8681] group-hover:text-[#f3eee9]"
                  }`}
                >
                  <Icon className="size-3" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10.5px] font-semibold leading-tight truncate">
                    {label}
                  </div>
                  <div className="text-[8.5px] font-mono text-[#8c8681] leading-none mt-0.5">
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
            className="px-2 py-1.5 rounded-md border border-dashed border-[#3d3742] hover:border-[#ff6a2b] bg-[#181519]/60 hover:bg-[#ff6a2b]/10 text-[#8c8681] hover:text-[#ff6a2b] transition-all flex items-center justify-center gap-1.5"
            title="Add another LED screen to canvas"
          >
            <Plus className="size-3 text-[#ff6a2b]" />
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider">
              + New Screen
            </span>
          </button>
        </div>
      </div>

      {/* Scene Layers Section */}
      <div className="flex-1 flex flex-col min-h-0 p-2.5">
        <div className="flex items-center justify-between mb-1.5 px-1">
          <span className="text-[10.5px] font-bold uppercase font-mono tracking-wider text-[#a59f99] flex items-center gap-1.5">
            <Layers className="size-3 text-[#38e1ff]" />
            <span>Displays ({screens.length})</span>
          </span>
          <button
            type="button"
            onClick={() => onAddScreen("flat")}
            className="text-[9.5px] font-mono uppercase text-[#38e1ff] hover:underline flex items-center gap-0.5"
            title="Add a new flat display layer"
          >
            <Plus className="size-2.5" />
            <span>Add</span>
          </button>
        </div>

        {/* Compact Layer List (28px strip height) */}
        <div className="flex-1 overflow-y-auto space-y-1 pr-0.5">
          {screens.length === 0 ? (
            <div className="text-center py-8 text-[#8c8681] text-[11px] font-mono">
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
                  className={`flex items-center justify-between px-2 py-1.5 rounded-md border transition-all cursor-pointer group ${
                    isSelected
                      ? "bg-[#252227] border-[#38e1ff]/70 text-[#f3eee9] shadow-[0_0_8px_rgba(56,225,255,0.12)]"
                      : "bg-[#181519]/70 border-[#2d2830] text-[#a59f99] hover:bg-[#201d22] hover:text-[#f3eee9]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <GripVertical className="size-2.5 text-[#544e57] shrink-0" />
                    <div className="size-4 rounded bg-[#121013] border border-[#2d2830] flex items-center justify-center shrink-0">
                      {shape === "cylindrical" ? (
                        <Columns className="size-2 text-[#38e1ff]" />
                      ) : shape === "curved" ? (
                        <Spline className="size-2 text-[#ffab3d]" />
                      ) : shape === "l-shape" ? (
                        <Box className="size-2 text-[#38e1ff]" />
                      ) : shape === "custom" ? (
                        <Sliders className="size-2 text-[#ffab3d]" />
                      ) : (
                        <Square className="size-2 text-[#38e1ff]" />
                      )}
                    </div>
                    <span className="text-[11px] font-medium truncate font-mono">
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
                      className="p-1 rounded text-[#8c8681] hover:text-[#f3eee9] hover:bg-[#2b2730]"
                      title={screen.visible ? "Hide display" : "Show display"}
                    >
                      {screen.visible ? (
                        <Eye className="size-3" />
                      ) : (
                        <EyeOff className="size-3 text-[#ff6a2b]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveScreen(screen.id);
                      }}
                      className="p-1 rounded text-[#8c8681] hover:text-rose-400 hover:bg-[#2b2730]"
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

      {/* Industrial Hardware BOM Quick Plaque */}
      <div className="p-2.5 border-t border-[#2d2830] bg-[#161418]/90">
        <div className="flex items-center justify-between text-[9px] font-mono uppercase tracking-wider text-[#8c8681] mb-1.5">
          <span className="flex items-center gap-1">
            <Cpu className="size-3 text-[#38e1ff]" />
            Hardware BOM
          </span>
          <span className="text-[#38e1ff] font-bold">LIVE MM</span>
        </div>
        <div className="grid grid-cols-3 gap-1 text-[10px] font-mono bg-[#110f13] p-1.5 rounded border border-[#2d2830]">
          <div>
            <div className="text-[8px] text-[#8c8681]">AREA</div>
            <div className="text-[#f3eee9] font-bold truncate">{totalAreaM2.toFixed(1)}m²</div>
          </div>
          <div>
            <div className="text-[8px] text-[#8c8681]">CABS</div>
            <div className="text-[#38e1ff] font-bold truncate">{totalCabinets}x</div>
          </div>
          <div>
            <div className="text-[8px] text-[#8c8681]">POWER</div>
            <div className="text-[#ffab3d] font-bold truncate">~{totalPowerKw}kW</div>
          </div>
        </div>
      </div>
    </aside>
  );
};
