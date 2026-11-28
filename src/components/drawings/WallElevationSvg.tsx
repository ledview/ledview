import React from "react";
import type { BuildSheet } from "@/lib/hardware/build";
import type { ScreenShapeType } from "@/types/editor";
import type { LengthUnit } from "@/config/units";

export type ElevationLayer = "size" | "power" | "data";

export interface WallElevationSvgProps {
  buildSheet: BuildSheet;
  shape?: ScreenShapeType;
  layer?: ElevationLayer;
  unitSystem?: LengthUnit;
  drawingCode?: string;
  revision?: string;
  yearLabel?: string;
  showBackingWall?: boolean;
  theme?: "paper" | "dark";
  className?: string;
  svgTestId?: string;
  onSelectShape?: (s: ScreenShapeType) => void;
}

const CIRCUIT_SWATCHES = [
  { fill: "rgba(184, 80, 40, 0.16)", stroke: "#9A3D1A", label: "Diagonal 45°" },
  { fill: "rgba(37, 99, 166, 0.14)", stroke: "#1D4E89", label: "Diagonal -45°" },
  { fill: "rgba(31, 122, 63, 0.14)", stroke: "#166534", label: "Horizontal" },
  { fill: "rgba(124, 58, 173, 0.14)", stroke: "#6B21A8", label: "Vertical" },
  { fill: "rgba(161, 98, 7, 0.15)", stroke: "#854D0E", label: "Cross-hatch" },
  { fill: "rgba(15, 118, 110, 0.15)", stroke: "#115E59", label: "Dot grid" },
];

const DATA_COLORS = [
  "#9A3D1A",
  "#1D4E89",
  "#166534",
  "#6B21A8",
  "#854D0E",
  "#115E59",
];

function formatLengthValue(mm: number, unitSystem: LengthUnit): string {
  if (unitSystem === "ft-in") {
    const feet = mm / 304.8;
    return `${feet.toFixed(2)} ft`;
  }
  if (unitSystem === "m") {
    return `${(mm / 1000).toFixed(2)} m`;
  }
  return `${Math.round(mm).toLocaleString("en-US")} mm`;
}

function computeAutoScaleDenom(buildW: number, buildH: number, drawnW: number): number {
  if (drawnW <= 1) return 50;
  // ~0.264 mm SVG unit baseline scaled to intuitive standard architectural scale ratio
  const raw = Math.max(10, Math.round(buildW / (drawnW * 0.28)));
  const niceScales = [10, 20, 25, 40, 50, 75, 100, 150, 200];
  let best = niceScales[0];
  for (const s of niceScales) {
    if (Math.abs(s - raw) < Math.abs(best - raw)) best = s;
  }
  if (buildH <= 0) return 50;
  return best;
}

export function WallElevationSvg({
  buildSheet,
  shape = "flat",
  layer = "size",
  unitSystem = "mm",
  drawingCode = "LV-0001",
  revision = "A",
  yearLabel = "2026",
  showBackingWall = true,
  theme = "paper",
  className = "",
  svgTestId = "wall-elevation-svg",
}: WallElevationSvgProps) {
  const uid = drawingCode.replace(/[^a-zA-Z0-9]/g, "") || "main";
  const dark = theme === "dark";

  const colors = dark
    ? {
        bg: "#16181E",
        frame: "#2F3340",
        ink: "#F3F1EA",
        muted: "#A4A8B4",
        wallHatch: "#2B2F3A",
        accent: "#F0A03C",
        accentText: "#F0A03C",
        screenBg: "#1F222C",
        seam: "#585E6E",
        titleBg: "#1D2029",
      }
    : {
        bg: "#FFFFFF",
        frame: "#16171A",
        ink: "#16171A",
        muted: "#4A4E55",
        wallHatch: "#DEDAD0",
        accent: "#B85028",
        accentText: "#9A3D1A",
        screenBg: "#F5F2EC",
        seam: "#8E8A80",
        titleBg: "#F5F2EC",
      };

  const { size, product, pixels, power, powerMap, data, dataMap } = buildSheet;
  const cols = Math.max(1, size.cols);
  const rows = Math.max(1, size.rows);
  const buildW = Math.max(100, size.buildableWidthMm);
  const buildH = Math.max(100, size.buildableHeightMm);

  // True physical proportion scaled cleanly inside plot zone (880 x 540 viewBox)
  const plotMaxW = 540;
  const plotMaxH = 264;
  const pxScale = Math.min(plotMaxW / buildW, plotMaxH / buildH);
  const drawnW = Math.max(40, buildW * pxScale);
  const drawnH = Math.max(30, buildH * pxScale);

  const centerX = 440;
  const centerY = 250;
  const x0 = centerX - drawnW / 2;
  const y0 = centerY - drawnH / 2;
  const cellW = drawnW / cols;
  const cellH = drawnH / rows;

  const wallX = Math.max(36, x0 - 64);
  const wallY = Math.max(46, y0 - 34);
  const wallW = Math.min(808, drawnW + 128);
  const wallH = Math.min(390, drawnH + 62);
  const datumY = y0 + drawnH + 22;

  const scaleDenom = computeAutoScaleDenom(buildW, buildH, drawnW);
  const widthLabel = formatLengthValue(buildW, unitSystem);
  const heightLabel = formatLengthValue(buildH, unitSystem);
  const shapeNameMap: Record<ScreenShapeType, string> = {
    flat: "Flat wall",
    quadrilateral: "Flat wall",
    curved: "Curved wall",
    cylindrical: "Round column",
    "l-shape": "Corner (90°)",
    custom: "Custom polygon",
  };

  // Group data routing points per port chain
  const portPolylines =
    layer === "data"
      ? (() => {
          const byPort = new Map<
            number,
            { cx: number; cy: number; order: number; col: number; row: number }[]
          >();
          for (const assign of dataMap.cabinetDataMap) {
            const cx = x0 + (assign.col + 0.5) * cellW;
            const cy = y0 + (assign.row + 0.5) * cellH;
            const arr = byPort.get(assign.portIndex) ?? [];
            arr.push({ cx, cy, order: assign.chainOrder, col: assign.col, row: assign.row });
            byPort.set(assign.portIndex, arr);
          }
          return Array.from(byPort.entries()).map(([portIndex, pts]) => {
            pts.sort((a, b) => a.order - b.order);
            return {
              portIndex,
              color: DATA_COLORS[portIndex % DATA_COLORS.length],
              pts,
              pointsAttr: pts.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(" "),
            };
          });
        })()
      : [];

  // First cell index per circuit for clean circuit label badge
  const firstCircuitCell = new Map<number, string>();
  if (layer === "power") {
    for (const a of powerMap.cabinetPowerMap) {
      const key = `${a.row}-${a.col}`;
      if (!firstCircuitCell.has(a.circuitIndex)) firstCircuitCell.set(a.circuitIndex, key);
    }
  }

  return (
    <svg
      width="880"
      height="540"
      viewBox="0 0 880 540"
      fill="none"
      className={`w-full h-auto block ${className}`}
      data-testid={svgTestId}
      data-cols={cols}
      data-rows={rows}
      data-layer={layer}
      data-width-mm={Math.round(buildW)}
      data-height-mm={Math.round(buildH)}
      role="img"
      aria-label={`LED wall elevation drawing: ${widthLabel} by ${heightLabel}, ${cols} by ${rows} cabinets, ${layer} view`}
    >
      {(layer === "power" || layer === "data") && (
        <defs>
          {/* Distinct circuit hatch patterns for color-blind safe Power view */}
          {layer === "power" && (
            <>
              <pattern id={`c0-${uid}`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="8" height="8" fill={CIRCUIT_SWATCHES[0].fill} />
                <line x1="0" y1="0" x2="0" y2="8" stroke={CIRCUIT_SWATCHES[0].stroke} strokeWidth="1.1" strokeOpacity="0.48" />
              </pattern>
              <pattern id={`c1-${uid}`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
                <rect width="8" height="8" fill={CIRCUIT_SWATCHES[1].fill} />
                <line x1="0" y1="0" x2="0" y2="8" stroke={CIRCUIT_SWATCHES[1].stroke} strokeWidth="1.1" strokeOpacity="0.48" />
              </pattern>
              <pattern id={`c2-${uid}`} width="8" height="6" patternUnits="userSpaceOnUse">
                <rect width="8" height="6" fill={CIRCUIT_SWATCHES[2].fill} />
                <line x1="0" y1="3" x2="8" y2="3" stroke={CIRCUIT_SWATCHES[2].stroke} strokeWidth="1" strokeOpacity="0.45" />
              </pattern>
              <pattern id={`c3-${uid}`} width="6" height="8" patternUnits="userSpaceOnUse">
                <rect width="6" height="8" fill={CIRCUIT_SWATCHES[3].fill} />
                <line x1="3" y1="0" x2="3" y2="8" stroke={CIRCUIT_SWATCHES[3].stroke} strokeWidth="1" strokeOpacity="0.45" />
              </pattern>
              <pattern id={`c4-${uid}`} width="8" height="8" patternUnits="userSpaceOnUse">
                <rect width="8" height="8" fill={CIRCUIT_SWATCHES[4].fill} />
                <line x1="0" y1="0" x2="8" y2="8" stroke={CIRCUIT_SWATCHES[4].stroke} strokeWidth="0.9" strokeOpacity="0.42" />
                <line x1="8" y1="0" x2="0" y2="8" stroke={CIRCUIT_SWATCHES[4].stroke} strokeWidth="0.9" strokeOpacity="0.42" />
              </pattern>
              <pattern id={`c5-${uid}`} width="7" height="7" patternUnits="userSpaceOnUse">
                <rect width="7" height="7" fill={CIRCUIT_SWATCHES[5].fill} />
                <circle cx="3.5" cy="3.5" r="1.2" fill={CIRCUIT_SWATCHES[5].stroke} fillOpacity="0.55" />
              </pattern>
            </>
          )}

          {/* Data chain directional arrows */}
          {layer === "data" &&
            DATA_COLORS.map((col, idx) => (
              <marker
                key={col}
                id={`arrow-${uid}-${idx}`}
                viewBox="0 0 8 8"
                refX="6.5"
                refY="4"
                markerWidth="5.5"
                markerHeight="5.5"
                orient="auto"
              >
                <path d="M0 1 L7 4 L0 7 Z" fill={col} />
              </marker>
            ))}
        </defs>
      )}

      {/* outer engineering drawing border */}
      <rect x="0" y="0" width="880" height="540" fill={colors.bg} />
      <rect x="12" y="12" width="856" height="516" stroke={colors.frame} strokeWidth="1.2" fill="none" />

      {/* Header strip inside sheet */}
      <text x="26" y="34" fill={colors.muted} fontSize="13" fontFamily="system-ui, sans-serif" fontWeight="600">
        {`ELEVATION VIEW · ${shapeNameMap[shape].toUpperCase()} · LAYER: ${layer.toUpperCase()}`}
      </text>
      <text x="854" y="34" textAnchor="end" fill={colors.accentText} fontSize="13" fontFamily="system-ui, sans-serif" fontWeight="600">
        {`${cols}×${rows} (${size.cabinetCount} CABINETS) · ${pixels.resolutionW.toLocaleString("en-US")}×${pixels.resolutionH.toLocaleString("en-US")} PX`}
      </text>
      <line x1="12" y1="42" x2="868" y2="42" stroke={colors.wallHatch} strokeWidth="1" />

      {/* Architectural Backing Wall */}
      {showBackingWall && (
        <g>
          <rect
            x={wallX}
            y={wallY}
            width={wallW}
            height={wallH}
            fill={dark ? "#1B1E27" : "#F8F6F1"}
            stroke={colors.wallHatch}
            strokeWidth="1"
            strokeDasharray="6 4"
          />
          <line x1={Math.max(24, wallX - 28)} y1={datumY} x2={Math.min(856, wallX + wallW + 28)} y2={datumY} stroke={colors.ink} strokeWidth="1.1" />
          <text x={Math.max(28, wallX - 24)} y={datumY - 5} fill={colors.muted} fontSize="10" fontFamily="system-ui, sans-serif">
            DATUM EL ±0.000
          </text>
        </g>
      )}

      {/* Optional compact shape plan indicator in top-left corner */}
      {shape === "curved" && (
        <g transform="translate(28, 56)">
          <rect x="0" y="0" width="96" height="52" fill={colors.screenBg} stroke={colors.wallHatch} strokeWidth="1" rx="3" />
          <path d="M12 22 Q48 40 84 22" stroke={colors.accent} strokeWidth="1.8" fill="none" />
          <line x1="12" y1="22" x2="84" y2="22" stroke={colors.seam} strokeWidth="0.9" strokeDasharray="3 2" />
          <text x="48" y="45" textAnchor="middle" fill={colors.muted} fontSize="8.5" fontFamily="system-ui, sans-serif">
            PLAN · CONCAVE ARC
          </text>
        </g>
      )}
      {shape === "cylindrical" && (
        <g transform="translate(28, 56)">
          <rect x="0" y="0" width="96" height="52" fill={colors.screenBg} stroke={colors.wallHatch} strokeWidth="1" rx="3" />
          <circle cx="48" cy="21" r="13" fill="none" stroke={colors.accent} strokeWidth="1.8" />
          <line x1="35" y1="21" x2="61" y2="21" stroke={colors.muted} strokeWidth="0.8" strokeDasharray="2 2" />
          <text x="48" y="45" textAnchor="middle" fill={colors.muted} fontSize="8.5" fontFamily="system-ui, sans-serif">
            PLAN · Ø CYLINDER
          </text>
        </g>
      )}

      {/* LED Wall Screen Backing & Matrix */}
      <rect x={x0} y={y0} width={drawnW} height={drawnH} fill={colors.screenBg} />

      {/* Power Layer Circuit Shading & Labels */}
      {layer === "power" &&
        powerMap.cabinetPowerMap.map((assign) => {
          const cx = x0 + assign.col * cellW;
          const cy = y0 + assign.row * cellH;
          const patIdx = assign.circuitIndex % 6;
          const isFirst = firstCircuitCell.get(assign.circuitIndex) === `${assign.row}-${assign.col}`;
          return (
            <g key={`pwr-${assign.row}-${assign.col}`}>
              <rect x={cx} y={cy} width={cellW} height={cellH} fill={`url(#c${patIdx}-${uid})`} />
              {isFirst && cellW >= 24 && cellH >= 18 && (
                <text
                  x={cx + cellW / 2}
                  y={cy + cellH / 2 + 3.5}
                  textAnchor="middle"
                  fill={CIRCUIT_SWATCHES[patIdx].stroke}
                  fontSize={Math.min(11, Math.max(8, cellH * 0.32))}
                  fontFamily="system-ui, sans-serif"
                  fontWeight="700"
                >
                  {`C${assign.circuitIndex + 1}·${assign.phase}`}
                </text>
              )}
            </g>
          );
        })}

      {/* Cabinet Grid Seams */}
      <g>
        {Array.from({ length: cols + 1 }).map((_, c) => (
          <line
            key={`v-${c}`}
            x1={x0 + c * cellW}
            y1={y0}
            x2={x0 + c * cellW}
            y2={y0 + drawnH}
            stroke={c === 0 || c === cols ? colors.frame : colors.seam}
            strokeWidth={c === 0 || c === cols ? 1.5 : 0.75}
          />
        ))}
        {Array.from({ length: rows + 1 }).map((_, r) => (
          <line
            key={`h-${r}`}
            x1={x0}
            y1={y0 + r * cellH}
            x2={x0 + drawnW}
            y2={y0 + r * cellH}
            stroke={r === 0 || r === rows ? colors.frame : colors.seam}
            strokeWidth={r === 0 || r === rows ? 1.5 : 0.75}
          />
        ))}

        {/* Corner spine callout when L-shape */}
        {shape === "l-shape" && cols >= 2 && (
          <g>
            <line
              x1={x0 + Math.floor(cols / 2) * cellW}
              y1={y0 - 6}
              x2={x0 + Math.floor(cols / 2) * cellW}
              y2={y0 + drawnH + 6}
              stroke={colors.accent}
              strokeWidth="1.8"
            />
            <text
              x={x0 + Math.floor(cols / 2) * cellW}
              y={y0 - 10}
              textAnchor="middle"
              fill={colors.accentText}
              fontSize="9.5"
              fontFamily="system-ui, sans-serif"
              fontWeight="600"
            >
              90° SPINE
            </text>
          </g>
        )}

        {/* Size layer cabinet index labels when cells are roomy enough */}
        {layer === "size" && cols <= 16 && rows <= 10 && cellW >= 34 && cellH >= 24 && (
          <g>
            {Array.from({ length: cols }).map((_, c) => (
              <text
                key={`cl-${c}`}
                x={x0 + (c + 0.5) * cellW}
                y={y0 + 13}
                textAnchor="middle"
                fill={colors.muted}
                fontSize="8.5"
                fontFamily="system-ui, sans-serif"
              >
                {c + 1}
              </text>
            ))}
          </g>
        )}
      </g>

      {/* Data Layer Daisy-Chain Routing Lines + Directional Arrows */}
      {layer === "data" && (
        <g>
          {portPolylines.map((chain) => {
            if (chain.pts.length === 0) return null;
            const first = chain.pts[0];
            const last = chain.pts[chain.pts.length - 1];
            const colorIdx = chain.portIndex % DATA_COLORS.length;
            return (
              <g key={`chain-${chain.portIndex}`}>
                {chain.pts.length > 1 && (
                  <polyline
                    points={chain.pointsAttr}
                    stroke={chain.color}
                    strokeWidth="2"
                    fill="none"
                    markerMid={`url(#arrow-${uid}-${colorIdx})`}
                    markerEnd={`url(#arrow-${uid}-${colorIdx})`}
                  />
                )}
                {/* Port start box */}
                <rect
                  x={first.cx - 10}
                  y={first.cy - 8}
                  width="20"
                  height="16"
                  rx="2"
                  fill={chain.color}
                />
                <text
                  x={first.cx}
                  y={first.cy + 3.5}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="9"
                  fontFamily="system-ui, sans-serif"
                  fontWeight="700"
                >
                  {`P${chain.portIndex + 1}`}
                </text>
                {chain.pts.length > 1 && (
                  <circle cx={last.cx} cy={last.cy} r="3.5" fill="#FFFFFF" stroke={chain.color} strokeWidth="1.5" />
                )}
              </g>
            );
          })}
        </g>
      )}

      {/* Horizontal Width Dimension Line (Top) */}
      <g>
        <line x1={x0} y1={y0 - 20} x2={x0 + drawnW} y2={y0 - 20} stroke={colors.accent} strokeWidth="1.2" />
        <line x1={x0} y1={y0 - 28} x2={x0} y2={y0 - 4} stroke={colors.accent} strokeWidth="0.9" />
        <line x1={x0 + drawnW} y1={y0 - 28} x2={x0 + drawnW} y2={y0 - 4} stroke={colors.accent} strokeWidth="0.9" />
        <polygon points={`${x0},${y0 - 20} ${x0 + 8},${y0 - 23.5} ${x0 + 8},${y0 - 16.5}`} fill={colors.accent} />
        <polygon points={`${x0 + drawnW},${y0 - 20} ${x0 + drawnW - 8},${y0 - 23.5} ${x0 + drawnW - 8},${y0 - 16.5}`} fill={colors.accent} />
        <rect x={centerX - 76} y={y0 - 32} width="152" height="20" fill={colors.bg} />
        <text x={centerX} y={y0 - 17} textAnchor="middle" fill={colors.ink} fontSize="14" fontFamily="system-ui, sans-serif" fontWeight="700">
          {widthLabel}
        </text>
      </g>

      {/* Vertical Height Dimension Line (Right) */}
      <g>
        <line x1={x0 + drawnW + 24} y1={y0} x2={x0 + drawnW + 24} y2={y0 + drawnH} stroke={colors.accent} strokeWidth="1.2" />
        <line x1={x0 + drawnW + 6} y1={y0} x2={x0 + drawnW + 32} y2={y0} stroke={colors.accent} strokeWidth="0.9" />
        <line x1={x0 + drawnW + 6} y1={y0 + drawnH} x2={x0 + drawnW + 32} y2={y0 + drawnH} stroke={colors.accent} strokeWidth="0.9" />
        <polygon points={`${x0 + drawnW + 24},${y0} ${x0 + drawnW + 20.5},${y0 + 8} ${x0 + drawnW + 27.5},${y0 + 8}`} fill={colors.accent} />
        <polygon points={`${x0 + drawnW + 24},${y0 + drawnH} ${x0 + drawnW + 20.5},${y0 + drawnH - 8} ${x0 + drawnW + 27.5},${y0 + drawnH - 8}`} fill={colors.accent} />
        <rect x={x0 + drawnW + 31} y={centerY - 12} width="96" height="20" fill={colors.bg} />
        <text x={x0 + drawnW + 34} y={centerY + 3} fill={colors.ink} fontSize="13.5" fontFamily="system-ui, sans-serif" fontWeight="700">
          {heightLabel}
        </text>
      </g>

      {/* Layer Legend / Engineering Callout Strip above Title Block */}
      <g>
        {layer === "size" && (
          <text x="26" y="458" fill={colors.muted} fontSize="12.5" fontFamily="system-ui, sans-serif">
            {`Cabinet: ${product.cabinetMm.w} × ${product.cabinetMm.h} mm · Pitch ${product.pitchMm} mm · Aspect ${size.aspectFraction} · Area ${size.areaM2.toFixed(2)} m²`}
          </text>
        )}
        {layer === "power" && (
          <text x="26" y="458" fill={colors.muted} fontSize="12.5" fontFamily="system-ui, sans-serif">
            {`Power: Max ${power.maxKw.toFixed(2)} kW / Typ ${power.typicalKw.toFixed(2)} kW · ${powerMap.physicalCircuitsCount} circuits (${power.mainsVoltage}V ${power.circuitAmps}A) · 3-phase R ${Math.round(powerMap.threePhase.phaseLoadsWatts.R)}W / Y ${Math.round(powerMap.threePhase.phaseLoadsWatts.Y)}W / B ${Math.round(powerMap.threePhase.phaseLoadsWatts.B)}W`}
          </text>
        )}
        {layer === "data" && (
          <text x="26" y="458" fill={colors.muted} fontSize="12.5" fontFamily="system-ui, sans-serif">
            {`Data: ${dataMap.physicalPortCount} active ports · Controller: ${data.controllersCount}× ${data.controller.name} (${Math.min(
              100,
              Math.round((pixels.totalPixels / Math.max(1, data.controllersCount * data.controller.maxPixels)) * 100)
            )}% cap · ${pixels.totalPixels.toLocaleString("en-US")} px)`}
          </text>
        )}
        <text x="854" y="458" textAnchor="end" fill={colors.muted} fontSize="12" fontFamily="system-ui, sans-serif">
          {`Net ${(buildSheet.weight.netKg).toFixed(0)} kg · Total ${(buildSheet.weight.totalKg).toFixed(0)} kg`}
        </text>
      </g>

      {/* Bottom Engineering Title Block */}
      <g>
        <rect x="12" y="476" width="856" height="52" fill={colors.titleBg} stroke={colors.frame} strokeWidth="1.2" />
        <line x1="128" y1="476" x2="128" y2="528" stroke={colors.frame} strokeWidth="1" />
        <line x1="278" y1="476" x2="278" y2="528" stroke={colors.frame} strokeWidth="1" />
        <line x1="398" y1="476" x2="398" y2="528" stroke={colors.frame} strokeWidth="1" />
        <line x1="478" y1="476" x2="478" y2="528" stroke={colors.frame} strokeWidth="1" />
        <line x1="756" y1="476" x2="756" y2="528" stroke={colors.frame} strokeWidth="1" />

        <text x="26" y="497" fill={colors.muted} fontSize="9.5" fontFamily="system-ui, sans-serif">
          SYSTEM
        </text>
        <text x="26" y="515" fill={colors.ink} fontSize="12" fontFamily="system-ui, sans-serif" fontWeight="700">
          LEDVIEW
        </text>

        <text x="142" y="497" fill={colors.muted} fontSize="9.5" fontFamily="system-ui, sans-serif">
          DRAWING NO.
        </text>
        <text x="142" y="515" fill={colors.ink} fontSize="12" fontFamily="system-ui, sans-serif" fontWeight="600">
          {drawingCode}
        </text>

        <text x="292" y="497" fill={colors.muted} fontSize="9.5" fontFamily="system-ui, sans-serif">
          SCALE
        </text>
        <text x="292" y="515" fill={colors.ink} fontSize="12" fontFamily="system-ui, sans-serif" fontWeight="600">
          {`1:${scaleDenom}`}
        </text>

        <text x="412" y="497" fill={colors.muted} fontSize="9.5" fontFamily="system-ui, sans-serif">
          REV
        </text>
        <text x="412" y="515" fill={colors.ink} fontSize="12" fontFamily="system-ui, sans-serif" fontWeight="600">
          {revision}
        </text>

        <text x="492" y="497" fill={colors.muted} fontSize="9.5" fontFamily="system-ui, sans-serif">
          CABINET PRODUCT
        </text>
        <text x="492" y="515" fill={colors.ink} fontSize="11.5" fontFamily="system-ui, sans-serif" fontWeight="600">
          {product.name.slice(0, 32)}
        </text>

        <text x="770" y="497" fill={colors.muted} fontSize="9.5" fontFamily="system-ui, sans-serif">
          YEAR
        </text>
        <text x="770" y="515" fill={colors.ink} fontSize="12" fontFamily="system-ui, sans-serif" fontWeight="600">
          {yearLabel}
        </text>
      </g>
    </svg>
  );
}
