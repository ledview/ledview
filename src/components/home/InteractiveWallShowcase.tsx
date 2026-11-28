"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  computeBuild,
  LIGHTING_ENVIRONMENTS,
  type LightingEnvironment,
} from "@/lib/hardware/build";
import { DEFAULT_CATALOG } from "@/lib/hardware/catalog";
import type { ScreenShapeType } from "@/types/editor";
import { WallElevationSvg, type ElevationLayer } from "@/components/drawings/WallElevationSvg";

type CalcUnit = "m" | "ft";

export function InteractiveWallShowcase() {
  const [unit, setUnit] = useState<CalcUnit>("m");
  const [widthMeters, setWidthMeters] = useState<number>(6.0);
  const [heightMeters, setHeightMeters] = useState<number>(3.0);
  const [productId, setProductId] = useState<string>("typical-indoor-p25");
  const [lightingEnv, setLightingEnv] = useState<LightingEnvironment>("indoor_windows");
  const [shape, setShape] = useState<ScreenShapeType>("flat");
  const [layer, setLayer] = useState<ElevationLayer>("size");
  const [formulasOpen, setFormulasOpen] = useState<boolean>(false);
  const [svgVisible, setSvgVisible] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setSvgVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSvgVisible(true);
          obs.disconnect();
        }
      },
      { rootMargin: "350px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const product = useMemo(
    () => DEFAULT_CATALOG.find((p) => p.id === productId) ?? DEFAULT_CATALOG[0],
    [productId]
  );

  const buildSheet = useMemo(() => {
    const safeW = Math.max(500, Math.min(30000, Math.round(widthMeters * 1000)));
    const safeH = Math.max(500, Math.min(20000, Math.round(heightMeters * 1000)));
    return computeBuild({
      product,
      targetWidthMm: safeW,
      targetHeightMm: safeH,
      lightingEnv,
      shape,
    });
  }, [product, widthMeters, heightMeters, lightingEnv, shape]);

  const widthDisplay = unit === "m" ? widthMeters.toFixed(2) : (widthMeters * 3.28084).toFixed(2);
  const heightDisplay = unit === "m" ? heightMeters.toFixed(2) : (heightMeters * 3.28084).toFixed(2);

  const handleWidthInput = (raw: string) => {
    const val = parseFloat(raw);
    if (!Number.isFinite(val)) return;
    const m = unit === "m" ? val : val / 3.28084;
    setWidthMeters(Math.max(0.5, Math.min(25, m)));
  };

  const handleHeightInput = (raw: string) => {
    const val = parseFloat(raw);
    if (!Number.isFinite(val)) return;
    const m = unit === "m" ? val : val / 3.28084;
    setHeightMeters(Math.max(0.5, Math.min(15, m)));
  };

  const singleLineSummary = useMemo(() => {
    const s = buildSheet.size;
    const p = buildSheet.power;
    const w = buildSheet.weight;
    const v = buildSheet.viewingDistance;
    return `${Math.round(s.buildableWidthMm).toLocaleString("en-US")} × ${Math.round(
      s.buildableHeightMm
    ).toLocaleString("en-US")} mm buildable (${s.cols}×${s.rows} = ${
      s.cabinetCount
    } × ${product.cabinetMm.w}×${product.cabinetMm.h} mm cabinets) — ${buildSheet.pixels.resolutionW.toLocaleString(
      "en-US"
    )} × ${buildSheet.pixels.resolutionH.toLocaleString(
      "en-US"
    )} px, ${p.maxKw.toFixed(2)} kW max / ${p.typicalKw.toFixed(2)} kW typ, ${
      buildSheet.powerMap.physicalCircuitsCount
    } circuits, ${buildSheet.dataMap.physicalPortCount} data ports, ${Math.round(
      w.totalKg
    ).toLocaleString("en-US")} kg total, comfortable viewing ${v.comfortableMinMeters.toFixed(
      1
    )}–${v.comfortableMaxMeters.toFixed(1)} m.`;
  }, [buildSheet, product]);

  return (
    <div id="calculator" className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] overflow-hidden">
      {/* Control Strip */}
      <div className="p-5 sm:p-6 border-b border-[var(--line)] bg-[var(--paper)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M2 4H14M2 8H14M2 12H14" stroke="#9A3D1A" strokeWidth="1.5" />
              <circle cx="5" cy="4" r="1.5" fill="#9A3D1A" />
              <circle cx="11" cy="8" r="1.5" fill="#9A3D1A" />
              <circle cx="7" cy="12" r="1.5" fill="#9A3D1A" />
            </svg>
            <span className="text-[14px] font-semibold uppercase tracking-wider text-[var(--ink)]">
              Interactive Wall Spec &amp; Elevation
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[13px] text-[var(--ink-2)]">Units:</span>
            <div className="inline-flex rounded-[5px] border border-[var(--line)] bg-[var(--surface)] p-0.5">
              {(["m", "ft"] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  data-testid={`calc-unit-${u}`}
                  onClick={() => setUnit(u)}
                  className={`min-h-[34px] px-3 rounded-[4px] text-[13px] font-medium cursor-pointer ${
                    unit === u
                      ? "bg-[var(--ink)] text-[var(--paper)]"
                      : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                  }`}
                >
                  {u === "m" ? "Metres (m)" : "Feet (ft)"}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Width input */}
          <div className="space-y-1.5">
            <label htmlFor="calc-width-input" className="block text-[13px] font-medium text-[var(--ink)]">
              Target width ({unit})
            </label>
            <input
              id="calc-width-input"
              data-testid="calc-width-input"
              type="number"
              step={unit === "m" ? "0.25" : "0.5"}
              min={unit === "m" ? "1" : "3"}
              max={unit === "m" ? "20" : "65"}
              value={widthDisplay}
              onChange={(e) => handleWidthInput(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-[15px] spec-num text-[var(--ink)]"
            />
          </div>

          {/* Height input */}
          <div className="space-y-1.5">
            <label htmlFor="calc-height-input" className="block text-[13px] font-medium text-[var(--ink)]">
              Target height ({unit})
            </label>
            <input
              id="calc-height-input"
              data-testid="calc-height-input"
              type="number"
              step={unit === "m" ? "0.25" : "0.5"}
              min={unit === "m" ? "1" : "3"}
              max={unit === "m" ? "12" : "40"}
              value={heightDisplay}
              onChange={(e) => handleHeightInput(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-[15px] spec-num text-[var(--ink)]"
            />
          </div>

          {/* Product select */}
          <div className="space-y-1.5">
            <label htmlFor="calc-product-select" className="block text-[13px] font-medium text-[var(--ink)]">
              Cabinet product (Typical presets)
            </label>
            <select
              id="calc-product-select"
              data-testid="calc-product-select"
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-[14px] text-[var(--ink)]"
            >
              {DEFAULT_CATALOG.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.cabinetMm.w}×{p.cabinetMm.h} mm · {p.nits} nits)
                </option>
              ))}
            </select>
          </div>

          {/* Environment select */}
          <div className="space-y-1.5">
            <label htmlFor="calc-env-select" className="block text-[13px] font-medium text-[var(--ink)]">
              Site lighting
            </label>
            <select
              id="calc-env-select"
              data-testid="calc-env-select"
              value={lightingEnv}
              onChange={(e) => setLightingEnv(e.target.value as LightingEnvironment)}
              className="w-full min-h-[42px] px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-[14px] text-[var(--ink)]"
            >
              {(Object.keys(LIGHTING_ENVIRONMENTS) as LightingEnvironment[]).map((key) => {
                const env = LIGHTING_ENVIRONMENTS[key];
                return (
                  <option key={key} value={key}>
                    {env.label} ({env.minNits.toLocaleString("en-US")}–{env.maxNits.toLocaleString("en-US")} nits)
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {/* Shape & Layer tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Wall geometry">
            {(
              [
                ["flat", "Flat wall"],
                ["curved", "Curved wall"],
                ["cylindrical", "Round column"],
                ["l-shape", "Corner (90°)"],
              ] as const
            ).map(([sId, sLabel]) => (
              <button
                key={sId}
                type="button"
                onClick={() => setShape(sId)}
                className={`min-h-[36px] px-3 py-1 rounded-[5px] text-[13px] font-medium cursor-pointer ${
                  shape === sId
                    ? "bg-[var(--ink)] text-[var(--paper)]"
                    : "bg-[var(--surface)] border border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]"
                }`}
              >
                {sLabel}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-[5px] border border-[var(--line)] bg-[var(--surface)] p-0.5 gap-0.5" role="tablist" aria-label="Calculator drawing layers">
            {(["size", "power", "data"] as const).map((l) => (
              <button
                key={l}
                type="button"
                role="tab"
                aria-selected={layer === l}
                data-testid={`calc-layer-${l}`}
                onClick={() => setLayer(l)}
                className={`min-h-[36px] px-3 py-1 rounded-[4px] text-[13px] font-medium capitalize cursor-pointer ${
                  layer === l
                    ? "bg-[#9A3D1A] text-[#FFFFFF]"
                    : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Engineering SVG Canvas */}
      <div ref={containerRef} className="p-4 sm:p-6 bg-[var(--surface)] space-y-4">
        <div className="max-w-4xl mx-auto border border-[var(--line)] rounded-[4px] overflow-hidden aspect-[880/540] bg-[var(--paper)]">
          {svgVisible ? (
            <WallElevationSvg
              buildSheet={buildSheet}
              shape={shape}
              layer={layer}
              unitSystem={unit === "ft" ? "ft-in" : "mm"}
              drawingCode="LV-CALC"
              svgTestId="calc-wall-elevation"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[14px] text-[var(--ink-2)]">
              Elevation diagram · {buildSheet.size.cols}×{buildSheet.size.rows} cabinets
            </div>
          )}
        </div>

        {/* Single-line plain-English summary */}
        <div
          data-testid="calc-plain-summary"
          className="p-4 rounded-[6px] bg-[var(--paper)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-[15px] text-[var(--ink)] font-medium leading-relaxed">
            {singleLineSummary}
          </p>
          <Link
            href="/editor"
            prefetch={false}
            className="min-h-[40px] px-4 py-2 rounded-[6px] bg-[var(--ink)] text-[var(--paper)] text-[14px] font-medium inline-flex items-center shrink-0 hover:opacity-90"
          >
            Open this in editor
          </Link>
        </div>

        {/* Live hardware warning banner if any */}
        {buildSheet.warnings.length > 0 && (
          <div className="p-3.5 rounded-[6px] bg-[#FEF4E8] border border-[#C97B2A] text-[14px] text-[#7A3408] space-y-1">
            {buildSheet.warnings.slice(0, 2).map((w, idx) => (
              <p key={idx}>
                <strong className="font-semibold">Check: </strong>
                {w.message}
              </p>
            ))}
          </div>
        )}

        {/* Expandable formula transparency panel */}
        <div className="border border-[var(--line)] rounded-[6px] overflow-hidden">
          <button
            type="button"
            data-testid="calc-formulas-toggle"
            aria-expanded={formulasOpen}
            onClick={() => setFormulasOpen((prev) => !prev)}
            className="w-full min-h-[44px] px-4 py-3 bg-[var(--paper)] flex items-center justify-between gap-2 text-left text-[15px] font-medium text-[var(--ink)] cursor-pointer hover:bg-[#ECE7DC]"
          >
            <span>How these numbers are calculated (with live values)</span>
            <span className={`inline-block text-[14px] transition-transform duration-150 ${formulasOpen ? "rotate-180" : ""}`} aria-hidden="true">
              ▾
            </span>
          </button>

          {formulasOpen && (
            <div
              data-testid="calc-formulas-panel"
              className="p-4 sm:p-5 bg-[var(--surface)] border-t border-[var(--line)] grid grid-cols-1 md:grid-cols-2 gap-4 text-[14px]"
            >
              <div className="space-y-1">
                <p className="font-semibold text-[var(--ink)]">1. Cabinet matrix &amp; buildable size</p>
                <p className="text-[var(--ink-2)] spec-num">
                  {`cols = round(${Math.round(widthMeters * 1000)} / ${product.cabinetMm.w}) = ${
                    buildSheet.size.cols
                  }; rows = round(${Math.round(heightMeters * 1000)} / ${product.cabinetMm.h}) = ${
                    buildSheet.size.rows
                  } → ${buildSheet.size.cols * product.cabinetMm.w} × ${
                    buildSheet.size.rows * product.cabinetMm.h
                  } mm`}
                </p>
              </div>

              <div className="space-y-1">
                <p className="font-semibold text-[var(--ink)]">2. Native pixel resolution</p>
                <p className="text-[var(--ink-2)] spec-num">
                  {`${buildSheet.size.cols} × ${product.cabinetPx.w} = ${buildSheet.pixels.resolutionW} px wide; ${buildSheet.size.rows} × ${product.cabinetPx.h} = ${buildSheet.pixels.resolutionH} px tall (${buildSheet.pixels.megapixels.toFixed(2)} MP)`}
                </p>
              </div>

              <div className="space-y-1">
                <p className="font-semibold text-[var(--ink)]">3. Max &amp; typical power + circuits</p>
                <p className="text-[var(--ink-2)] spec-num">
                  {`${buildSheet.size.cabinetCount} cab × ${product.maxWattsPerCabinet} W = ${buildSheet.power.maxKw.toFixed(2)} kW max · ${product.avgPowerFactor}× factor = ${buildSheet.power.typicalKw.toFixed(2)} kW typ · ${buildSheet.powerMap.physicalCircuitsCount} × (${buildSheet.power.mainsVoltage}V ${buildSheet.power.circuitAmps}A) circuits`}
                </p>
              </div>

              <div className="space-y-1">
                <p className="font-semibold text-[var(--ink)]">4. Data ports, weight &amp; viewing</p>
                <p className="text-[var(--ink-2)] spec-num">
                  {`${buildSheet.pixels.totalPixels.toLocaleString("en-US")} px / ${(
                    buildSheet.dataMap.portPixelCapacity / 1000
                  ).toFixed(0)}k port limit = ${buildSheet.dataMap.physicalPortCount} ports · ${buildSheet.weight.netKg.toFixed(
                    0
                  )} kg net + ${buildSheet.weight.structureAllowancePct}% frame = ${buildSheet.weight.totalKg.toFixed(
                    0
                  )} kg · ${product.pitchMm} mm pitch → ${buildSheet.viewingDistance.comfortableMinMeters.toFixed(
                    1
                  )}–${buildSheet.viewingDistance.comfortableMaxMeters.toFixed(1)} m comfortable`}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
