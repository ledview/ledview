"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import type { BuildSheet, LightingEnvironment } from "@/lib/hardware/build";
import type { ScreenShapeType } from "@/types/editor";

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

const HERO_SCENE_ASSETS: Record<string, { src: string; alt: string; tileLabel: string }> = {
  facade: {
    src: "/illustrations/hero-facade.jpg",
    alt: "Architectural facade with 7,680 × 2,880 mm modular LED wall (LV-0101)",
    tileLabel: "01 Facade",
  },
  stage: {
    src: "/illustrations/hero-stage.jpg",
    alt: "Curved auditorium stage with 7,500 × 2,500 mm LED backdrop (LV-0204)",
    tileLabel: "02 Curved stage",
  },
  column: {
    src: "/illustrations/hero-column.jpg",
    alt: "Atrium cylindrical column wrap Ø 1,592 × 3,000 mm LED display (LV-0302)",
    tileLabel: "03 Column wrap",
  },
  corner: {
    src: "/illustrations/hero-corner.jpg",
    alt: "90-degree corner retail fascia 8,640 × 2,880 mm LED display (LV-0401)",
    tileLabel: "04 90° Corner",
  },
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
  const activeAsset = HERO_SCENE_ASSETS[preset.id] ?? HERO_SCENE_ASSETS.facade;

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

        {/* Hero Architectural Ink-and-Wash Illustration with Realistic Zero-Lag Art Pencil Reveal */}
        <div className="relative px-3 sm:px-8 pt-1 pb-4">
          <div
            key={preset.id}
            className="relative mx-auto max-w-[1060px] aspect-[16/8.6] w-full overflow-hidden"
          >
            {/* GPU-composited directional pencil sweep reveal */}
            <div className="lv-pencil-reveal w-full h-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeAsset.src}
                alt={activeAsset.alt}
                fetchPriority="high"
                decoding="async"
                data-testid="hero-wall-elevation"
                className="w-full h-full object-cover object-center mix-blend-multiply select-none pointer-events-none"
              />
            </div>

            {/* Subtle drafting horizon hairline that sketches & fades */}
            <div
              className="lv-pencil-guide pointer-events-none absolute left-[12%] right-[12%] top-[52%] h-[1px] bg-[#9A3D1A]/40"
              aria-hidden="true"
            />

            {/* Realistic GPU-composited architectural pencil nib gliding across the drawing */}
            <div
              className="lv-pencil-nib pointer-events-none absolute inset-0 flex items-center"
              aria-hidden="true"
            >
              <svg width="34" height="34" viewBox="0 0 36 36" fill="none" className="drop-shadow-sm">
                <path
                  d="M7 29L10.5 20.5L26.5 4.5C27.6 3.4 29.4 3.4 30.5 4.5L31.5 5.5C32.6 6.6 32.6 8.4 31.5 9.5L15.5 25.5L7 29Z"
                  fill="#F5F2EC"
                  stroke="#16171A"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <path d="M23.5 7.5L28.5 12.5" stroke="#9A3D1A" strokeWidth="1.5" />
                <path d="M7 29L10.2 27.6L8.4 25.8L7 29Z" fill="#16171A" />
              </svg>
            </div>
          </div>

          {/* Floating Bottom-Right Monospace Spec Pill + 4-Tile Scene Switcher */}
          <div className="mt-2 lg:-mt-14 relative z-10 flex flex-col items-start lg:items-end gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] border border-[#DEDAD0] bg-[#FFFFFF]/95 text-[12px] spec-num text-[#16171A] shadow-[0_2px_10px_rgba(22,23,26,0.04)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#9A3D1A] shrink-0" aria-hidden="true" />
              <span>{preset.summaryText}</span>
            </div>

            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full sm:w-auto"
              role="group"
              aria-label="Sample wall geometries"
            >
              {presets.map((item) => {
                const active = item.id === preset.id;
                const thumb = HERO_SCENE_ASSETS[item.id] ?? HERO_SCENE_ASSETS.facade;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`hero-preset-${item.id}`}
                    onClick={() => {
                      void ensureFullSheets();
                      setPresetId(item.id);
                    }}
                    className={`relative text-left rounded-[8px] p-1.5 transition-colors duration-150 cursor-pointer bg-[#FFFFFF] sm:w-[122px] shadow-[0_2px_10px_rgba(22,23,26,0.04)] ${
                      active
                        ? "border-[1.5px] border-[#9A3D1A]"
                        : "border border-[#DEDAD0] hover:border-[#4A4E55]"
                    }`}
                  >
                    <div className="relative rounded-[5px] bg-[#F5F2EC] overflow-hidden aspect-[16/9]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={thumb.src}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover object-center mix-blend-multiply"
                      />
                      {active && (
                        <span
                          className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#9A3D1A]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <span className="block mt-1 px-0.5 text-[11.5px] font-medium text-[#16171A] truncate">
                      {thumb.tileLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Clean Horizontal Hairline + Spread Editorial Row (exact match to concept) */}
        <div className="relative px-4 sm:px-8 py-6 sm:py-8 border-t border-[#DEDAD0] grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] gap-6 lg:gap-12 items-center">
          <h1 className="lv-reveal font-serif text-[clamp(2.35rem,3.8vw,3.45rem)] font-normal leading-[1.06] tracking-[-0.02em] text-[#16171A]">
            Show the wall they’ll approve.
            <br className="hidden sm:inline" />{" "}
            <span className="italic">Quote</span> the wall you can{" "}
            <span className="italic">build.</span>
          </h1>

          <div className="lv-reveal-delay-1 space-y-4">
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
      </div>
    </section>
  );
}
