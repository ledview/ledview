"use client";

import React from "react";
import type { BuildSheet } from "@/lib/hardware/build";
import type { ScreenShapeType } from "@/types/editor";
import type { ElevationLayer } from "@/components/drawings/WallElevationSvg";

/**
 * Open, borderless architectural perspective SVG scenes rendered directly on the
 * #F5F2EC drafting-paper grid (zero raster photos, zero CSS/SVG gradients).
 */
export function ArchitecturalHeroSceneSvg({
  shape,
  drawingCode,
  label,
  layer,
  buildSheet,
}: {
  shape: ScreenShapeType;
  drawingCode: string;
  label: string;
  layer: ElevationLayer;
  buildSheet?: BuildSheet;
}) {
  const widthText = buildSheet
    ? `${buildSheet.size.buildableWidthMm.toLocaleString("en-US")} mm`
    : shape === "curved"
      ? "7,500 mm"
      : shape === "cylindrical"
        ? "Ø 1,592 mm"
        : shape === "l-shape"
          ? "8,640 mm"
          : "7,680 mm";

  const heightText = buildSheet
    ? `${buildSheet.size.buildableHeightMm.toLocaleString("en-US")} mm`
    : shape === "curved"
      ? "2,500 mm"
      : shape === "cylindrical"
        ? "3,000 mm"
        : "2,880 mm";

  const layerTag =
    layer === "power" && buildSheet
      ? `POWER · ${buildSheet.power.circuits} CIRCUITS · ${buildSheet.power.maxKw.toFixed(1)} kW`
      : layer === "data" && buildSheet
        ? `DATA · ${buildSheet.data.portsNeeded} PORTS · ${buildSheet.pixels.resolutionW}×${buildSheet.pixels.resolutionH} PX`
        : `${drawingCode} · ${label.toUpperCase()}`;

  if (shape === "curved") {
    return (
      <svg
        viewBox="0 0 1120 430"
        className="w-full h-full select-none"
        role="img"
        aria-label={`Architectural elevation: ${label}`}
        data-testid="hero-wall-elevation"
      >
        {/* Auditorium stage floor & proscenium */}
        <path d="M120 350 Q560 392 1000 350 L1050 375 Q560 420 70 375 Z" fill="#EAE5DB" stroke="#16171A" strokeWidth="1.2" />
        <path d="M160 330 Q560 368 960 330" fill="none" stroke="#8A857C" strokeWidth="1" strokeDasharray="4 4" />
        <path d="M180 72 L180 340 M940 72 L940 340 M140 72 L980 72" stroke="#16171A" strokeWidth="1.1" fill="none" />
        <path d="M220 92 L220 332 M900 92 L900 332" stroke="#B6B0A4" strokeWidth="0.9" fill="none" />

        {/* Curved LED wall */}
        <path
          d="M270 115 Q560 172 850 115 L850 288 Q560 345 270 288 Z"
          fill="#F4DDD0"
          stroke="#16171A"
          strokeWidth="1.75"
        />
        {/* Cabinet grid columns along curve */}
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => {
          const t = i / 10;
          const x = 270 + (850 - 270) * t;
          const sag = 28 * Math.sin(Math.PI * t);
          return (
            <line
              key={i}
              x1={x}
              y1={115 + sag}
              x2={x}
              y2={288 + sag}
              stroke="#9A3D1A"
              strokeWidth="0.75"
              opacity="0.65"
            />
          );
        })}
        {[0.33, 0.66].map((v, idx) => (
          <path
            key={idx}
            d={`M270 ${115 + 173 * v} Q560 ${172 + 173 * v} 850 ${115 + 173 * v}`}
            fill="none"
            stroke="#9A3D1A"
            strokeWidth="0.75"
            opacity="0.65"
          />
        ))}

        {/* Layer overlays */}
        {layer === "power" && (
          <path d="M310 150 H810 M310 215 H810 M310 275 H810" stroke="#9A3D1A" strokeWidth="2" strokeDasharray="6 4" fill="none" />
        )}
        {layer === "data" && (
          <path d="M300 140 V280 H370 V140 H440 V280 H510 V140 H580 V280 H650 V140 H720 V280 H790 V140" stroke="#16171A" strokeWidth="1.6" fill="none" />
        )}

        {/* Dimension lines & callout */}
        <path d="M270 90 Q560 145 850 90" fill="none" stroke="#9A3D1A" strokeWidth="1.2" />
        <rect x="495" y="102" width="130" height="24" rx="4" fill="#F5F2EC" />
        <text x="560" y="118" textAnchor="middle" fontSize="13" fontWeight="600" fill="#16171A" className="spec-num">{widthText}</text>

        <line x1="875" y1="115" x2="875" y2="288" stroke="#9A3D1A" strokeWidth="1.2" />
        <text x="888" y="205" fontSize="13" fontWeight="600" fill="#16171A" className="spec-num">{heightText}</text>

        <polyline points="720,108 752,66 792,66" fill="none" stroke="#16171A" strokeWidth="1" />
        <rect x="780" y="52" width="290" height="26" rx="13" fill="#FFFFFF" stroke="#DEDAD0" />
        <circle cx="796" cy="65" r="3.5" fill="#9A3D1A" />
        <text x="808" y="69" fontSize="11.5" fill="#16171A" className="spec-num">{layerTag}</text>
      </svg>
    );
  }

  if (shape === "cylindrical") {
    return (
      <svg
        viewBox="0 0 1120 430"
        className="w-full h-full select-none"
        role="img"
        aria-label={`Architectural elevation: ${label}`}
        data-testid="hero-wall-elevation"
      >
        {/* Atrium perspective lines */}
        <polygon points="150,82 970,82 900,362 220,362" fill="none" stroke="#DEDAD0" strokeWidth="1" />
        <line x1="220" y1="362" x2="900" y2="362" stroke="#16171A" strokeWidth="1.2" />
        {/* Structural concrete column top & base */}
        <path d="M485 52 L485 110 M635 52 L635 110" stroke="#16171A" strokeWidth="1.3" />
        <path d="M485 315 L485 362 M635 315 L635 362" stroke="#16171A" strokeWidth="1.3" />
        <ellipse cx="560" cy="362" rx="92" ry="18" fill="#EAE5DB" stroke="#16171A" strokeWidth="1.2" />

        {/* Cylindrical LED wrap */}
        <path
          d="M476 112 L476 312 A84 22 0 0 0 644 312 L644 112 Z"
          fill="#F4DDD0"
          stroke="#16171A"
          strokeWidth="1.75"
        />
        <ellipse cx="560" cy="112" rx="84" ry="22" fill="#F9EDE7" stroke="#16171A" strokeWidth="1.5" />
        {[-0.6, -0.2, 0.2, 0.6].map((s, i) => (
          <line key={i} x1={560 + s * 84} y1={112 + Math.sqrt(1 - s * s) * 22} x2={560 + s * 84} y2={312 + Math.sqrt(1 - s * s) * 22} stroke="#9A3D1A" strokeWidth="0.75" opacity="0.65" />
        ))}
        {[162, 212, 262].map((y, i) => (
          <path key={i} d={`M476 ${y} A84 22 0 0 0 644 ${y}`} fill="none" stroke="#9A3D1A" strokeWidth="0.75" opacity="0.65" />
        ))}

        {layer === "power" && (
          <path d="M476 155 A84 22 0 0 0 644 155 M476 235 A84 22 0 0 0 644 235" stroke="#9A3D1A" strokeWidth="2.2" strokeDasharray="6 4" fill="none" />
        )}
        {layer === "data" && (
          <path d="M500 130 V315 M540 135 V320 M580 135 V320 M620 130 V315" stroke="#16171A" strokeWidth="1.8" fill="none" />
        )}

        {/* Dimensions & Callout */}
        <line x1="476" y1="74" x2="644" y2="74" stroke="#9A3D1A" strokeWidth="1.2" />
        <text x="560" y="66" textAnchor="middle" fontSize="13" fontWeight="600" fill="#16171A" className="spec-num">{widthText}</text>
        <line x1="670" y1="112" x2="670" y2="312" stroke="#9A3D1A" strokeWidth="1.2" />
        <text x="682" y="216" fontSize="13" fontWeight="600" fill="#16171A" className="spec-num">{heightText}</text>

        <polyline points="622,126 675,68 725,68" fill="none" stroke="#16171A" strokeWidth="1" />
        <rect x="725" y="54" width="260" height="26" rx="13" fill="#FFFFFF" stroke="#DEDAD0" />
        <circle cx="741" cy="67" r="3.5" fill="#9A3D1A" />
        <text x="753" y="71" fontSize="11.5" fill="#16171A" className="spec-num">{layerTag}</text>
      </svg>
    );
  }

  if (shape === "l-shape") {
    return (
      <svg
        viewBox="0 0 1120 430"
        className="w-full h-full select-none"
        role="img"
        aria-label={`Architectural elevation: ${label}`}
        data-testid="hero-wall-elevation"
      >
        {/* 90-degree corner building mass */}
        <polygon points="260,115 560,62 560,360 260,330" fill="#EAE5DB" stroke="#16171A" strokeWidth="1.3" />
        <polygon points="560,62 860,122 860,330 560,360" fill="#F0ECE3" stroke="#16171A" strokeWidth="1.3" />
        {/* Ground storefront mullions */}
        {[320, 390, 460, 520].map((x, i) => (
          <line key={i} x1={x} y1={275} x2={x} y2={336 + i * 5} stroke="#8A857C" strokeWidth="0.9" />
        ))}
        {[610, 680, 750, 810].map((x, i) => (
          <line key={i} x1={x} y1={275} x2={x} y2={352 - i * 5} stroke="#8A857C" strokeWidth="0.9" />
        ))}

        {/* Wrapped 90° Corner LED Fascia */}
        <polygon points="310,136 560,94 560,248 310,256" fill="#F4DDD0" stroke="#16171A" strokeWidth="1.75" />
        <polygon points="560,94 810,142 810,256 560,248" fill="#EED0BF" stroke="#16171A" strokeWidth="1.75" />
        {[1, 2, 3, 4].map((i) => {
          const xL = 310 + ((560 - 310) * i) / 5;
          const yLT = 136 + ((94 - 136) * i) / 5;
          const yLB = 256 + ((248 - 256) * i) / 5;
          const xR = 560 + ((810 - 560) * i) / 5;
          const yRT = 94 + ((142 - 94) * i) / 5;
          const yRB = 248 + ((256 - 248) * i) / 5;
          return (
            <g key={i} stroke="#9A3D1A" strokeWidth="0.75" opacity="0.65">
              <line x1={xL} y1={yLT} x2={xL} y2={yLB} />
              <line x1={xR} y1={yRT} x2={xR} y2={yRB} />
            </g>
          );
        })}

        {layer === "power" && (
          <polyline points="330,175 560,145 790,180" fill="none" stroke="#9A3D1A" strokeWidth="2.2" strokeDasharray="6 4" />
        )}
        {layer === "data" && (
          <polyline points="330,220 560,200 790,225" fill="none" stroke="#16171A" strokeWidth="2" />
        )}

        {/* Dimensions & Callout */}
        <line x1="310" y1="112" x2="560" y2="70" stroke="#9A3D1A" strokeWidth="1.2" />
        <text x="425" y="78" textAnchor="middle" fontSize="13" fontWeight="600" fill="#16171A" className="spec-num">{widthText}</text>
        <line x1="830" y1="142" x2="830" y2="256" stroke="#9A3D1A" strokeWidth="1.2" />
        <text x="844" y="204" fontSize="13" fontWeight="600" fill="#16171A" className="spec-num">{heightText}</text>

        <polyline points="675,112 710,58 755,58" fill="none" stroke="#16171A" strokeWidth="1" />
        <rect x="755" y="44" width="270" height="26" rx="13" fill="#FFFFFF" stroke="#DEDAD0" />
        <circle cx="771" cy="57" r="3.5" fill="#9A3D1A" />
        <text x="783" y="61" fontSize="11.5" fill="#16171A" className="spec-num">{layerTag}</text>
      </svg>
    );
  }

  // Default: 01 Facade (Isometric modern architectural building + active 8x3 LED wall)
  return (
    <svg
      viewBox="0 0 1120 430"
      className="w-full h-full select-none"
      role="img"
      aria-label={`Architectural elevation: ${label}`}
      data-testid="hero-wall-elevation"
    >
      {/* Left glazed wing & entrance canopy */}
      <polygon points="180,145 360,72 360,342 180,322" fill="#EAE5DB" stroke="#16171A" strokeWidth="1.3" />
      <polygon points="205,152 342,96 342,258 205,270" fill="#DFDDD7" stroke="#4A4E55" strokeWidth="1" />
      {[238, 272, 308].map((x, i) => (
        <line key={i} x1={x} y1={138 - i * 13} x2={x} y2={267 - i * 4} stroke="#4A4E55" strokeWidth="0.9" />
      ))}
      <polygon points="120,275 335,256 360,264 145,284" fill="#F5F2EC" stroke="#16171A" strokeWidth="1.2" />

      {/* Main architectural facade volume */}
      <polygon points="360,72 860,124 860,340 360,342" fill="#F0ECE3" stroke="#16171A" strokeWidth="1.5" />
      {/* Ground floor glazing & columns */}
      <polygon points="360,265 860,275 860,340 360,342" fill="#E3DFD6" stroke="#16171A" strokeWidth="1.1" />
      {[420, 505, 595, 685, 775].map((x, i) => (
        <line key={i} x1={x} y1={266 + i * 1.5} x2={x} y2={341} stroke="#4A4E55" strokeWidth="1" />
      ))}
      {/* Plinth / steps */}
      <line x1="140" y1="342" x2="910" y2="342" stroke="#16171A" strokeWidth="1.3" />
      <line x1="155" y1="354" x2="885" y2="354" stroke="#8A857C" strokeWidth="0.9" />

      {/* Active 8x3 LED Wall mounted on facade */}
      <polygon
        points="402,102 740,136 740,248 402,238"
        fill="#F4DDD0"
        stroke="#16171A"
        strokeWidth="1.9"
      />
      {/* 8 cabinet columns */}
      {[1, 2, 3, 4, 5, 6, 7].map((i) => {
        const t = i / 8;
        const x = 402 + (740 - 402) * t;
        const yT = 102 + (136 - 102) * t;
        const yB = 238 + (248 - 238) * t;
        return (
          <line key={i} x1={x} y1={yT} x2={x} y2={yB} stroke="#9A3D1A" strokeWidth="0.75" opacity="0.65" />
        );
      })}
      {/* 3 cabinet rows */}
      {[1 / 3, 2 / 3].map((v, i) => (
        <line
          key={i}
          x1={402}
          y1={102 + (238 - 102) * v}
          x2={740}
          y2={136 + (248 - 136) * v}
          stroke="#9A3D1A"
          strokeWidth="0.75"
          opacity="0.65"
        />
      ))}
      {/* Subtle architectural CAD crosshairs on LED wall */}
      <line x1="538" y1="146" x2="604" y2="196" stroke="#9A3D1A" strokeWidth="0.8" opacity="0.45" />
      <line x1="604" y1="152" x2="538" y2="190" stroke="#9A3D1A" strokeWidth="0.8" opacity="0.45" />

      {/* Layer overlays (Power / Data) */}
      {layer === "power" && (
        <g stroke="#9A3D1A" strokeWidth="2.2" strokeDasharray="6 4" fill="none">
          <line x1="418" y1="128" x2="725" y2="158" />
          <line x1="418" y1="172" x2="725" y2="196" />
          <line x1="418" y1="216" x2="725" y2="230" />
        </g>
      )}
      {layer === "data" && (
        <polyline
          points="422,122 422,222 465,224 465,126 508,130 508,226 550,228 550,134 592,138 592,230 635,232 635,142 678,146 678,234 720,236 720,150"
          fill="none"
          stroke="#16171A"
          strokeWidth="1.75"
        />
      )}

      {/* Angled Dimension Arrows (7,680 mm width x 2,880 mm height) */}
      <line x1="402" y1="80" x2="740" y2="114" stroke="#9A3D1A" strokeWidth="1.2" />
      <line x1="402" y1="73" x2="402" y2="92" stroke="#16171A" strokeWidth="1" />
      <line x1="740" y1="107" x2="740" y2="126" stroke="#16171A" strokeWidth="1" />
      <text x="571" y="84" textAnchor="middle" fontSize="13" fontWeight="600" fill="#16171A" className="spec-num">
        {widthText}
      </text>

      <line x1="762" y1="136" x2="762" y2="248" stroke="#9A3D1A" strokeWidth="1.2" />
      <line x1="754" y1="136" x2="770" y2="136" stroke="#16171A" strokeWidth="1" />
      <line x1="754" y1="248" x2="770" y2="248" stroke="#16171A" strokeWidth="1" />
      <text x="776" y="196" fontSize="13" fontWeight="600" fill="#16171A" className="spec-num">
        {heightText}
      </text>

      {/* Leader Callout Pill */}
      <polyline points="645,104 680,58 725,58" fill="none" stroke="#16171A" strokeWidth="1" />
      <rect x="725" y="44" width="275" height="26" rx="13" fill="#FFFFFF" stroke="#DEDAD0" />
      <circle cx="741" cy="57" r="3.5" fill="#9A3D1A" />
      <text x="753" y="61" fontSize="11.5" fill="#16171A" className="spec-num">
        {layerTag}
      </text>
    </svg>
  );
}
