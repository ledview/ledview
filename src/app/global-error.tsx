"use client";

import { useEffect } from "react";
import { captureError } from "@/lib/monitoring/reporter";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    captureError(error, { route: "global-error-boundary", action: "render" });
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#111316] text-[#ECE9E3] flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full rounded-[8px] border border-white/10 bg-[#181B20] p-6 space-y-4">
          <h1 className="text-[20px] font-semibold">Something went wrong</h1>
          <p className="text-[14px] text-[#A8A39B]">
            LedView hit an unexpected error. Your latest layout is autosaved in your browser.
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <a
              href="/editor"
              data-testid="restore-last-session-btn"
              className="px-4 py-2 rounded-[6px] bg-[#F0A03C] text-[#111316] font-semibold text-[14px]"
            >
              Restore last session
            </a>
            <button
              type="button"
              onClick={() => reset()}
              className="px-4 py-2 rounded-[6px] border border-white/15 text-[#ECE9E3] text-[14px]"
            >
              Reload
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
