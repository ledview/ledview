"use client";

import { useEffect } from "react";
import Link from "next/link";
import { captureError } from "@/lib/monitoring/reporter";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    captureError(error, { route: "app-error-boundary", action: "render" });
  }, [error]);

  return (
    <div className="min-h-screen bg-[#111316] text-[#ECE9E3] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-[8px] border border-white/10 bg-[#181B20] p-6 space-y-4">
        <h1 className="text-[20px] font-semibold">Something went wrong</h1>
        <p className="text-[14px] text-[#A8A39B]">
          LedView ran into an unexpected problem. Your recent work is autosaved locally in your
          browser and can be restored right away.
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          <Link
            href="/editor"
            data-testid="restore-last-session-btn"
            className="px-4 py-2 rounded-[6px] bg-[#F0A03C] text-[#111316] font-semibold text-[14px]"
          >
            Restore last session
          </Link>
          <button
            type="button"
            onClick={() => reset()}
            className="px-4 py-2 rounded-[6px] border border-white/15 text-[#ECE9E3] text-[14px]"
          >
            Try again
          </button>
        </div>
      </div>
    </div>
  );
}
