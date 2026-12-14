"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { BuildSheet, LightingEnvironment } from "@/lib/hardware/build";
import type { ScreenShapeType } from "@/types/editor";
import {
  FacadeLV0101,
  CurvedStageLV0204,
  ColumnWrapLV0302,
  CornerFasciaLV0401,
} from "./LedSketchIllustrations";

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

function renderSketchScene(id: string, className?: string, testId?: string) {
  switch (id) {
    case "stage":
      return <CurvedStageLV0204 className={className} testId={testId} />;
    case "column":
      return <ColumnWrapLV0302 className={className} testId={testId} />;
    case "corner":
      return <CornerFasciaLV0401 className={className} testId={testId} />;
    case "facade":
    default:
      return <FacadeLV0101 className={className} testId={testId} />;
  }
}

const SHORT_TILE_NAMES: Record<string, string> = {
  facade: "01 Facade",
  stage: "02 Curved stage",
  column: "03 Column wrap",
  corner: "04 90° Corner",
};

export function HeroElevationShowcase({
  presets,
}: {
  presets: HeroPresetData[];
  initialElevation?: React.ReactNode;
}) {
  const [presetId, setPresetId] = useState<string>(presets[0]?.id ?? "facade");
  const [fullSheets, setFullSheets] = useState<Record<string, BuildSheet>>({});
  const loadingPromiseRef = useRef<Promise<Record<string, BuildSheet>> | null>(null);

  useEffect(() => {
    const onSelectDrawing = (event: Event) => {
      const code = (event as CustomEvent<string>).detail;
      const match = presets.find((p) => p.drawingCode === code);
      if (match) setPresetId(match.id);
    };
    window.addEventListener("ledview:select-drawing", onSelectDrawing);
    return () => window.removeEventListener("ledview:select-drawing", onSelectDrawing);
  }, [presets]);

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

  return (
    <section
      className="relative border-b border-[#DEDAD0] bg-[#F5F2EC] overflow-hidden"
      onPointerEnter={() => {
        void ensureFullSheets();
      }}
    >
      {/* Vertical architectural margin hairlines framing the canvas */}
      <div className="relative max-w-[1260px] mx-auto border-x border-[#E2DDD3]/90">
        {/* 1. Spread Editorial Headline + Subcopy + CTAs FIRST so visitors read from the beginning */}
        <div className="relative px-4 sm:px-8 pt-8 pb-6 sm:pt-9 sm:pb-6 border-b border-[#DEDAD0] grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_512px] gap-5 lg:gap-10 items-end">
          <h1 className="lv-reveal font-serif text-[clamp(2.25rem,3.6vw,3.35rem)] font-normal leading-[1.06] tracking-[-0.02em] text-[#16171A]">
            Show the wall they’ll approve.
            <br className="hidden sm:inline" />{" "}
            <span className="italic">Quote</span> the wall you can{" "}
            <span className="italic">build.</span>
          </h1>

          <div className="lv-reveal-delay-1 space-y-3.5">
            <p className="text-[16px] text-[#4A4E55] leading-[1.5]">
              Drop your customer’s site photo or start an engineering elevation. Snap to exact cabinet counts and send a client approval link.
            </p>
            <div className="flex flex-wrap items-center gap-5">
              <Link
                href="/editor"
                prefetch={false}
                data-testid="hero-open-editor"
                className="lv-btn min-h-[42px] px-5 py-2.5 rounded-[6px] bg-[#16171A] text-[#F5F2EC] text-[14px] font-medium inline-flex items-center gap-1.5 hover:opacity-90"
              >
                <span>Start with a site photo</span>
                <span className="lv-arrow" aria-hidden="true">→</span>
              </Link>
              <a
                href="#how-it-works"
                className="lv-link-u text-[14px] font-medium text-[#4A4E55] hover:text-[#16171A]"
              >
                See how it calculates
              </a>
            </div>
          </div>
        </div>

        {/* 2. Perspective Architectural Sketch Stage (1344x756 -> 16:9 native vector) + GPU Ruling-Pen Reveal */}
        <div className="relative pt-1 pb-4">
          <div
            key={preset.id}
            className="relative w-full aspect-[16/8.6] lg:aspect-auto lg:h-[470px] overflow-hidden"
          >
            <div className="lv-pencil-reveal w-full h-full">
              {renderSketchScene(preset.id, "w-full h-full", "hero-wall-elevation")}
            </div>

            <div
              className="lv-pencil-guide pointer-events-none absolute left-[8%] right-[8%] top-[54%] h-[1px] bg-[#9A3D1A]/35"
              aria-hidden="true"
            />

            <div
              className="lv-ruling-hairline pointer-events-none absolute inset-0"
              aria-hidden="true"
            >
              <div className="w-[1.5px] h-full bg-[#9A3D1A]/45" />
            </div>
          </div>

          {/* Floating Bottom-Right Monospace Spec Pill + 4-Tile Vector Scene Switcher (exact 512px width) */}
          <div className="px-4 sm:px-8 mt-1 lg:-mt-16 relative z-10 flex flex-col items-start lg:items-end gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[6px] border border-[#DEDAD0] bg-[#FFFFFF]/95 text-[12px] spec-num text-[#16171A] shadow-[0_2px_10px_rgba(22,23,26,0.04)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#9A3D1A] shrink-0" aria-hidden="true" />
              <span>{preset.summaryText}</span>
            </div>

            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full sm:w-[512px]"
              role="group"
              aria-label="Sample wall geometries"
            >
              {presets.map((item) => {
                const active = item.id === preset.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`hero-preset-${item.id}`}
                    onClick={() => {
                      void ensureFullSheets();
                      setPresetId(item.id);
                    }}
                    className={`relative text-left rounded-[8px] p-1.5 transition-colors duration-150 cursor-pointer bg-[#FFFFFF] shadow-[0_2px_10px_rgba(22,23,26,0.04)] ${
                      active
                        ? "border-[1.5px] border-[#9A3D1A]"
                        : "border border-[#DEDAD0] hover:border-[#4A4E55]"
                    }`}
                  >
                    <div className="relative rounded-[5px] bg-[#F5F2EC] overflow-hidden aspect-[16/9]">
                      {renderSketchScene(item.id, "w-full h-full pointer-events-none")}
                      {active && (
                        <span
                          className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#9A3D1A]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <span className="block mt-1 px-0.5 text-[11.5px] font-medium text-[#16171A] truncate">
                      {SHORT_TILE_NAMES[item.id] ?? item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
