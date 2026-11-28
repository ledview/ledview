"use client";

import { useState } from "react";
import Image from "next/image";
import type { ShowcaseAsset } from "@/config/showcaseManifest";

interface SharePreviewTabsProps {
  shareDay: ShowcaseAsset;
  shareNight: ShowcaseAsset;
  pdfPage1: ShowcaseAsset;
}

export function SharePreviewTabs({
  shareDay,
  shareNight,
  pdfPage1,
}: SharePreviewTabsProps) {
  const [shareLighting, setShareLighting] = useState<"day" | "night">("day");
  const activeShare = shareLighting === "day" ? shareDay : shareNight;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="border border-[#DEDAD0] bg-[#FFFFFF] rounded-[6px] overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-[#DEDAD0] flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[16px] font-semibold text-[#16171A]">
              Customer share page
            </h3>
            <p className="text-[14px] text-[#4A4E55]">
              Before and after slider, day and night toggle, and an &ldquo;Approve this design&rdquo; button.
            </p>
          </div>
          <div className="flex border border-[#DEDAD0] rounded-[6px] overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => setShareLighting("day")}
              aria-pressed={shareLighting === "day"}
              className={`min-h-[40px] px-3 text-[13px] font-medium transition-colors duration-150 ${
                shareLighting === "day"
                  ? "bg-[#16171A] text-[#FFFFFF]"
                  : "bg-[#FFFFFF] text-[#16171A] hover:bg-[#EAE5DB]"
              }`}
            >
              Day
            </button>
            <button
              type="button"
              onClick={() => setShareLighting("night")}
              aria-pressed={shareLighting === "night"}
              className={`min-h-[40px] px-3 text-[13px] font-medium border-l border-[#DEDAD0] transition-colors duration-150 ${
                shareLighting === "night"
                  ? "bg-[#16171A] text-[#FFFFFF]"
                  : "bg-[#FFFFFF] text-[#16171A] hover:bg-[#EAE5DB]"
              }`}
            >
              Night
            </button>
          </div>
        </div>
        <div className="bg-[#EAE5DB] flex-1">
          <Image
            src={activeShare.src}
            alt={`Customer share link preview in ${shareLighting} lighting with approval button`}
            width={activeShare.width}
            height={activeShare.height}
            unoptimized
            loading="lazy"
            className="w-full h-auto block object-cover"
          />
        </div>
      </div>

      <div className="border border-[#DEDAD0] bg-[#FFFFFF] rounded-[6px] overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-[#DEDAD0]">
          <h3 className="text-[16px] font-semibold text-[#16171A]">
            First page of the PDF proposal
          </h3>
          <p className="text-[14px] text-[#4A4E55]">
            Clean cover visual, buildable dimensions, resolution, cabinet layout and power summary with your details.
          </p>
        </div>
        <div className="bg-[#EAE5DB] flex-1">
          <Image
            src={pdfPage1.src}
            alt="First page of generated LED proposal PDF"
            width={pdfPage1.width}
            height={pdfPage1.height}
            unoptimized
            loading="lazy"
            className="w-full h-auto block object-cover"
          />
        </div>
      </div>
    </div>
  );
}
