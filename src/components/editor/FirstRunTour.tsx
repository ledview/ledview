"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";

const TOUR_STORAGE_KEY = "ledview_tour_dismissed_v1";

export function FirstRunTour() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const dismissed = window.localStorage.getItem(TOUR_STORAGE_KEY);
      if (dismissed !== "1") {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(TOUR_STORAGE_KEY, "1");
    } catch {
      // ignore
    }
  };

  return (
    <div
      data-testid="first-run-tour"
      className="mx-3 mt-3 p-3 rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] space-y-2 text-[13px] text-[var(--text)]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-[13px]">Quick start (5 steps)</span>
        <button
          type="button"
          onClick={dismiss}
          data-testid="dismiss-tour-btn"
          aria-label="Dismiss quick start tour"
          className="min-h-[40px] min-w-[40px] px-2 rounded-[6px] border border-[var(--edge)] bg-[var(--panel)] hover:bg-[var(--bg)] text-[13px] text-[var(--text-2)] hover:text-[var(--text)] inline-flex items-center justify-center gap-1"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>Dismiss</span>
        </button>
      </div>
      <ol className="space-y-1 text-[13px] text-[var(--text-2)] list-decimal list-inside leading-snug">
        <li>Upload your customer&apos;s site photo on the canvas.</li>
        <li>Select a screen shape on the left and drag four corners onto the wall.</li>
        <li>Enter a real width or draw a reference line to set physical scale.</li>
        <li>Pick a cabinet product on the Quote tab to snap size, power and ports.</li>
        <li>Click Send to customer or Download PDF to share your mockup.</li>
      </ol>
    </div>
  );
}
