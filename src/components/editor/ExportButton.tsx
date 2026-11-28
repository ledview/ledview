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
        className={`relative overflow-hidden h-6 px-3 ${
          isExporting ? "rounded-l" : "rounded-l"
        } text-[10.5px] font-mono font-bold uppercase tracking-wider transition-all shadow-sm flex items-center ${
          disabled
            ? "bg-[#1c191d] border border-[#2d2830] text-[#544e57] cursor-not-allowed opacity-50"
            : "bg-[#ff6a2b] hover:bg-[#ff7b42] text-[#121013] shadow-[0_0_12px_rgba(255,106,43,0.3)] hover:scale-105 active:scale-95"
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
            <Loader2 className="mr-1.5 size-3 text-[#121013] animate-spin" />
            <span>
              {isAnimated
                ? `Encoding ${exportProgress}%`
                : `Exporting ${exportProgress > 0 ? `${exportProgress}%` : "..."}`}
            </span>
            {exportProgress > 0 && (
              <div
                className="absolute bottom-0 left-0 h-0.5 bg-white transition-all duration-150"
                style={{ width: `${exportProgress}%` }}
              />
            )}
          </>
        ) : isAnimated ? (
          <>
            <Film className="mr-1.5 size-3" />
            <span>Export MP4 ({videoRes})</span>
          </>
        ) : (
          <>
            <Download className="mr-1.5 size-3" />
            <span>Export PNG</span>
          </>
        )}
      </button>

      {/* Cancel active export button */}
      {isExporting && (
        <button
          type="button"
          onClick={onCancelExport}
          className="h-6 px-1.5 rounded-r border-l border-[#121013]/25 bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center"
          title="Cancel export"
        >
          <X className="size-3" />
        </button>
      )}

      {/* Split Dropdown Trigger (PNG / JPG / Video + Resolution & FPS presets) */}
      {!isExporting && (
        <div className="relative">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setShowDropdown(!showDropdown)}
            className={`h-6 px-1.5 rounded-r border-l flex items-center justify-center ${
              disabled
                ? "bg-[#1c191d] border border-[#2d2830] text-[#544e57] cursor-not-allowed opacity-50"
                : "bg-[#e5591e] hover:bg-[#ff7b42] text-[#121013] border-[#121013]/20"
            }`}
            title="Choose export format, resolution, and frame rate"
          >
            <ChevronDown className="size-3" />
          </button>

          {showDropdown && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setShowDropdown(false)}
              />
              <div className="absolute right-0 top-full mt-1 w-52 rounded-md border border-[#2d2830] bg-[#1c191d] p-1.5 shadow-2xl z-40 text-left font-mono space-y-1">
                <button
                  type="button"
                  onClick={() => handleOptionClick("image")}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-[10px] text-[#f3eee9] hover:bg-[#252227] hover:text-[#38e1ff] transition-colors"
                >
                  <Camera className="size-3 text-[#38e1ff]" />
                  <span>PNG (Native Res)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOptionClick("jpg")}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-[10px] text-[#f3eee9] hover:bg-[#252227] hover:text-[#38e1ff] transition-colors"
                >
                  <Camera className="size-3 text-[#ffab3d]" />
                  <span>JPG (Native Res)</span>
                </button>
                {isAnimated && (
                  <>
                    <div className="border-t border-[#2d2830] my-1 pt-1 px-1 space-y-1">
                      <div className="flex items-center justify-between text-[9px] text-[#8c8681]">
                        <span>Resolution</span>
                        <div className="flex gap-1">
                          {(["1080p", "4k"] as const).map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => setVideoRes(r)}
                              className={`px-1.5 py-0.5 rounded border text-[9px] uppercase ${
                                videoRes === r
                                  ? "border-[#38e1ff] bg-[#38e1ff]/15 text-[#38e1ff]"
                                  : "border-[#2d2830] text-[#a59f99]"
                              }`}
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-[9px] text-[#8c8681]">
                        <span>Frame Rate</span>
                        <div className="flex gap-1">
                          {([30, 60] as const).map((f) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => setVideoFps(f)}
                              className={`px-1.5 py-0.5 rounded border text-[9px] ${
                                videoFps === f
                                  ? "border-[#38e1ff] bg-[#38e1ff]/15 text-[#38e1ff]"
                                  : "border-[#2d2830] text-[#a59f99]"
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
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-[10px] text-[#f3eee9] hover:bg-[#252227] hover:text-[#38e1ff] transition-colors"
                    >
                      <Film className="size-3 text-[#38e1ff]" />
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
