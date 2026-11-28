"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { BuildSheet } from "@/lib/hardware/build";
import type { ScreenShapeType } from "@/types/editor";
import { WallElevationSvg, type ElevationLayer } from "@/components/drawings/WallElevationSvg";

export interface HeroPresetData {
  id: string;
  label: string;
  shape: ScreenShapeType;
  drawingCode: string;
  modelQuery: string;
  buildSheet: BuildSheet;
}

export function HeroElevationShowcase({ presets }: { presets: HeroPresetData[] }) {
  const [presetId, setPresetId] = useState<string>(presets[0]?.id ?? "facade");
  const [layer, setLayer] = useState<ElevationLayer>("size");

  const preset = presets.find((p) => p.id === presetId) ?? presets[0];
  if (!preset) return null;
  const { buildSheet } = preset;

  return (
    <div className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] overflow-hidden min-w-0">
      {/* Top Toolbar: Presets & Layer Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[var(--line)] bg-[var(--paper)]">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sample wall geometries">
          {presets.map((item) => {
            const active = item.id === preset.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`hero-preset-${item.id}`}
                onClick={() => setPresetId(item.id)}
                className={`min-h-[36px] px-2.5 py-1 rounded-[5px] text-[13px] font-medium transition-colors duration-150 cursor-pointer ${
                  active
                    ? "bg-[var(--ink)] text-[var(--paper)]"
                    : "bg-[var(--surface)] border border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="inline-flex rounded-[5px] border border-[var(--line)] bg-[var(--surface)] p-0.5 gap-0.5" role="tablist" aria-label="Drawing layers">
          {(["size", "power", "data"] as const).map((l) => {
            const active = layer === l;
            return (
              <button
                key={l}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`hero-layer-${l}`}
                onClick={() => setLayer(l)}
                className={`min-h-[34px] px-2.5 py-1 rounded-[4px] text-[13px] font-medium capitalize transition-colors duration-150 cursor-pointer ${
                  active
                    ? "bg-[#9A3D1A] text-[#FFFFFF]"
                    : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                }`}
              >
                {l}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live True-to-Scale Vector Elevation */}
      <div className="p-2.5 bg-[var(--surface)]">
        <WallElevationSvg
          buildSheet={buildSheet}
          shape={preset.shape}
          layer={layer}
          drawingCode={preset.drawingCode}
          svgTestId="hero-wall-elevation"
        />
      </div>

      {/* Bottom Live Readout Bar */}
      <div className="px-4 py-3 border-t border-[var(--line)] bg-[var(--paper)] flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <span className="spec-num text-[var(--ink)] font-medium">
          {`${buildSheet.product.name} · ${buildSheet.size.cols}×${buildSheet.size.rows} cab (${buildSheet.size.cabinetCount}) · Max ${buildSheet.power.maxKw.toFixed(1)} kW`}
        </span>
        <Link
          href={`/editor?model=${preset.modelQuery}`}
          prefetch={false}
          className="text-[13px] font-medium text-[#9A3D1A] underline underline-offset-4 hover:opacity-80 shrink-0"
        >
          Open shape in editor →
        </Link>
      </div>
    </div>
  );
}
