"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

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

function useMountWhenNeeded(): {
  ref: React.RefObject<HTMLDivElement | null>;
  active: boolean;
} {
  const ref = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (active) return;
    const trigger = () => setActive(true);

    const el = ref.current;
    let obs: IntersectionObserver | null = null;
    if (el && typeof IntersectionObserver !== "undefined") {
      obs = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            trigger();
          }
        },
        { rootMargin: "500px" }
      );
      obs.observe(el);
    }

    const onEvent = () => trigger();
    window.addEventListener("scroll", onEvent, { passive: true, once: true });
    window.addEventListener("hashchange", onEvent, { once: true });
    window.addEventListener("pointerdown", onEvent, { passive: true, once: true });

    return () => {
      obs?.disconnect();
      window.removeEventListener("scroll", onEvent);
      window.removeEventListener("hashchange", onEvent);
      window.removeEventListener("pointerdown", onEvent);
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
