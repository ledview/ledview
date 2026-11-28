"use client";

import React, { useState } from "react";
import { Download, Film, Camera, Loader2, ChevronDown, X } from "lucide-react";

export type VideoResolutionOption = "1080p" | "4k";
export type VideoFpsOption = 30 | 60;

interface ExportButtonProps {
  disabled?: boolean;
  isExporting?: boolean;
  exportProgress?: number;
  isAnimated?: boolean;
  onExport?: (
    mode?: "auto" | "video" | "image" | "jpg",
    videoOpts?: { resolution?: VideoResolutionOption; fps?: VideoFpsOption }
  ) => void;
  onCancelExport?: () => void;
  className?: string;
}

export const ExportButton: React.FC<ExportButtonProps> = ({
  disabled = false,
  isExporting = false,
  exportProgress = 0,
  isAnimated = false,
  onExport,
  onCancelExport,
  className,
}) => {
  const [showDropdown, setShowDropdown] = useState<boolean>(false);
  const [videoRes, setVideoRes] = useState<VideoResolutionOption>("1080p");
  const [videoFps, setVideoFps] = useState<VideoFpsOption>(30);

  const handlePrimaryClick = () => {
    if (disabled || isExporting) return;
    onExport?.("auto", { resolution: videoRes, fps: videoFps });
  };

  const handleOptionClick = (mode: "video" | "image" | "jpg") => {
    setShowDropdown(false);
    if (disabled || isExporting) return;
    onExport?.(mode, { resolution: videoRes, fps: videoFps });
  };

  return (
    <div className={`relative inline-flex items-center ${className ?? ""}`}>
      {/* Primary Smart Export Button */}
      <button
        type="button"
        disabled={disabled || isExporting}
        onClick={handlePrimaryClick}
        className={`relative overflow-hidden min-h-[40px] h-10 px-3.5 rounded-l-[6px] text-[13px] font-medium transition-colors duration-150 flex items-center ${
          disabled
            ? "bg-[var(--raised)] border border-[var(--edge)] text-[var(--text-2)] cursor-not-allowed opacity-60"
            : "bg-[var(--accent)] hover:opacity-90 text-[var(--accent-ink)]"
        }`}
        title={
          disabled
            ? "Upload backdrop media and add an LED screen to export"
            : isAnimated
            ? `Export synchronized animated video mockup (${videoRes.toUpperCase()} ${videoFps} FPS MP4 / WebM)`
            : "Export full-resolution PNG image mockup"
        }
      >
        {isExporting ? (
          <>
            <Loader2 className="mr-1.5 size-4 text-[var(--accent-ink)] animate-spin" strokeWidth={1.5} />
            <span>
              {isAnimated
                ? `Encoding ${exportProgress}%`
                : `Exporting ${exportProgress > 0 ? `${exportProgress}%` : "..."}`}
            </span>
            {exportProgress > 0 && (
              <div
                className="absolute bottom-0 left-0 h-0.5 bg-[var(--accent-ink)] transition-all duration-150"
                style={{ width: `${exportProgress}%` }}
              />
            )}
          </>
        ) : isAnimated ? (
          <>
            <Film className="mr-1.5 size-4" strokeWidth={1.5} />
            <span>Export MP4 ({videoRes})</span>
          </>
        ) : (
          <>
            <Download className="mr-1.5 size-4" strokeWidth={1.5} />
            <span>Export PNG</span>
          </>
        )}
      </button>

      {/* Cancel active export button */}
      {isExporting && (
        <button
          type="button"
          onClick={onCancelExport}
          className="min-h-[40px] h-10 px-2.5 rounded-r-[6px] border-l border-[var(--accent-ink)]/25 bg-[var(--bad)] text-[var(--bg)] flex items-center justify-center"
          title="Cancel export"
        >
          <X className="size-4" strokeWidth={1.5} />
        </button>
      )}

      {/* Split Dropdown Trigger (PNG / JPG / Video + Resolution & FPS presets) */}
      {!isExporting && (
        <div className="relative">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setShowDropdown(!showDropdown)}
            className={`min-h-[40px] h-10 px-2.5 rounded-r-[6px] border-l flex items-center justify-center ${
              disabled
                ? "bg-[var(--raised)] border border-[var(--edge)] text-[var(--text-2)] cursor-not-allowed opacity-60"
                : "bg-[var(--accent)] hover:opacity-90 text-[var(--accent-ink)] border-[var(--accent-ink)]/25"
            }`}
            title="Choose export format, resolution, and frame rate"
            aria-label="Choose export format, resolution, and frame rate"
          >
            <ChevronDown className="size-4" strokeWidth={1.5} />
          </button>

          {showDropdown && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setShowDropdown(false)}
              />
              <div className="absolute right-0 top-full mt-1.5 w-60 rounded-[6px] border border-[var(--edge)] bg-[var(--panel)] p-2 dropdown-shadow z-40 text-left space-y-1.5">
                <button
                  type="button"
                  onClick={() => handleOptionClick("image")}
                  className="w-full min-h-[40px] flex items-center gap-2 px-2.5 py-2 rounded-[6px] text-[13px] text-[var(--text)] hover:bg-[var(--raised)] transition-colors duration-150"
                >
                  <Camera className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
                  <span>PNG (Native Res)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOptionClick("jpg")}
                  className="w-full min-h-[40px] flex items-center gap-2 px-2.5 py-2 rounded-[6px] text-[13px] text-[var(--text)] hover:bg-[var(--raised)] transition-colors duration-150"
                >
                  <Camera className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
                  <span>JPG (Native Res)</span>
                </button>
                {isAnimated && (
                  <>
                    <div className="border-t border-[var(--edge)] my-1 pt-2 px-1 space-y-2">
                      <div className="flex items-center justify-between text-[12px] text-[var(--text-2)]">
                        <span>Resolution</span>
                        <div className="flex gap-1">
                          {(["1080p", "4k"] as const).map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => setVideoRes(r)}
                              className={`min-h-[40px] px-2.5 py-1 rounded-[6px] border text-[12px] uppercase ${
                                videoRes === r
                                  ? "border-[var(--accent)] bg-[var(--raised)] text-[var(--accent)]"
                                  : "border-[var(--edge)] text-[var(--text-2)]"
                              }`}
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-[12px] text-[var(--text-2)]">
                        <span>Frame Rate</span>
                        <div className="flex gap-1">
                          {([30, 60] as const).map((f) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => setVideoFps(f)}
                              className={`min-h-[40px] px-2.5 py-1 rounded-[6px] border text-[12px] ${
                                videoFps === f
                                  ? "border-[var(--accent)] bg-[var(--raised)] text-[var(--accent)]"
                                  : "border-[var(--edge)] text-[var(--text-2)]"
                              }`}
                            >
                              {f}fps
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOptionClick("video")}
                      className="w-full min-h-[40px] flex items-center gap-2 px-2.5 py-2 rounded-[6px] text-[13px] text-[var(--text)] hover:bg-[var(--raised)] transition-colors duration-150"
                    >
                      <Film className="size-4 text-[var(--accent)]" strokeWidth={1.5} />
                      <span>MP4 ({videoRes.toUpperCase()} · {videoFps}fps)</span>
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
