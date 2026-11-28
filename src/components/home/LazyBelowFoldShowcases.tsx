"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { ScreenShapeType } from "@/types/editor";

const HowItWorksDiagram = dynamic(
  () => import("@/components/drawings/HowItWorksDiagrams").then((m) => m.HowItWorksDiagram),
  { ssr: false }
);

const ShapeDiagramSvg = dynamic(
  () => import("@/components/drawings/ShapeDiagramSvg").then((m) => m.ShapeDiagramSvg),
  { ssr: false }
);

const InteractiveWallShowcase = dynamic(
  () => import("@/components/home/InteractiveWallShowcase").then((m) => m.InteractiveWallShowcase),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[640px] rounded-[6px] border border-[var(--line)] bg-[var(--paper)] p-6 flex items-center justify-center text-[15px] text-[var(--ink-2)]">
        Loading interactive wall calculator…
      </div>
    ),
  }
);

const DocumentPreviewTabs = dynamic(
  () => import("@/components/drawings/DocumentPreviewTabs").then((m) => m.DocumentPreviewTabs),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[520px] rounded-[6px] border border-[var(--line)] bg-[var(--paper)] p-6 flex items-center justify-center text-[15px] text-[var(--ink-2)]">
        Loading customer share and PDF previews…
      </div>
    ),
  }
);

const globalTriggers = new Set<() => void>();
let globalListenersBound = false;

function ensureGlobalTriggerListeners() {
  if (globalListenersBound || typeof window === "undefined") return;
  globalListenersBound = true;
  const fireAll = () => {
    for (const cb of Array.from(globalTriggers)) {
      cb();
    }
    globalTriggers.clear();
  };
  window.addEventListener("scroll", fireAll, { passive: true, once: true });
  window.addEventListener("hashchange", fireAll, { once: true });
  window.addEventListener("pointerdown", fireAll, { passive: true, once: true });
}

function useMountWhenNeeded(): {
  ref: React.RefObject<HTMLDivElement | null>;
  active: boolean;
} {
  const ref = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (active) return;
    const trigger = () => setActive(true);
    globalTriggers.add(trigger);
    ensureGlobalTriggerListeners();

    const el = ref.current;
    let obs: IntersectionObserver | null = null;
    if (el && typeof IntersectionObserver !== "undefined") {
      obs = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            trigger();
          }
        },
        { rootMargin: "0px" }
      );
      obs.observe(el);
    }

    return () => {
      globalTriggers.delete(trigger);
      obs?.disconnect();
    };
  }, [active]);

  return { ref, active };
}

export function LazyInteractiveWallSlot() {
  const { ref, active } = useMountWhenNeeded();
  return (
    <div ref={ref} id="calculator" className="min-h-[640px]">
      {active ? (
        <InteractiveWallShowcase />
      ) : (
        <div className="min-h-[640px] rounded-[6px] border border-[var(--line)] bg-[var(--paper)] p-6 flex flex-col items-center justify-center gap-3 text-center">
          <p className="text-[16px] font-medium text-[var(--ink)]">
            Interactive Wall Spec &amp; Elevation Calculator
          </p>
          <p className="text-[14px] text-[var(--ink-2)] max-w-md">
            Scroll down or click anywhere to adjust target width, height, pitch, power circuits, and data routing live.
          </p>
        </div>
      )}
    </div>
  );
}

export function LazyHowItWorksStepSvg({ step }: { step: 1 | 2 | 3 }) {
  const { ref, active } = useMountWhenNeeded();
  return (
    <div ref={ref} className="aspect-[320/176] w-full bg-[#F5F2EC] rounded-[4px] overflow-hidden">
      {active ? <HowItWorksDiagram step={step} /> : null}
    </div>
  );
}

export function LazyShapeDiagramSvg({ shape }: { shape: ScreenShapeType }) {
  const { ref, active } = useMountWhenNeeded();
  return (
    <div ref={ref} className="aspect-[240/148] w-full bg-[#F5F2EC] rounded-[4px] overflow-hidden">
      {active ? <ShapeDiagramSvg shape={shape} variant="light" /> : null}
    </div>
  );
}

export function LazyDocumentPreviewSlot() {
  const { ref, active } = useMountWhenNeeded();
  return (
    <div ref={ref} className="min-h-[520px]">
      {active ? (
        <DocumentPreviewTabs />
      ) : (
        <div className="min-h-[520px] rounded-[6px] border border-[var(--line)] bg-[var(--paper)] p-6 flex flex-col items-center justify-center gap-3 text-center">
          <p className="text-[16px] font-medium text-[var(--ink)]">
            Client Share Link &amp; Proposal PDF Previews
          </p>
          <p className="text-[14px] text-[var(--ink-2)] max-w-md">
            Desktop approval portal, phone view, and Page 1 dealer PDF layout without demo site photos.
          </p>
        </div>
      )}
    </div>
  );
}
