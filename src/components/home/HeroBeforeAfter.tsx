"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, GripVertical } from "lucide-react";
import type { ShowcaseSceneItem } from "@/config/showcaseManifest";

interface HeroBeforeAfterProps {
  scenes: ShowcaseSceneItem[];
}

export function HeroBeforeAfter({ scenes }: HeroBeforeAfterProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [sliderPct, setSliderPct] = useState(58);

  const active = scenes[activeIndex] ?? scenes[0];
  if (!active) return null;

  return (
    <div className="space-y-3">
      <div className="border border-[#DEDAD0] bg-[#FFFFFF] rounded-[6px] overflow-hidden">
        <div className="relative w-full aspect-[16/9] bg-[#EAE5DB] select-none overflow-hidden">
          <Image
            src={active.after.src}
            alt={`${active.title} with proposed LED screen mockup`}
            width={active.after.width}
            height={active.after.height}
            unoptimized
            priority
            className="block w-full h-full object-cover"
          />

          <div
            className="absolute inset-0 overflow-hidden"
            style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
          >
            <Image
              src={active.before.src}
              alt={`${active.title} original site photo before LED screen`}
              width={active.before.width}
              height={active.before.height}
              unoptimized
              priority
              className="block w-full h-full object-cover"
            />
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 w-px bg-[#FFFFFF]"
            style={{ left: `${sliderPct}%` }}
          >
            <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-[6px] bg-[#16171A] border border-[#FFFFFF] text-[#FFFFFF] flex items-center justify-center">
              <GripVertical className="w-4 h-4" strokeWidth={1.5} />
            </div>
          </div>

          <div className="pointer-events-none absolute top-3 left-3 px-2 py-1 rounded-[6px] bg-[#16171A] text-[#FFFFFF] text-[12px] font-medium">
            Site photo
          </div>
          <div className="pointer-events-none absolute top-3 right-3 px-2 py-1 rounded-[6px] bg-[#16171A] text-[#FFFFFF] text-[12px] font-medium">
            Screen mockup
          </div>

          <label htmlFor="hero-compare-slider" className="sr-only">
            Compare site photo and LED screen mockup
          </label>
          <input
            id="hero-compare-slider"
            type="range"
            min={5}
            max={95}
            value={sliderPct}
            onChange={(e) => setSliderPct(Number(e.target.value))}
            aria-label="Slide to compare original site photo and LED screen mockup"
            className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-10 min-h-[40px]"
          />
        </div>

        <div className="px-4 py-3 border-t border-[#DEDAD0] bg-[#FFFFFF] flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] text-[#4A4E55] font-mono spec-num">
            {active.specCaption}
          </p>
          <Link
            href={active.editorHref}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#9A3D1A] hover:text-[#7D3012] underline underline-offset-4 min-h-[40px] px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028]"
          >
            Open this site
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
          </Link>
        </div>
      </div>

      {/* Real fixture scenes selector (lazy-loaded thumbnails for remaining scenes) */}
      <div
        className="grid grid-cols-2 sm:grid-cols-5 gap-2"
        role="group"
        aria-label="Sample building photos"
      >
        {scenes.map((scene, idx) => {
          const selected = idx === activeIndex;
          return (
            <button
              key={scene.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-pressed={selected}
              className={`text-left border rounded-[6px] overflow-hidden bg-[#FFFFFF] transition-colors duration-150 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028] ${
                selected
                  ? "border-[#B85028] ring-1 ring-[#B85028]"
                  : "border-[#DEDAD0] hover:border-[#B85028]"
              }`}
            >
              <Image
                src={scene.after.src}
                alt={scene.title}
                width={scene.after.width}
                height={scene.after.height}
                unoptimized
                loading={idx === 0 ? "eager" : "lazy"}
                className="w-full h-14 object-cover block bg-[#EAE5DB]"
              />
              <div className="px-2 py-1.5">
                <div className="text-[12px] font-medium text-[#16171A] leading-tight truncate">
                  {scene.title}
                </div>
                <div className="text-[12px] text-[#52565E] leading-tight">
                  {scene.indicative ? "Indicative" : "High confidence"}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
