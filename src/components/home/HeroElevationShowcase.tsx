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

function SceneThumbSvg({ shape, active }: { shape: ScreenShapeType; active: boolean }) {
  const accent = active ? "#9A3D1A" : "#8A857C";
  const stroke = "#16171A";
  if (shape === "curved") {
    return (
      <svg viewBox="0 0 80 44" className="w-full h-10" aria-hidden="true">
        <path d="M10 12 Q40 22 70 12 L70 32 Q40 40 10 32 Z" fill="#EFEAE1" stroke={stroke} strokeWidth="1.2" />
        <path d="M18 16 Q40 23 62 16 L62 29 Q40 35 18 29 Z" fill="#F9EDE7" stroke={accent} strokeWidth="1.2" />
        <path d="M30 19 V32 M40 20 V33 M50 19 V32" stroke={accent} strokeWidth="0.7" opacity="0.7" />
      </svg>
    );
  }
  if (shape === "cylindrical") {
    return (
      <svg viewBox="0 0 80 44" className="w-full h-10" aria-hidden="true">
        <ellipse cx="40" cy="10" rx="12" ry="4" fill="#EFEAE1" stroke={stroke} strokeWidth="1.2" />
        <path d="M28 10 V34 A12 4 0 0 0 52 34 V10" fill="#F9EDE7" stroke={accent} strokeWidth="1.2" />
        <path d="M28 18 A12 4 0 0 0 52 18 M28 26 A12 4 0 0 0 52 26" stroke={accent} strokeWidth="0.7" fill="none" />
      </svg>
    );
  }
  if (shape === "l-shape") {
    return (
      <svg viewBox="0 0 80 44" className="w-full h-10" aria-hidden="true">
        <polygon points="14,12 40,8 40,34 14,32" fill="#F9EDE7" stroke={accent} strokeWidth="1.2" />
        <polygon points="40,8 66,14 66,32 40,34" fill="#EFEAE1" stroke={stroke} strokeWidth="1.2" />
        <path d="M27 10 V33 M53 11 V33" stroke={accent} strokeWidth="0.7" opacity="0.7" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 80 44" className="w-full h-10" aria-hidden="true">
      <polygon points="12,11 64,8 64,34 12,32" fill="#EFEAE1" stroke={stroke} strokeWidth="1.2" />
      <polygon points="20,14 58,12 58,28 20,27" fill="#F9EDE7" stroke={accent} strokeWidth="1.2" />
      <path d="M32 13 V27 M45 13 V28 M20 20 L58 20" stroke={accent} strokeWidth="0.7" opacity="0.7" />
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
    <section
      className="relative border-b border-[#DEDAD0] bg-[#F5F2EC] overflow-hidden"
      onPointerEnter={() => {
        void ensureFullSheets();
      }}
    >
      {/* Subtle Architectural Drafting Grid */}
      <svg
        className="pointer-events-none absolute inset-0 w-full h-full opacity-55"
        aria-hidden="true"
      >
        <defs>
          <pattern id="lv-draft-grid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M 48 0 L 0 0 0 48" fill="none" stroke="#E4E0D6" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#lv-draft-grid)" />
      </svg>

      <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 pt-2 pb-5 sm:pb-7 space-y-4">
        {/* Full-bleed Architectural Canvas + Controls */}
        <div className="relative rounded-[10px] border border-[#DEDAD0] bg-[#FFFFFF]/80 p-3 sm:p-4">
          {/* Top Bar: Drawing Code + Layer Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-[#DEDAD0] bg-[#F5F2EC] text-[12px] spec-num text-[#16171A]">
              <span className="w-2 h-2 rounded-full bg-[#9A3D1A]" aria-hidden="true" />
              <span>{preset.drawingCode} · {preset.label.toUpperCase()}</span>
            </div>

            <div
              className="inline-flex rounded-[6px] border border-[#DEDAD0] bg-[#F5F2EC] p-0.5 gap-0.5"
              role="tablist"
              aria-label="Drawing layers"
            >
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
                    className={`min-h-[34px] px-3 py-1 rounded-[5px] text-[13px] font-medium capitalize transition-colors duration-150 cursor-pointer ${
                      active
                        ? "bg-[#9A3D1A] text-[#FFFFFF]"
                        : "text-[#4A4E55] hover:text-[#16171A]"
                    }`}
                  >
                    {l}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Vector Elevation */}
          <div className="mx-auto max-w-[650px]" style={{ contain: "layout style paint" }}>
            <div className="aspect-[880/500] w-full">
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

          {/* Bottom-right Spec Pill + 4-Tile Scene Switcher */}
          <div className="mt-4 pt-3 border-t border-[#DEDAD0] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] border border-[#DEDAD0] bg-[#F5F2EC] text-[13px] spec-num text-[#16171A] self-start">
              <span className="w-1.5 h-1.5 rounded-full bg-[#9A3D1A] shrink-0" aria-hidden="true" />
              <span>{preset.summaryText}</span>
            </div>

            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full lg:w-auto"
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
                      void ensureFullSheets().then(() => setPresetId(item.id));
                    }}
                    className={`text-left rounded-[6px] p-2 transition-colors duration-150 cursor-pointer bg-[#FFFFFF] ${
                      active
                        ? "border-2 border-[#9A3D1A]"
                        : "border border-[#DEDAD0] hover:border-[#4A4E55]"
                    }`}
                  >
                    <SceneThumbSvg shape={item.shape} active={active} />
                    <span className="block mt-1 text-[12px] font-medium text-[#16171A] truncate">
                      {SHORT_TILE_NAMES[item.id] ?? item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Spread Editorial Headline (Left) + Concise Pitch & CTAs (Right) — Zero Eyebrow */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] gap-6 lg:gap-12 items-end pt-2">
          <h1 className="lv-reveal font-serif text-[clamp(2.35rem,4.3vw,3.75rem)] font-normal leading-[1.06] tracking-[-0.02em] text-[#16171A]">
            Show the wall they’ll approve.{" "}
            <span className="italic">Quote</span> the wall you can{" "}
            <span className="italic">build.</span>
          </h1>

          <div className="lv-reveal-delay-1 space-y-4">
            <p className="text-[17px] text-[#4A4E55] leading-[1.5]">
              Drop your customer’s site photo or start an engineering elevation. Snap to exact cabinet counts and send a client approval link.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/editor"
                prefetch={false}
                data-testid="hero-open-editor"
                className="min-h-[44px] px-5 py-2.5 rounded-[6px] bg-[#16171A] text-[#F5F2EC] text-[15px] font-medium inline-flex items-center hover:opacity-90 transition-opacity"
              >
                Open the editor →
              </Link>
              <Link
                href="/editor?mode=plan"
                prefetch={false}
                data-testid="hero-start-plan"
                className="min-h-[44px] px-4 py-2.5 rounded-[6px] border border-[#16171A] bg-[#FFFFFF] text-[#16171A] text-[15px] font-medium inline-flex items-center hover:bg-[#ECE7DC] transition-colors"
              >
                Start without a photo
              </Link>
              <a
                href="#calculator"
                data-testid="hero-try-numbers"
                className="text-[14px] font-medium text-[#9A3D1A] underline underline-offset-4 hover:opacity-80"
              >
                Try the numbers
              </a>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#4A4E55]">
              <span>Free during beta · Works in the browser</span>
              <Link
                href={`/editor?model=${preset.modelQuery}`}
                prefetch={false}
                className="font-medium text-[#9A3D1A] underline underline-offset-4 hover:opacity-80"
              >
                Open {preset.label} in editor →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
