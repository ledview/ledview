"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import type { BuildSheet, LightingEnvironment } from "@/lib/hardware/build";
import type { ScreenShapeType } from "@/types/editor";
import { ArchitecturalHeroSceneSvg } from "./ArchitecturalHeroSceneSvg";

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

function SceneThumbSvg({ shape, active }: { shape: ScreenShapeType; active: boolean }) {
  const accent = active ? "#9A3D1A" : "#8A857C";
  const stroke = "#16171A";
  if (shape === "curved") {
    return (
      <svg viewBox="0 0 96 50" className="w-full h-11" aria-hidden="true">
        <path d="M12 13 Q48 24 84 13 L84 36 Q48 45 12 36 Z" fill="#EFEAE1" stroke={stroke} strokeWidth="1.1" />
        <path d="M22 17 Q48 25 74 17 L74 32 Q48 39 22 32 Z" fill="#F2D7C6" stroke={accent} strokeWidth="1.1" />
        <path d="M35 20 V35 M48 21 V36 M61 20 V35" stroke={accent} strokeWidth="0.65" opacity="0.7" />
      </svg>
    );
  }
  if (shape === "cylindrical") {
    return (
      <svg viewBox="0 0 96 50" className="w-full h-11" aria-hidden="true">
        <line x1="12" y1="42" x2="84" y2="42" stroke="#CCC6BA" strokeWidth="0.9" />
        <ellipse cx="48" cy="11" rx="13" ry="4" fill="#EFEAE1" stroke={stroke} strokeWidth="1.1" />
        <path d="M35 11 V38 A13 4 0 0 0 61 38 V11" fill="#F2D7C6" stroke={accent} strokeWidth="1.1" />
        <path d="M35 20 A13 4 0 0 0 61 20 M35 29 A13 4 0 0 0 61 29" stroke={accent} strokeWidth="0.65" fill="none" />
      </svg>
    );
  }
  if (shape === "l-shape") {
    return (
      <svg viewBox="0 0 96 50" className="w-full h-11" aria-hidden="true">
        <polygon points="16,13 48,8 48,39 16,36" fill="#F2D7C6" stroke={accent} strokeWidth="1.1" />
        <polygon points="48,8 80,15 80,36 48,39" fill="#EFEAE1" stroke={stroke} strokeWidth="1.1" />
        <path d="M32 11 V38 M64 12 V38" stroke={accent} strokeWidth="0.65" opacity="0.7" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 96 50" className="w-full h-11" aria-hidden="true">
      <polygon points="14,15 30,9 30,38 14,35" fill="#EAE5DB" stroke={stroke} strokeWidth="1" />
      <polygon points="30,9 82,14 82,36 30,38" fill="#EFEAE1" stroke={stroke} strokeWidth="1.1" />
      <polygon points="35,14 70,17 70,30 35,29" fill="#F2D7C6" stroke={accent} strokeWidth="1.1" />
      <path d="M46 15 V29 M58 16 V30 M35 22 L70 23" stroke={accent} strokeWidth="0.6" opacity="0.7" />
    </svg>
  );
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

  return (
    <section
      className="relative border-b border-[#DEDAD0] bg-[#F5F2EC] overflow-hidden"
      onPointerEnter={() => {
        void ensureFullSheets();
      }}
    >
      {/* Vertical architectural margin hairlines framing the canvas */}
      <div className="relative max-w-[1260px] mx-auto border-x border-[#E2DDD3]/90">
        {/* Fine architectural square grid fading cleanly */}
        <svg
          className="pointer-events-none absolute inset-0 w-full h-[76%] opacity-55"
          aria-hidden="true"
        >
          <defs>
            <pattern id="lv-draft-grid" width="38" height="38" patternUnits="userSpaceOnUse">
              <path d="M 38 0 L 0 0 0 38" fill="none" stroke="#E5E0D6" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#lv-draft-grid)" />
        </svg>

        {/* 1. Spread Editorial Headline + Subcopy + CTAs FIRST so visitors read from the beginning */}
        <div className="relative px-4 sm:px-8 pt-6 pb-5 sm:pt-7 sm:pb-6 border-b border-[#DEDAD0] grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_512px] gap-5 lg:gap-10 items-end">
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
                className="min-h-[42px] px-5 py-2.5 rounded-[6px] bg-[#16171A] text-[#F5F2EC] text-[14px] font-medium inline-flex items-center hover:opacity-90 transition-opacity"
              >
                Open the editor →
              </Link>
              <a
                href="#how-it-works"
                className="text-[14px] font-medium text-[#4A4E55] underline underline-offset-4 hover:text-[#16171A]"
              >
                See how it calculates
              </a>
            </div>
          </div>
        </div>

        {/* 2. Razor-Sharp 4K/Retina Vector Architectural Stage + GPU Ruling-Pen Reveal */}
        <div className="relative pt-1 pb-4">
          <div
            key={preset.id}
            className="relative w-full aspect-[16/6.3] overflow-hidden"
          >
            <div className="lv-pencil-reveal w-full h-full px-2 sm:px-6">
              <ArchitecturalHeroSceneSvg
                shape={preset.shape}
                drawingCode={preset.drawingCode}
                label={preset.label}
                buildSheet={activeSheet}
              />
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
          <div className="px-4 sm:px-8 mt-1 lg:-mt-12 relative z-10 flex flex-col items-start lg:items-end gap-2">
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
                    <div className="relative rounded-[5px] bg-[#F5F2EC] overflow-hidden">
                      <SceneThumbSvg shape={item.shape} active={active} />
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
