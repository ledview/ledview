"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getShareById, type SharePayload } from "@/lib/share/shareStorage";
import { Sun, Moon, MoveHorizontal, ShieldAlert } from "lucide-react";

export default function ShareViewPage() {
  const [share, setShare] = useState<SharePayload | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState<"day" | "night">("day");
  const [sliderPct, setSliderPct] = useState<number>(65);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const id = new URLSearchParams(window.location.search).get("id");
    if (!id) {
      setNotFound(true);
      return;
    }
    const found = getShareById(id);
    if (!found) {
      setNotFound(true);
      return;
    }
    setShare(found);
  }, []);

  if (notFound) {
    return (
      <div className="min-h-screen bg-[#F4F3EF] text-[#111214] flex flex-col items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-white border border-stone-200 rounded-lg p-8 text-center shadow-sm">
          <ShieldAlert className="size-8 text-[#0B7285] mx-auto mb-3" />
          <h1 className="text-lg font-bold mb-1">Share link not found</h1>
          <p className="text-sm text-stone-600 mb-5">
            This LedView mockup link may have expired or been cleared from this browser.
          </p>
          <Link
            href="/"
            className="inline-block px-4 py-2 rounded bg-[#111214] text-white text-xs font-semibold"
          >
            Back to LedView
          </Link>
        </div>
      </div>
    );
  }

  if (!share) {
    return (
      <div className="min-h-screen bg-[#F4F3EF] text-[#111214] flex items-center justify-center font-mono text-xs">
        Loading proposal view...
      </div>
    );
  }

  if (share.revoked) {
    return (
      <div className="min-h-screen bg-[#F4F3EF] text-[#111214] flex flex-col items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-white border border-stone-200 rounded-lg p-8 text-center shadow-sm">
          <ShieldAlert className="size-8 text-rose-600 mx-auto mb-3" />
          <h1 className="text-lg font-bold mb-1">Link Revoked</h1>
          <p className="text-sm text-stone-600">
            This customer preview link has been revoked by the dealer.
          </p>
        </div>
      </div>
    );
  }

  const afterSrc = timeOfDay === "day" ? share.afterDayDataUrl : share.afterNightDataUrl;

  return (
    <div className="min-h-screen bg-[#F4F3EF] text-[#111214] font-sans">
      {/* Top Bar */}
      <header className="border-b border-stone-300 bg-white px-6 py-3 flex items-center justify-between">
        <div>
          <span className="text-xs font-mono uppercase tracking-widest text-[#0B7285] font-semibold block">
            LedView Client Preview · View Only
          </span>
          <h1 className="text-base font-bold text-[#111214]">{share.title}</h1>
        </div>

        <div className="flex items-center gap-2">
          {share.scaleBadge && (
            <span className="text-[11px] font-mono bg-[#F4F3EF] border border-stone-300 px-2.5 py-1 rounded text-stone-700">
              {share.scaleBadge}
            </span>
          )}

          <div className="inline-flex rounded border border-stone-300 bg-[#F4F3EF] p-0.5">
            <button
              type="button"
              onClick={() => setTimeOfDay("day")}
              className={`px-3 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors ${
                timeOfDay === "day"
                  ? "bg-[#111214] text-white"
                  : "text-stone-600 hover:text-[#111214]"
              }`}
            >
              <Sun className="size-3.5" />
              <span>Day</span>
            </button>
            <button
              type="button"
              onClick={() => setTimeOfDay("night")}
              className={`px-3 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors ${
                timeOfDay === "night"
                  ? "bg-[#0B7285] text-white"
                  : "text-stone-600 hover:text-[#111214]"
              }`}
            >
              <Moon className="size-3.5" />
              <span>Night</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6 space-y-6">
        {/* Before / After Interactive Comparison */}
        <section className="bg-white border border-stone-300 rounded-lg overflow-hidden shadow-sm">
          <div className="relative w-full aspect-video bg-stone-900 select-none overflow-hidden">
            {/* After image (full) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={afterSrc}
              alt="After LED installation"
              className="absolute inset-0 w-full h-full object-contain pointer-events-none"
            />
            {/* Before image (clipped by sliderPct) */}
            <div
              className="absolute inset-0 overflow-hidden pointer-events-none"
              style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={share.beforeDataUrl}
                alt="Site before LED installation"
                className="w-full h-full object-contain"
              />
            </div>

            {/* Divider line */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white shadow pointer-events-none"
              style={{ left: `${sliderPct}%` }}
            >
              <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 size-8 rounded-full bg-[#111214] text-white border-2 border-white flex items-center justify-center shadow-lg">
                <MoveHorizontal className="size-4" />
              </div>
            </div>

            {/* Labels */}
            <span className="absolute top-3 left-3 bg-[#111214]/80 text-white text-[10px] font-mono uppercase px-2 py-0.5 rounded">
              Before
            </span>
            <span className="absolute top-3 right-3 bg-[#0B7285]/90 text-white text-[10px] font-mono uppercase px-2 py-0.5 rounded">
              After ({timeOfDay})
            </span>

            {/* Invisible range input for smooth drag/keyboard */}
            <input
              type="range"
              min={0}
              max={100}
              value={sliderPct}
              onChange={(e) => setSliderPct(Number(e.target.value))}
              aria-label="Before and after comparison slider"
              className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
            />
          </div>
        </section>

        {/* Buildable Specification Table (No prices) */}
        <section className="bg-white border border-stone-300 rounded-lg p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#111214]">
              Buildable Hardware Specification
            </h2>
            {share.specs.isTypical && (
              <span className="text-[11px] font-mono text-stone-500">
                Typical spec — confirm with supplier datasheet
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {[
              ["Selected Product", share.specs.productName],
              ["Buildable Size", share.specs.buildableSize],
              ["Cabinet Matrix", share.specs.cabinets],
              ["Active Area", share.specs.areaM2],
              ["Native Resolution", share.specs.resolution],
              ["Electrical Power", share.specs.power],
              ["Total Weight", share.specs.weight],
              ["Data & Control", share.specs.dataPorts],
              ["Viewing Distance", share.specs.viewingDistance],
            ].map(([label, val]) => (
              <div
                key={label}
                className="flex items-center justify-between gap-4 border-b border-stone-200 py-2"
              >
                <span className="text-stone-600 font-medium">{label}</span>
                <span className="font-mono text-right text-[#111214] font-semibold">
                  {val}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
