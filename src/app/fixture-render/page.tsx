"use client";

import React, { useEffect } from "react";
import type { LedViewProject, MediaAsset, ScreenShapeType } from "@/types/editor";
import { deserializeScreenConfig } from "@/lib/project/projectStorage";
import { renderMockupFrameForExport, canvasToBlob } from "@/lib/export/exportEngine";
import { loadCatalog, getProductById } from "@/lib/hardware/catalog";
import { computeBuildSafe } from "@/lib/hardware/build";
import { computeReliabilitySummary } from "@/lib/geometry/guards";
import { computeArcSpec } from "@/lib/geometry/arcMath";
import { getGeometryShapeType } from "@/lib/perspective";

declare global {
  interface Window {
    __renderFixture?: (
      doc: LedViewProject,
      opts?: { targetWidth?: number; forceCanvas2d?: boolean }
    ) => Promise<{
      pngBase64: string;
      width: number;
      height: number;
      rendererUsed: "webgl2" | "canvas2d";
      report: {
        shape: ScreenShapeType;
        productName: string;
        scaleSource: string;
        scaleLabel: string;
        lensSource: string;
        lensLabel: string;
        focal35mm: number;
        cameraConfidence: string;
        reprojectionRmsPx: number;
        formattedError: string;
        recoveredAspect: number;
        buildableAspect: number;
        worstCorner: string;
        spineResidualPx?: number;
        cornerAngleDeg?: number;
        showIndicativeBanner: boolean;
        buildableWidthMm: number;
        buildableHeightMm: number;
        resolutionW: number;
        resolutionH: number;
        cabinets: number;
        cols: number;
        rows: number;
        maxKw: number;
        typicalKw: number;
        weightKg: number;
        ports: number;
        warnings: string[];
        arcInfo?: {
          radiusMm: number;
          chordWidthMm: number;
          sagittaMm: number;
          anglePerCabinetDeg: number;
        };
      };
    }>;
  }
}

export default function FixtureRenderPage() {
  useEffect(() => {
    window.__renderFixture = async (doc, opts) => {
      if (typeof document !== "undefined" && document.fonts?.ready) {
        await document.fonts.ready;
      }

      let bg: MediaAsset;
      if (doc.background?.dataUrl === "synthetic:grey") {
        const w = doc.background?.width || 1600;
        const h = doc.background?.height || 900;
        const bgCanvas = document.createElement("canvas");
        bgCanvas.width = w;
        bgCanvas.height = h;
        const bctx = bgCanvas.getContext("2d")!;
        bctx.fillStyle = "#B4B2AE";
        bctx.fillRect(0, 0, w, h);
        bg = {
          id: "fixture-bg-synthetic",
          name: doc.background?.name || "synthetic-grey.png",
          type: "image",
          file: null as unknown as File,
          url: "synthetic:grey",
          element: bgCanvas as unknown as HTMLImageElement,
          width: w,
          height: h,
          aspectRatio: w / Math.max(1, h),
        };
      } else {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.src = doc.background?.dataUrl || "";
        await img.decode();

        const w = img.naturalWidth || doc.background?.width || 1600;
        const h = img.naturalHeight || doc.background?.height || 900;
        bg = {
          id: "fixture-bg",
          name: doc.background?.name || "fixture.jpg",
          type: "image",
          file: null as unknown as File,
          url: img.src,
          element: img,
          width: w,
          height: h,
          aspectRatio: w / Math.max(1, h),
        };
      }

      const screens = doc.screens.map((s) => deserializeScreenConfig(s, null));
      const targetW = opts?.targetWidth ?? bg.width;
      const targetH = Math.max(1, Math.round((targetW / bg.width) * bg.height));

      const rendered = await renderMockupFrameForExport(bg, screens, targetW, targetH, {
        forceCanvas2d: opts?.forceCanvas2d,
      });
      let pngBase64 = "";
      try {
        const blob = await canvasToBlob(rendered.canvas, "image/png", 1.0);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let bin = "";
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
          bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
        }
        pngBase64 = btoa(bin);
      } finally {
        rendered.cleanup();
      }

      const primary = screens[0];
      const catalog = loadCatalog();
      const product = getProductById(catalog, primary?.productId);
      const spec = primary?.physicalSpec ?? {
        widthMm: 4000,
        heightMm: 2250,
        pitchMm: product.pitchMm,
      };
      const shape = primary ? getGeometryShapeType(primary.geometry) : "flat";
      const buildRes = computeBuildSafe({
        targetWidthMm: spec.widthMm,
        targetHeightMm: spec.heightMm,
        product,
        shape,
        lightingEnv: primary?.lightingEnv ?? "indoor_windows",
        statedViewingDistanceM: primary?.statedViewingDistanceM,
      });

      const rel = primary
        ? computeReliabilitySummary(primary, bg.width, bg.height)
        : {
            scaleSource: "none",
            scaleLabel: "Not set",
            lensSource: "assumed",
            focal35mm: 26,
            lensLabel: "Assumed (26mm eq)",
            cameraConfidence: "low",
            reprojectionRmsPx: 0,
            formattedError: "< 0.05 px (4 points define the fit)",
            recoveredAspect: 1.7778,
            buildableAspect: 1.7778,
            worstCorner: undefined,
            spineResidualPx: undefined,
            cornerAngleDeg: undefined,
            showIndicativeBanner: true,
          };

      let arcInfo:
        | {
            radiusMm: number;
            chordWidthMm: number;
            sagittaMm: number;
            anglePerCabinetDeg: number;
          }
        | undefined;

      if (primary?.geometry.type === "curved") {
        const cols = buildRes.ok ? buildRes.sheet.size.cols : 8;
        const rows = buildRes.ok ? buildRes.sheet.size.rows : 4;
        const arc = computeArcSpec({
          arcLengthMm: cols * product.cabinetMm.w,
          rows,
          cabW: product.cabinetMm.w,
          cabH: product.cabinetMm.h,
          radiusMm: primary.geometry.radiusMm ?? 10000,
          direction: primary.geometry.arcDirection ?? "concave",
        });
        arcInfo = {
          radiusMm: arc.radiusMm,
          chordWidthMm: Math.round(arc.chordWidthMm),
          sagittaMm: Math.round(arc.sagittaMm),
          anglePerCabinetDeg: Number(arc.anglePerCabinetDeg.toFixed(2)),
        };
      }

      return {
        pngBase64,
        width: targetW,
        height: targetH,
        rendererUsed: rendered.rendererUsed,
        report: {
          shape,
          productName: product.name,
          scaleSource: rel.scaleSource,
          scaleLabel: rel.scaleLabel,
          lensSource: rel.lensSource,
          lensLabel: rel.lensLabel,
          focal35mm: rel.focal35mm,
          cameraConfidence: rel.cameraConfidence,
          reprojectionRmsPx: rel.reprojectionRmsPx,
          formattedError: rel.formattedError,
          recoveredAspect: rel.recoveredAspect,
          buildableAspect: Number(
            ((buildRes.ok ? buildRes.sheet.size.aspectDecimal : rel.buildableAspect) || 1.7778).toFixed(4)
          ),
          worstCorner: rel.worstCorner
            ? `${rel.worstCorner.key}: ${rel.worstCorner.errPx.toFixed(2)} px`
            : "N/A",
          spineResidualPx: rel.spineResidualPx,
          cornerAngleDeg: rel.cornerAngleDeg,
          showIndicativeBanner: rel.showIndicativeBanner,
          buildableWidthMm: buildRes.ok ? buildRes.sheet.size.buildableWidthMm : 0,
          buildableHeightMm: buildRes.ok ? buildRes.sheet.size.buildableHeightMm : 0,
          resolutionW: buildRes.ok ? buildRes.sheet.pixels.resolutionW : 0,
          resolutionH: buildRes.ok ? buildRes.sheet.pixels.resolutionH : 0,
          cabinets: buildRes.ok ? buildRes.sheet.size.cabinetCount : 0,
          cols: buildRes.ok ? buildRes.sheet.size.cols : 0,
          rows: buildRes.ok ? buildRes.sheet.size.rows : 0,
          maxKw: buildRes.ok ? buildRes.sheet.power.maxKw : 0,
          typicalKw: buildRes.ok ? buildRes.sheet.power.typicalKw : 0,
          weightKg: buildRes.ok ? buildRes.sheet.weight.totalKg : 0,
          ports: buildRes.ok ? buildRes.sheet.data.portsNeeded : 0,
          warnings: buildRes.ok ? buildRes.sheet.warnings.map((w) => w.message) : [buildRes.error.message],
          arcInfo,
        },
      };
    };
  }, []);

  return (
    <main className="min-h-screen bg-[#121013] text-[#f3eee9] p-6 font-mono text-xs">
      LedView Fixture Renderer Ready
    </main>
  );
}
