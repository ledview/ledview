"use client";

import React from "react";
import type { BuildSheet } from "@/lib/hardware/build";
import type { ScreenShapeType } from "@/types/editor";

/**
 * High-craft 2-point architectural perspective SVG scenes rendered directly on
 * the #F5F2EC drafting-paper grid (zero raster photos, zero CSS/SVG gradients).
 */
export function ArchitecturalHeroSceneSvg({
  shape,
  drawingCode,
  label,
  buildSheet,
}: {
  shape: ScreenShapeType;
  drawingCode: string;
  label: string;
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

  const tagText = `${drawingCode} · ${label.toUpperCase()}`;

  if (shape === "curved") {
    return (
      <svg
        viewBox="0 0 1160 450"
        className="w-full h-full select-none"
        role="img"
        aria-label={`Architectural elevation: ${label}`}
        data-testid="hero-wall-elevation"
      >
        {/* Auditorium back walls & proscenium */}
        <polygon points="160,55 1000,55 960,340 200,340" fill="#ECE7DD" stroke="#16171A" strokeWidth="1.2" />
        <line x1="230" y1="68" x2="230" y2="335" stroke="#B4AEA2" strokeWidth="0.9" />
        <line x1="930" y1="68" x2="930" y2="335" stroke="#B4AEA2" strokeWidth="0.9" />
        {/* Stage deck & apron */}
        <path d="M120 335 Q580 385 1040 335 L1075 368 Q580 422 85 368 Z" fill="#E3DDD2" stroke="#16171A" strokeWidth="1.3" />
        <path d="M150 322 Q580 368 1010 322" fill="none" stroke="#8A857C" strokeWidth="1" strokeDasharray="4 4" />
        {/* Stage steps */}
        <path d="M460 368 Q580 378 700 368 L715 390 Q580 400 445 390 Z" fill="#F5F2EC" stroke="#16171A" strokeWidth="1" />

        {/* Curved LED Wall with dark cabinet frame */}
        <path
          d="M275 112 Q580 172 885 112 L885 288 Q580 348 275 288 Z"
          fill="#26282D"
          transform="translate(5,4)"
          opacity="0.22"
        />
        <path
          d="M275 112 Q580 172 885 112 L885 288 Q580 348 275 288 Z"
          fill="#F2D7C6"
          stroke="#16171A"
          strokeWidth="1.8"
        />
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => {
          const t = i / 12;
          const x = 275 + 610 * t;
          const sag = 30 * Math.sin(Math.PI * t);
          return <line key={i} x1={x} y1={112 + sag} x2={x} y2={288 + sag} stroke="#9A3D1A" strokeWidth="0.7" opacity="0.65" />;
        })}
        {[0.25, 0.5, 0.75].map((v, idx) => (
          <path
            key={idx}
            d={`M275 ${112 + 176 * v} Q580 ${172 + 176 * v} 885 ${112 + 176 * v}`}
            fill="none"
            stroke="#9A3D1A"
            strokeWidth="0.7"
            opacity="0.65"
          />
        ))}
        {/* Architectural scale figure */}
        <g stroke="#16171A" strokeWidth="1.1" fill="none" opacity="0.75">
          <circle cx="340" cy="316" r="3.5" />
          <path d="M340 320 L338 342 M340 342 L334 360 M340 342 L346 360" />
        </g>

        {/* Dimensions & Callout */}
        <path d="M275 88 Q580 146 885 88" fill="none" stroke="#16171A" strokeWidth="1" />
        <rect x="520" y="98" width="120" height="22" rx="4" fill="#F5F2EC" />
        <text x="580" y="114" textAnchor="middle" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">{widthText}</text>
        <line x1="908" y1="112" x2="908" y2="288" stroke="#16171A" strokeWidth="1" />
        <text x="920" y="204" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">{heightText}</text>
        <polyline points="742,108 776,58 820,58" fill="none" stroke="#16171A" strokeWidth="1" />
        <rect x="820" y="45" width="265" height="26" rx="13" fill="#FFFFFF" stroke="#DEDAD0" />
        <circle cx="835" cy="58" r="3" fill="#9A3D1A" />
        <text x="846" y="62" fontSize="11" fill="#16171A" className="spec-num">{tagText}</text>
      </svg>
    );
  }

  if (shape === "cylindrical") {
    return (
      <svg
        viewBox="0 0 1160 450"
        className="w-full h-full select-none"
        role="img"
        aria-label={`Architectural elevation: ${label}`}
        data-testid="hero-wall-elevation"
      >
        {/* Atrium mezzanine & colonnade */}
        <polygon points="150,76 1010,76 920,356 240,356" fill="#ECE7DD" stroke="#16171A" strokeWidth="1.2" />
        <line x1="205" y1="185" x2="955" y2="185" stroke="#8A857C" strokeWidth="1" />
        <line x1="240" y1="356" x2="920" y2="356" stroke="#16171A" strokeWidth="1.3" />
        {[290, 390, 770, 870].map((x, i) => (
          <line key={i} x1={x} y1={85} x2={x} y2={356} stroke="#B4AEA2" strokeWidth="1" />
        ))}

        {/* Structural column core */}
        <rect x="498" y="42" width="164" height="314" fill="#E3DDD2" stroke="#16171A" strokeWidth="1.2" />
        <ellipse cx="580" cy="356" rx="94" ry="18" fill="#DCD6CA" stroke="#16171A" strokeWidth="1.2" />

        {/* Cylindrical LED wrap */}
        <path
          d="M492 108 L492 308 A88 22 0 0 0 668 308 L668 108 Z"
          fill="#F2D7C6"
          stroke="#16171A"
          strokeWidth="1.8"
        />
        <ellipse cx="580" cy="108" rx="88" ry="22" fill="#F8EAE1" stroke="#16171A" strokeWidth="1.5" />
        {[-0.65, -0.32, 0, 0.32, 0.65].map((s, i) => (
          <line
            key={i}
            x1={580 + s * 88}
            y1={108 + Math.sqrt(1 - s * s) * 22}
            x2={580 + s * 88}
            y2={308 + Math.sqrt(1 - s * s) * 22}
            stroke="#9A3D1A"
            strokeWidth="0.7"
            opacity="0.65"
          />
        ))}
        {[158, 208, 258].map((y, i) => (
          <path key={i} d={`M492 ${y} A88 22 0 0 0 668 ${y}`} fill="none" stroke="#9A3D1A" strokeWidth="0.7" opacity="0.65" />
        ))}
        {/* Scale figure */}
        <g stroke="#16171A" strokeWidth="1.1" fill="none" opacity="0.75">
          <circle cx="725" cy="316" r="3.5" />
          <path d="M725 320 L724 342 M725 342 L720 356 M725 342 L731 356" />
        </g>

        <line x1="492" y1="70" x2="668" y2="70" stroke="#16171A" strokeWidth="1" />
        <text x="580" y="62" textAnchor="middle" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">{widthText}</text>
        <line x1="690" y1="108" x2="690" y2="308" stroke="#16171A" strokeWidth="1" />
        <text x="702" y="212" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">{heightText}</text>
        <polyline points="642,122 695,58 745,58" fill="none" stroke="#16171A" strokeWidth="1" />
        <rect x="745" y="45" width="265" height="26" rx="13" fill="#FFFFFF" stroke="#DEDAD0" />
        <circle cx="760" cy="58" r="3" fill="#9A3D1A" />
        <text x="771" y="62" fontSize="11" fill="#16171A" className="spec-num">{tagText}</text>
      </svg>
    );
  }

  if (shape === "l-shape") {
    return (
      <svg
        viewBox="0 0 1160 450"
        className="w-full h-full select-none"
        role="img"
        aria-label={`Architectural elevation: ${label}`}
        data-testid="hero-wall-elevation"
      >
        {/* Ground shadow */}
        <polygon points="240,335 580,368 920,335 950,350 580,388 210,350" fill="#E3DDD2" />
        {/* 90-degree corner architectural mass */}
        <polygon points="260,115 580,58 580,368 260,335" fill="#ECE7DD" stroke="#16171A" strokeWidth="1.4" />
        <polygon points="580,58 900,115 900,335 580,368" fill="#F2EFE8" stroke="#16171A" strokeWidth="1.4" />
        {/* Ground storefront mullions */}
        {[310, 380, 450, 520].map((x, i) => (
          <line key={i} x1={x} y1={270} x2={x} y2={340 + i * 5} stroke="#8A857C" strokeWidth="0.9" />
        ))}
        {[640, 710, 780, 850].map((x, i) => (
          <line key={i} x1={x} y1={270} x2={x} y2={358 - i * 5} stroke="#8A857C" strokeWidth="0.9" />
        ))}

        {/* Wrapped 90° Corner LED Fascia */}
        <polygon points="318,136 580,92 580,248 318,256" fill="#F2D7C6" stroke="#16171A" strokeWidth="1.8" />
        <polygon points="580,92 842,136 842,256 580,248" fill="#EBC6B0" stroke="#16171A" strokeWidth="1.8" />
        {[1, 2, 3, 4].map((i) => {
          const t = i / 5;
          const xL = 318 + (580 - 318) * t;
          const yLT = 136 + (92 - 136) * t;
          const yLB = 256 + (248 - 256) * t;
          const xR = 580 + (842 - 580) * t;
          const yRT = 92 + (136 - 92) * t;
          const yRB = 248 + (256 - 248) * t;
          return (
            <g key={i} stroke="#9A3D1A" strokeWidth="0.7" opacity="0.65">
              <line x1={xL} y1={yLT} x2={xL} y2={yLB} />
              <line x1={xR} y1={yRT} x2={xR} y2={yRB} />
            </g>
          );
        })}

        <line x1="318" y1="114" x2="580" y2="70" stroke="#16171A" strokeWidth="1" />
        <text x="440" y="80" textAnchor="middle" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">{widthText}</text>
        <line x1="862" y1="136" x2="862" y2="256" stroke="#16171A" strokeWidth="1" />
        <text x="876" y="200" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">{heightText}</text>
        <polyline points="690,108 725,58 770,58" fill="none" stroke="#16171A" strokeWidth="1" />
        <rect x="770" y="45" width="265" height="26" rx="13" fill="#FFFFFF" stroke="#DEDAD0" />
        <circle cx="785" cy="58" r="3" fill="#9A3D1A" />
        <text x="796" y="62" fontSize="11" fill="#16171A" className="spec-num">{tagText}</text>
      </svg>
    );
  }

  // 01 Facade: Detailed 2-point architectural building perspective matching the concept image
  return (
    <svg
      viewBox="0 0 1160 450"
      className="w-full h-full select-none"
      role="img"
      aria-label={`Architectural elevation: ${label}`}
      data-testid="hero-wall-elevation"
    >
      {/* Subtle architectural background wing lines */}
      <polyline points="175,135 280,122 280,355" fill="none" stroke="#CCC6BA" strokeWidth="0.9" />
      <line x1="175" y1="188" x2="280" y2="178" stroke="#CCC6BA" strokeWidth="0.8" />
      <line x1="175" y1="242" x2="280" y2="236" stroke="#CCC6BA" strokeWidth="0.8" />

      {/* Ground plaza shadow & stepped podium */}
      <polygon points="180,355 960,342 985,362 195,382" fill="#E4DFD5" />
      <polygon points="220,345 640,348 640,374 220,368" fill="#EFEBE2" stroke="#16171A" strokeWidth="0.9" />
      <line x1="220" y1="356" x2="640" y2="358" stroke="#8A857C" strokeWidth="0.8" />
      <line x1="220" y1="364" x2="640" y2="366" stroke="#8A857C" strokeWidth="0.8" />

      {/* Left Recessed Glazed Wing */}
      <polygon points="260,142 405,82 405,342 260,322" fill="#EAE5DB" stroke="#16171A" strokeWidth="1.3" />
      {/* Curtain wall frame & mullions */}
      <polygon points="274,152 392,102 392,262 274,274" fill="#DCD9D1" stroke="#4A4E55" strokeWidth="1" />
      {[302, 332, 362].map((x, i) => (
        <line key={i} x1={x} y1={140 - i * 12} x2={x} y2={271 - i * 3} stroke="#4A4E55" strokeWidth="0.85" />
      ))}
      <line x1="274" y1="194" x2="392" y2="156" stroke="#4A4E55" strokeWidth="0.85" />
      <line x1="274" y1="234" x2="392" y2="208" stroke="#4A4E55" strokeWidth="0.85" />

      {/* Cantilevered Entrance Canopy */}
      <polygon points="200,276 392,262 410,270 218,286" fill="#F5F2EC" stroke="#16171A" strokeWidth="1.2" />
      <polygon points="200,276 218,286 218,292 200,282" fill="#D8D2C6" stroke="#16171A" strokeWidth="0.9" />
      <polygon points="218,286 410,270 410,276 218,292" fill="#CFC9BC" stroke="#16171A" strokeWidth="0.9" />

      {/* Main Architectural Facade Volume */}
      <polygon points="405,82 910,136 910,335 405,342" fill="#F1EDE4" stroke="#16171A" strokeWidth="1.5" />
      {/* Parapet thickness & subtle facade panel joints */}
      <line x1="405" y1="92" x2="910" y2="145" stroke="#CCC6BA" strokeWidth="0.8" />
      <line x1="785" y1="123" x2="785" y2="275" stroke="#D5CFC3" strokeWidth="0.8" />
      <line x1="848" y1="130" x2="848" y2="275" stroke="#D5CFC3" strokeWidth="0.8" />

      {/* Ground-Floor Lobby Glazing & 4 Structural Piers */}
      <polygon points="405,274 910,276 910,335 405,342" fill="#DFDBD2" stroke="#16171A" strokeWidth="1.1" />
      {[430, 465, 500, 535, 575, 615, 655, 695, 735, 775, 815, 855].map((x, i) => (
        <line key={i} x1={x} y1={275} x2={x} y2={339 - i * 0.3} stroke="#8A857C" strokeWidth="0.75" />
      ))}
      <line x1="405" y1="294" x2="910" y2="296" stroke="#8A857C" strokeWidth="0.8" />
      {/* 4 Sturdy Square Piers */}
      {[
        { x: 405, w: 18, yB: 346 },
        { x: 560, w: 18, yB: 344 },
        { x: 702, w: 17, yB: 341 },
        { x: 842, w: 15, yB: 338 },
      ].map((p, i) => (
        <g key={i}>
          <rect x={p.x} y={274} width={p.w} height={p.yB - 274} fill="#EAE5DB" stroke="#16171A" strokeWidth="1.1" />
          <polygon points={`${p.x},${p.yB} ${p.x + p.w},${p.yB} ${p.x + p.w - 18},${p.yB + 14} ${p.x - 18},${p.yB + 14}`} fill="#D2CCC0" opacity="0.6" />
        </g>
      ))}

      {/* Planter beds & handrails */}
      <polygon points="435,346 535,346 525,356 425,356" fill="#E3DDD2" stroke="#4A4E55" strokeWidth="0.9" />
      <polygon points="365,334 388,334 388,358 365,358" fill="none" stroke="#4A4E55" strokeWidth="0.9" />

      {/* Architectural Scale Figures */}
      <g stroke="#4A4E55" strokeWidth="1" fill="none">
        <circle cx="295" cy="316" r="3" />
        <path d="M295 319 L294 336 M295 336 L290 350 M295 336 L299 350" />
        <circle cx="670" cy="318" r="3.2" />
        <path d="M670 322 L669 340 M670 340 L664 356 M670 340 L675 356" />
        <circle cx="722" cy="322" r="3" />
        <path d="M722 325 L721 342 M722 342 L717 356 M722 342 L727 356" />
      </g>

      {/* Proud-Mounted 8×3 Modular LED Screen with Frame Shadow */}
      <polygon points="448,116 746,148 746,258 448,244" fill="#2A2C30" transform="translate(-5,4)" />
      <polygon points="448,116 746,148 746,258 448,244" fill="#F1D5C3" stroke="#16171A" strokeWidth="1.75" />

      {/* Highlighted Module Sub-grid Texture inside 2 cabinets */}
      <g stroke="#9A3D1A" strokeWidth="0.45" opacity="0.45">
        {[1, 2, 3].map((s) => (
          <line key={`sg1-${s}`} x1={448 + (746 - 448) * (0.25 + s * 0.031)} y1={116 + s * 1} x2={448 + (746 - 448) * (0.25 + s * 0.031)} y2={160 + s * 1} />
        ))}
        {[1, 2, 3].map((s) => (
          <line key={`sg2-${s}`} x1={448 + (746 - 448) * (0.125 + s * 0.031)} y1={202 + s * 1} x2={448 + (746 - 448) * (0.125 + s * 0.031)} y2={246 + s * 1} />
        ))}
      </g>

      {/* 8 Cabinet Columns */}
      {[1, 2, 3, 4, 5, 6, 7].map((i) => {
        const t = i / 8;
        const x = 448 + (746 - 448) * t;
        const yT = 116 + (148 - 116) * t;
        const yB = 244 + (258 - 244) * t;
        return <line key={i} x1={x} y1={yT} x2={x} y2={yB} stroke="#9A3D1A" strokeWidth="0.8" opacity="0.7" />;
      })}
      {/* 3 Cabinet Rows */}
      {[1 / 3, 2 / 3].map((v, i) => (
        <line
          key={i}
          x1={448}
          y1={116 + (244 - 116) * v}
          x2={746}
          y2={148 + (258 - 148) * v}
          stroke="#9A3D1A"
          strokeWidth="0.8"
          opacity="0.7"
        />
      ))}

      {/* Architectural Crosshair & Registration Circles on LED Matrix */}
      <line x1="597" y1="168" x2="634" y2="208" stroke="#9A3D1A" strokeWidth="0.8" opacity="0.55" />
      <line x1="634" y1="172" x2="597" y2="205" stroke="#9A3D1A" strokeWidth="0.8" opacity="0.55" />
      <circle cx="542" cy="146" r="11" fill="none" stroke="#9A3D1A" strokeWidth="0.75" opacity="0.5" />
      <circle cx="652" cy="232" r="10" fill="none" stroke="#9A3D1A" strokeWidth="0.75" opacity="0.5" />

      {/* Angled Dimension Line (7,680 mm) */}
      <line x1="448" y1="90" x2="746" y2="122" stroke="#16171A" strokeWidth="0.95" />
      <line x1="448" y1="83" x2="448" y2="105" stroke="#16171A" strokeWidth="0.9" />
      <line x1="746" y1="115" x2="746" y2="137" stroke="#16171A" strokeWidth="0.9" />
      <line x1="443" y1="95" x2="453" y2="85" stroke="#16171A" strokeWidth="1" />
      <line x1="741" y1="127" x2="751" y2="117" stroke="#16171A" strokeWidth="1" />
      <text x="597" y="92" textAnchor="middle" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">
        {widthText}
      </text>

      {/* Vertical Dimension Line (2,880 mm) */}
      <line x1="768" y1="148" x2="768" y2="258" stroke="#16171A" strokeWidth="0.95" />
      <line x1="761" y1="148" x2="775" y2="148" stroke="#16171A" strokeWidth="0.9" />
      <line x1="761" y1="258" x2="775" y2="258" stroke="#16171A" strokeWidth="0.9" />
      <text x="782" y="207" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">
        {heightText}
      </text>

      {/* Leader Line & Floating Callout Pill */}
      <polyline points="660,113 692,68 745,68" fill="none" stroke="#16171A" strokeWidth="0.95" />
      <rect x="745" y="55" width="248" height="26" rx="13" fill="#FFFFFF" stroke="#DEDAD0" />
      <circle cx="760" cy="68" r="3" fill="#9A3D1A" />
      <text x="771" y="72" fontSize="11" fill="#16171A" className="spec-num">
        {tagText}
      </text>
    </svg>
  );
}
