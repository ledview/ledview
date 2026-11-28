"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import type { BuildSheet, LightingEnvironment } from "@/lib/hardware/build";
import type { ScreenShapeType } from "@/types/editor";
import type { ElevationLayer } from "@/components/drawings/WallElevationSvg";

const HeroInteractiveElevation = dynamic(
  () => import("./HeroInteractiveElevation").then((m) => m.HeroInteractiveElevation),
  { ssr: false }
);

export interface HeroPresetData {
  id: string;
  label: string;
  shape: ScreenShapeType;
  productId: string;
  widthMm: number;
  heightMm: number;
  lightingEnv: LightingEnvironment;
  drawingCode: string;
  modelQuery: string;
  summaryText: string;
}

export function HeroElevationShowcase({
  presets,
  initialElevation,
}: {
  presets: HeroPresetData[];
  initialElevation: React.ReactNode;
}) {
  const [presetId, setPresetId] = useState<string>(presets[0]?.id ?? "facade");
  const [layer, setLayer] = useState<ElevationLayer>("size");
  const [fullSheets, setFullSheets] = useState<Record<string, BuildSheet>>({});
  const loadingPromiseRef = useRef<Promise<Record<string, BuildSheet>> | null>(null);

  const ensureFullSheets = async (): Promise<Record<string, BuildSheet>> => {
    if (Object.keys(fullSheets).length === presets.length) return fullSheets;
    if (!loadingPromiseRef.current) {
      loadingPromiseRef.current = (async () => {
        const [{ computeBuild }, { DEFAULT_CATALOG }] = await Promise.all([
          import("@/lib/hardware/build"),
          import("@/lib/hardware/catalog"),
        ]);
        const built: Record<string, BuildSheet> = {};
        for (const c of presets) {
          built[c.id] = computeBuild({
            product: DEFAULT_CATALOG.find((p) => p.id === c.productId) ?? DEFAULT_CATALOG[0],
            targetWidthMm: c.widthMm,
            targetHeightMm: c.heightMm,
            lightingEnv: c.lightingEnv,
            shape: c.shape,
          });
        }
        setFullSheets(built);
        return built;
      })();
    }
    return loadingPromiseRef.current;
  };

  const preset = presets.find((p) => p.id === presetId) ?? presets[0];
  if (!preset) return null;
  const activeSheet = fullSheets[preset.id];
  const useInitialSsr = preset.id === presets[0]?.id && layer === "size" && !activeSheet;

  return (
    <div
      className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] overflow-hidden min-w-0"
      onPointerEnter={() => {
        void ensureFullSheets();
      }}
    >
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
                onClick={() => {
                  void ensureFullSheets().then(() => setPresetId(item.id));
                }}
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
                onClick={() => {
                  if (l === "size") {
                    setLayer(l);
                  } else {
                    void ensureFullSheets().then(() => setLayer(l));
                  }
                }}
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
      <div className="p-2.5 bg-[var(--surface)]" style={{ contain: "layout style paint" }}>
        <div className="aspect-[880/540] w-full">
          {useInitialSsr || !activeSheet ? (
            initialElevation
          ) : (
            <HeroInteractiveElevation
              buildSheet={activeSheet}
              shape={preset.shape}
              layer={layer}
              drawingCode={preset.drawingCode}
            />
          )}
        </div>
      </div>

      {/* Bottom Live Readout Bar */}
      <div className="px-4 py-3 border-t border-[var(--line)] bg-[var(--paper)] flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <span className="spec-num text-[var(--ink)] font-medium">
          {preset.summaryText}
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
