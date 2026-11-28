"use client";

import React from "react";
import type { LedScreenConfig, ScreenShapeType } from "@/types/editor";
import { getGeometryShapeType } from "@/lib/perspective";
import { loadCatalog, getProductById } from "@/lib/hardware/catalog";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import {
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
  tooltip: string;
}

const CORE_MODELS: ShapeItem[] = [
  {
    type: "flat",
    label: "Flat wall",
    tooltip: "Standard rectangular LED screen on a flat facade or interior wall.",
  },
  {
    type: "curved",
    label: "Curved wall",
    tooltip: "Concatenated arc wall curving around a stage or concourse.",
  },
  {
    type: "cylindrical",
    label: "Round column",
    tooltip: "LED wrap going around a circular pillar or column.",
  },
  {
    type: "l-shape",
    label: "Corner (90°)",
    tooltip: "Two walls joined cleanly along an exterior or corridor corner.",
  },
  {
    type: "custom",
    label: "Custom shape",
    tooltip: "Multi-point polygon tailored around arches or cut-outs.",
  },
];

function ShapeThumbnail({ shape }: { shape: ScreenShapeType }) {
  if (shape === "curved") {
    return (
      <svg width="26" height="18" viewBox="0 0 26 18" fill="none" aria-hidden="true">
        <path
          d="M2 5C7 2 19 2 24 5V14C19 11 7 11 2 14V5Z"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <line x1="9" y1="3" x2="9" y2="12" stroke="currentColor" strokeWidth="1" />
        <line x1="17" y1="3" x2="17" y2="12" stroke="currentColor" strokeWidth="1" />
      </svg>
    );
  }
  if (shape === "cylindrical") {
    return (
      <svg width="26" height="18" viewBox="0 0 26 18" fill="none" aria-hidden="true">
        <ellipse cx="13" cy="4" rx="8" ry="2.2" stroke="currentColor" strokeWidth="1.5" />
        <path d="M5 4V14C5 15.2 8.6 16.2 13 16.2C17.4 16.2 21 15.2 21 14V4" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  }
  if (shape === "l-shape") {
    return (
      <svg width="26" height="18" viewBox="0 0 26 18" fill="none" aria-hidden="true">
        <path d="M2 4L13 2V16L2 14V4Z" stroke="currentColor" strokeWidth="1.5" />
        <path d="M13 2L24 5V15L13 16" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  }
  if (shape === "custom") {
    return (
      <svg width="26" height="18" viewBox="0 0 26 18" fill="none" aria-hidden="true">
        <polygon points="4,4 18,2 24,9 19,16 3,14" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg width="26" height="18" viewBox="0 0 26 18" fill="none" aria-hidden="true">
      <rect x="2" y="3" width="22" height="12" stroke="currentColor" strokeWidth="1.5" />
      <line x1="13" y1="3" x2="13" y2="15" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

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
    <aside
      aria-label="Screen shape and display layers"
      className="w-60 bg-[var(--panel)] border-r border-[var(--edge)] flex flex-col h-full shrink-0 select-none z-10 font-sans text-[13px] text-[var(--text)]"
    >
      {/* Top Header: Screen shape */}
      <div className="px-3.5 py-2.5 border-b border-[var(--edge)] bg-[var(--panel)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[13px] font-semibold text-[var(--text)]">
            Screen shape
          </span>
          <InfoTooltip
            label="Screen shape"
            text="Choose the wall or structure shape that matches the building photo."
          />
        </div>
        <span className="text-[13px] text-[var(--text-2)]">5 types</span>
      </div>

      {/* Shape Grid */}
      <div className="p-2.5 border-b border-[var(--edge)] space-y-1.5">
        {CORE_MODELS.map(({ type, label, tooltip }) => {
          const isSelectedShape = currentShape === type;
          return (
            <button
              key={type}
              type="button"
              data-testid={`shape-option-${type}`}
              onClick={() => {
                if (selectedScreen && onChangeShape) {
                  onChangeShape(selectedScreen.id, type);
                } else {
                  onAddScreen(type);
                }
              }}
              title={tooltip}
              className={`w-full min-h-[42px] px-2.5 py-2 rounded-[6px] border text-left transition-colors duration-150 flex items-center gap-2.5 cursor-pointer ${
                isSelectedShape
                  ? "bg-[var(--raised)] border-[var(--accent)] text-[var(--text)]"
                  : "bg-[var(--panel)] border-[var(--edge)] text-[var(--text-2)] hover:bg-[var(--raised)] hover:text-[var(--text)]"
              }`}
            >
              <span
                className={`shrink-0 flex items-center justify-center w-8 h-7 rounded-[6px] border ${
                  isSelectedShape
                    ? "border-[var(--accent)] text-[var(--accent)] bg-[var(--bg)]"
                    : "border-[var(--edge)] text-[var(--text-2)] bg-[var(--bg)]"
                }`}
              >
                <ShapeThumbnail shape={type} />
              </span>
              <span className="text-[13px] font-medium text-[var(--text)] truncate">
                {label}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => onAddScreen("flat")}
          data-testid="add-screen-btn"
          className="w-full min-h-[42px] px-3 rounded-[6px] bg-[var(--raised)] hover:opacity-90 border border-[var(--edge)] text-[13px] font-medium text-[var(--text)] flex items-center justify-center gap-1.5 transition-colors duration-150 cursor-pointer"
        >
          <Plus className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
          <span>Add another screen</span>
        </button>
      </div>

      {/* Screen Layers */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-[13px] font-semibold text-[var(--text)] flex items-center gap-1.5">
            <Layers className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
            <span>Screens ({screens.length})</span>
          </span>
        </div>

        {screens.length === 0 ? (
          <div className="p-3 rounded-[6px] border border-dashed border-[var(--edge)] bg-[var(--bg)] text-[13px] text-[var(--text-2)] leading-snug">
            No screen placed yet. Pick a screen shape above to place your first LED wall.
          </div>
        ) : (
          <div className="space-y-1.5">
            {screens.map((screen) => {
              const isSelected = screen.id === selectedId;
              const shape = getGeometryShapeType(screen.geometry);
              return (
                <div
                  key={screen.id}
                  onClick={() => onSelectId(screen.id)}
                  className={`flex items-center justify-between gap-1 px-2 py-1.5 min-h-[42px] rounded-[6px] border transition-colors duration-150 cursor-pointer ${
                    isSelected
                      ? "bg-[var(--raised)] border-[var(--accent)] text-[var(--text)]"
                      : "bg-[var(--panel)] border-[var(--edge)] text-[var(--text-2)] hover:bg-[var(--raised)] hover:text-[var(--text)]"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <GripVertical className="size-4 text-[var(--text-2)] shrink-0" strokeWidth={1.5} />
                    <span className="text-[var(--accent)] shrink-0">
                      <ShapeThumbnail shape={shape} />
                    </span>
                    <span className="text-[13px] font-medium truncate">
                      {screen.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleVisibility(screen.id, !screen.visible);
                      }}
                      title={screen.visible ? "Hide display" : "Show display"}
                      aria-label={screen.visible ? `Hide ${screen.name}` : `Show ${screen.name}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-[6px] hover:bg-[var(--bg)] text-[var(--text-2)] hover:text-[var(--text)]"
                    >
                      {screen.visible ? (
                        <Eye className="size-4" strokeWidth={1.5} />
                      ) : (
                        <EyeOff className="size-4" strokeWidth={1.5} />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveScreen(screen.id);
                      }}
                      title={`Remove ${screen.name}`}
                      aria-label={`Remove ${screen.name}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-[6px] hover:bg-[var(--bg)] text-[var(--text-2)] hover:text-[var(--bad)]"
                    >
                      <Trash2 className="size-4" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Totals */}
      <div className="p-3 border-t border-[var(--edge)] bg-[var(--panel)] space-y-2">
        <div className="flex items-center justify-between text-[13px] font-semibold text-[var(--text)]">
          <span className="flex items-center gap-1.5">
            <Cpu className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
            <span>Project totals</span>
          </span>
          <InfoTooltip
            label="Project totals"
            text="Combined cabinet count, area and typical power across all screens in this photo."
          />
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-[13px] bg-[var(--bg)] p-2 rounded-[6px] border border-[var(--edge)] spec-num">
          <div>
            <div className="text-[13px] text-[var(--text-2)]">Area</div>
            <div className="text-[var(--text)] font-semibold truncate">
              {totalAreaM2.toFixed(1)} m²
            </div>
          </div>
          <div>
            <div className="text-[13px] text-[var(--text-2)]">Cabs</div>
            <div className="text-[var(--accent)] font-semibold truncate">
              {totalCabinets}
            </div>
          </div>
          <div>
            <div className="text-[13px] text-[var(--text-2)]">Power</div>
            <div className="text-[var(--accent)] font-semibold truncate">
              {totalPowerKw} kW
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
