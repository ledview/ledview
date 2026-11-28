"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { computeBuild } from "@/lib/hardware/build";
import { DEFAULT_CATALOG } from "@/lib/hardware/catalog";
import { WallElevationSvg } from "@/components/drawings/WallElevationSvg";

type PreviewTab = "desktop" | "phone" | "pdf";

const DOC_SAMPLE_PRODUCT =
  DEFAULT_CATALOG.find((p) => p.id === "typical-outdoor-p4") ?? DEFAULT_CATALOG[0];

const DOC_SAMPLE_BUILD = computeBuild({
  product: DOC_SAMPLE_PRODUCT,
  targetWidthMm: 7680,
  targetHeightMm: 2880,
  lightingEnv: "outdoor_shade",
});

export function DocumentPreviewTabs() {
  const [activeTab, setActiveTab] = useState<PreviewTab>("desktop");
  const [showBefore, setShowBefore] = useState(false);
  const [svgVisible, setSvgVisible] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setSvgVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSvgVisible(true);
          obs.disconnect();
        }
      },
      { rootMargin: "350px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const sampleBuild = DOC_SAMPLE_BUILD;

  return (
    <div ref={cardRef} className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] overflow-hidden">
      {/* Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--line)] bg-[var(--paper)]">
        <div className="inline-flex flex-wrap gap-1.5" role="tablist" aria-label="Deliverable previews">
          {(
            [
              { id: "desktop", label: "Share page · Desktop" },
              { id: "phone", label: "Share page · Phone" },
              { id: "pdf", label: "Proposal PDF · Page 1" },
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`doc-preview-tab-${t.id}`}
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[40px] px-3.5 py-2 rounded-[6px] text-[14px] font-medium transition-colors duration-150 cursor-pointer ${
                  active
                    ? "bg-[var(--ink)] text-[var(--paper)]"
                    : "bg-[var(--surface)] border border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <Link
          href="/share/demo"
          prefetch={false}
          className="text-[14px] font-medium text-[#9A3D1A] underline underline-offset-4 hover:opacity-80"
        >
          Open interactive demo share link
        </Link>
      </div>

      {/* Preview Body */}
      <div className="p-5 sm:p-8 bg-[#EDE9DF]">
        {activeTab === "desktop" && (
          <div className="max-w-4xl mx-auto bg-[var(--paper)] border border-[var(--line)] rounded-[6px] overflow-hidden">
            {/* Portal Header */}
            <div className="bg-[var(--surface)] border-b border-[var(--line)] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[12px] font-semibold uppercase tracking-wider text-[#9A3D1A] block">
                  Your Company · Client Preview
                </span>
                <p className="text-[17px] font-semibold text-[var(--ink)]">
                  Commercial Exterior Facade — Proposed LED Wall
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBefore(false)}
                  className={`min-h-[36px] px-3 rounded-[6px] text-[13px] font-medium cursor-pointer ${
                    !showBefore
                      ? "bg-[var(--ink)] text-[var(--paper)]"
                      : "bg-[var(--paper)] border border-[var(--line)] text-[var(--ink-2)]"
                  }`}
                >
                  Proposed LED wall
                </button>
                <button
                  type="button"
                  onClick={() => setShowBefore(true)}
                  className={`min-h-[36px] px-3 rounded-[6px] text-[13px] font-medium cursor-pointer ${
                    showBefore
                      ? "bg-[var(--ink)] text-[var(--paper)]"
                      : "bg-[var(--paper)] border border-[var(--line)] text-[var(--ink-2)]"
                  }`}
                >
                  Existing wall
                </button>
              </div>
            </div>

            {/* Hatched "Customer site photo" schematic bay */}
            <div className="p-5 space-y-4">
              {showBefore ? (
                <SitePhotoPlaceholderSvg label="Customer site photo" subtitle="Before LED screen installation · Scale 1:50" />
              ) : (
                <div className="border border-[var(--line)] rounded-[6px] overflow-hidden bg-[var(--surface)] aspect-[880/540]">
                  {svgVisible ? (
                    <WallElevationSvg
                      buildSheet={sampleBuild}
                      shape="flat"
                      layer="size"
                      drawingCode="LV-DEMO-01"
                      svgTestId="preview-desktop-elevation"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[var(--paper)] text-[14px] text-[var(--ink-2)]">
                      Proposed LED elevation · 7,680 × 2,880 mm
                    </div>
                  )}
                </div>
              )}

              {/* Customer-safe spec strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-4 text-[13px]">
                <div>
                  <span className="text-[var(--ink-2)] block">Buildable size</span>
                  <span className="spec-num font-semibold text-[var(--ink)]">7,680 × 2,880 mm</span>
                </div>
                <div>
                  <span className="text-[var(--ink-2)] block">Cabinets</span>
                  <span className="spec-num font-semibold text-[var(--ink)]">8 × 3 (24)</span>
                </div>
                <div>
                  <span className="text-[var(--ink-2)] block">Resolution</span>
                  <span className="spec-num font-semibold text-[var(--ink)]">1,920 × 720 px</span>
                </div>
                <div>
                  <span className="text-[var(--ink-2)] block">Sign-off status</span>
                  <span className="font-semibold text-[#166534]">Ready for approval</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "phone" && (
          <div className="max-w-[340px] mx-auto bg-[var(--ink)] p-3 rounded-[16px] border-2 border-[var(--ink)]">
            <div className="bg-[var(--paper)] rounded-[10px] overflow-hidden border border-[var(--line)]">
              <div className="bg-[var(--surface)] px-4 py-3 border-b border-[var(--line)]">
                <span className="text-[12px] font-semibold uppercase tracking-wider text-[#9A3D1A] block">
                  Client Preview
                </span>
                <p className="text-[15px] font-semibold text-[var(--ink)] leading-snug">
                  Commercial Facade LED
                </p>
              </div>
              <div className="p-3.5 space-y-3">
                <SitePhotoPlaceholderSvg
                  label="Customer site photo"
                  subtitle="With proposed 7.68 × 2.88 m P4 screen"
                  withOverlayBox
                />
                <div className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-3 space-y-1.5 text-[13px]">
                  <div className="flex justify-between">
                    <span className="text-[var(--ink-2)]">Size</span>
                    <span className="spec-num font-semibold">7,680 × 2,880 mm</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--ink-2)]">Power</span>
                    <span className="spec-num font-semibold">15.36 kW max</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--ink-2)]">Weight</span>
                    <span className="spec-num font-semibold">672 kg total</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="min-h-[38px] rounded-[6px] bg-[#166534] text-[#FFFFFF] text-[13px] font-medium flex items-center justify-center">
                    Approve design
                  </div>
                  <div className="min-h-[38px] rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] text-[13px] font-medium flex items-center justify-center">
                    Request changes
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "pdf" && (
          <div className="max-w-3xl mx-auto bg-[#FFFFFF] border border-[var(--line)] rounded-[4px] overflow-hidden">
            {/* Dark Charcoal Proposal Banner */}
            <div className="bg-[#16171A] text-[#F5F2EC] px-6 py-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[16px] font-semibold tracking-tight">LEDVIEW DEALER PROPOSAL</p>
                <p className="text-[13px] text-[#DEDAD0]">Commercial Exterior Facade · Quote LV-2026-041</p>
              </div>
              <span className="text-[13px] font-mono text-[#F0A03C]">PAGE 1 / 2 · SCALE 1:50</span>
            </div>

            <div className="p-6 space-y-5">
              {/* Photo slot replaced cleanly by architectural hatched frame */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <SitePhotoPlaceholderSvg
                  label="Customer site photo"
                  subtitle="Inserted automatically when exported from a site photo"
                  withOverlayBox
                />
                <div className="border border-[var(--line)] rounded-[4px] p-4 bg-[#F9F7F3] space-y-2 text-[13px]">
                  <p className="font-semibold text-[var(--ink)]">Engineering Summary</p>
                  <div className="flex justify-between border-b border-[var(--line)] py-1">
                    <span className="text-[var(--ink-2)]">Product</span>
                    <span className="font-medium text-[var(--ink)]">Outdoor P4 (Typical)</span>
                  </div>
                  <div className="flex justify-between border-b border-[var(--line)] py-1">
                    <span className="text-[var(--ink-2)]">Cabinet matrix</span>
                    <span className="spec-num font-medium">8 × 3 (24 cabinets)</span>
                  </div>
                  <div className="flex justify-between border-b border-[var(--line)] py-1">
                    <span className="text-[var(--ink-2)]">Resolution</span>
                    <span className="spec-num font-medium">1,920 × 720 px</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-[var(--ink-2)]">Max / Typ power</span>
                    <span className="spec-num font-medium">15.36 / 5.38 kW</span>
                  </div>
                </div>
              </div>

              <div className="border-t border-[var(--line)] pt-4 flex flex-wrap items-center justify-between gap-4 text-[13px] text-[var(--ink-2)]">
                <span>Customer internal prices remain excluded from shared outputs unless selected in Dealer template.</span>
                <span className="font-mono text-[var(--ink)] font-semibold">SIGN-OFF: ________________________</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function SitePhotoPlaceholderSvg({
  label = "Customer site photo",
  subtitle = "",
  withOverlayBox = false,
}: {
  label?: string;
  subtitle?: string;
  withOverlayBox?: boolean;
}) {
  const hatchId = withOverlayBox ? "site-placeholder-ov" : "site-placeholder-plain";

  return (
    <svg
      width="560"
      height="280"
      viewBox="0 0 560 280"
      fill="none"
      className="w-full h-auto block border border-[var(--line)] rounded-[4px]"
      role="img"
      aria-label={label}
    >
      <defs>
        <pattern id={hatchId} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="10" stroke="#DEDAD0" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="560" height="280" fill="#F5F2EC" />
      <rect x="18" y="18" width="524" height="244" fill={`url(#${hatchId})`} stroke="#16171A" strokeWidth="1.1" />
      {withOverlayBox && (
        <g>
          <polygon
            points="128,58 432,68 432,188 128,196"
            fill="#FFFFFF"
            fillOpacity="0.92"
            stroke="#9A3D1A"
            strokeWidth="1.8"
          />
          <line x1="204" y1="60" x2="204" y2="194" stroke="#DEDAD0" strokeWidth="1" />
          <line x1="280" y1="63" x2="280" y2="192" stroke="#DEDAD0" strokeWidth="1" />
          <line x1="356" y1="66" x2="356" y2="190" stroke="#DEDAD0" strokeWidth="1" />
          <line x1="128" y1="127" x2="432" y2="128" stroke="#DEDAD0" strokeWidth="1" />
        </g>
      )}
      <rect x="148" y="106" width="264" height="62" rx="3" fill="#FFFFFF" stroke="#16171A" strokeWidth="1.1" />
      <text x="280" y="135" textAnchor="middle" fill="#16171A" fontSize="14" fontFamily="system-ui, sans-serif" fontWeight="700">
        {label}
      </text>
      {subtitle && (
        <text x="280" y="155" textAnchor="middle" fill="#4A4E55" fontSize="10.5" fontFamily="system-ui, sans-serif">
          {subtitle}
        </text>
      )}
    </svg>
  );
}
