"use client";

import { useState, useEffect } from "react";
import { ChevronDown, ChevronRight, X } from "lucide-react";

const TOUR_STORAGE_KEY = "ledview_tour_dismissed_v1";
const TOUR_COLLAPSED_KEY = "ledview_tour_collapsed_v1";
const TOUR_SEEN_KEY = "ledview_tour_seen_v1";

export function FirstRunTour() {
  const [visible, setVisible] = useState(false);
  const [collapsed, setCollapsed] = useState(true);

  useEffect(() => {
    try {
      const dismissed = window.localStorage.getItem(TOUR_STORAGE_KEY);
      if (dismissed === "1") {
        setVisible(false);
        return;
      }
      setVisible(true);
      const savedCollapsed = window.localStorage.getItem(TOUR_COLLAPSED_KEY);
      if (savedCollapsed === "1" || savedCollapsed === "0") {
        setCollapsed(savedCollapsed === "1");
      } else {
        const seen = window.localStorage.getItem(TOUR_SEEN_KEY) === "1";
        setCollapsed(seen);
        if (!seen) {
          window.localStorage.setItem(TOUR_SEEN_KEY, "1");
        }
      }
    } catch {
      setVisible(true);
      setCollapsed(false);
    }
  }, []);

  if (!visible) return null;

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(TOUR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  const dismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(TOUR_STORAGE_KEY, "1");
    } catch {
      // ignore
    }
  };

  if (collapsed) {
    return (
      <div
        data-testid="first-run-tour"
        className="mx-3 mt-2 px-2.5 py-1.5 rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] flex items-center justify-between gap-2 text-[13px] text-[var(--text)]"
      >
        <button
          type="button"
          onClick={toggleCollapsed}
          data-testid="toggle-tour-btn"
          aria-expanded="false"
          className="flex items-center gap-1.5 text-left text-[13px] font-medium text-[var(--text-2)] hover:text-[var(--text)] min-h-[28px] flex-1"
        >
          <ChevronRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
          <span>Quick start (4 steps)</span>
        </button>
        <button
          type="button"
          onClick={dismiss}
          data-testid="dismiss-tour-btn"
          aria-label="Dismiss quick start tour"
          className="p-1 rounded-[4px] text-[var(--text-3)] hover:text-[var(--text)]"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="first-run-tour"
      className="mx-3 mt-3 p-3 rounded-[6px] border border-[var(--edge)] bg-[var(--raised)] space-y-2 text-[13px] text-[var(--text)]"
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={toggleCollapsed}
          data-testid="toggle-tour-btn"
          aria-expanded="true"
          className="flex items-center gap-1.5 font-semibold text-[13px] text-[var(--text)] hover:text-[var(--accent)]"
        >
          <ChevronDown className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
          <span>Quick start (4 steps)</span>
        </button>
        <button
          type="button"
          onClick={dismiss}
          data-testid="dismiss-tour-btn"
          aria-label="Dismiss quick start tour"
          className="min-h-[32px] px-2 rounded-[6px] border border-[var(--edge)] bg-[var(--panel)] hover:bg-[var(--bg)] text-[12px] text-[var(--text-2)] hover:text-[var(--text)] inline-flex items-center justify-center gap-1"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>Dismiss</span>
        </button>
      </div>
      <ol className="space-y-1 text-[13px] text-[var(--text-2)] list-decimal list-inside leading-snug">
        <li>Drop a customer building photo, or click Start without a photo for Plan mode.</li>
        <li>Select a screen shape on the left and enter real wall dimensions.</li>
        <li>Pick a cabinet product on the Quote tab to snap size, power circuits and ports.</li>
        <li>Send a view-only approval link or download a proposal PDF.</li>
      </ol>
    </div>
  );
}
