"use client";

import React from "react";
import type { BuildSheet } from "@/lib/hardware/build";
import type { ScreenShapeType } from "@/types/editor";

/**
 * Razor-sharp 4K/Retina-infinite architectural ink-and-wash SVG scenes.
 * Uses layered semi-transparent architectural washes + multi-weight ink linework +
 * crisp IBM Plex Mono dimension callouts (zero JPEG blur, zero gradients).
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
        viewBox="0 0 1160 440"
        className="w-full h-full select-none"
        role="img"
        aria-label={`Architectural elevation: ${label}`}
        data-testid="hero-wall-elevation"
      >
        {/* Auditorium ambient architectural wash */}
        <polygon points="120,38 1040,38 990,342 170,342" fill="#EAE5DB" opacity="0.55" />
        <polygon points="170,62 990,62 955,328 205,328" fill="#E3DDD2" opacity="0.7" />
        <polygon points="120,38 170,62 205,328 170,342" fill="#D8D1C4" opacity="0.55" />
        <polygon points="1040,38 990,62 955,328 990,342" fill="#D8D1C4" opacity="0.55" />

        {/* Proscenium frame & acoustic side wings */}
        <polyline points="120,342 120,38 1040,38 1040,342" fill="none" stroke="#16171A" strokeWidth="1.5" />
        <polyline points="168,334 168,62 992,62 992,334" fill="none" stroke="#16171A" strokeWidth="1.2" />
        <line x1="120" y1="38" x2="168" y2="62" stroke="#4A4E55" strokeWidth="0.9" />
        <line x1="1040" y1="38" x2="992" y2="62" stroke="#4A4E55" strokeWidth="0.9" />
        {/* Acoustic panels */}
        <polygon points="196,86 248,96 248,320 196,328" fill="#EFEAE1" stroke="#4A4E55" strokeWidth="0.9" />
        <polygon points="964,86 912,96 912,320 964,328" fill="#EFEAE1" stroke="#4A4E55" strokeWidth="0.9" />

        {/* Overhead lighting truss & fixtures */}
        <line x1="290" y1="78" x2="870" y2="78" stroke="#4A4E55" strokeWidth="1.1" />
        <line x1="300" y1="90" x2="860" y2="90" stroke="#4A4E55" strokeWidth="0.9" />
        {[340, 420, 500, 580, 660, 740, 820].map((x) => (
          <g key={x} stroke="#4A4E55" strokeWidth="0.8">
            <line x1={x} y1="78" x2={x - 14} y2="90" />
            <line x1={x} y1="78" x2={x + 14} y2="90" />
            <rect x={x - 5} y="90" width="10" height="8" fill="#16171A" opacity="0.7" />
          </g>
        ))}

        {/* Curved stage deck & stepped apron */}
        <path d="M125 328 Q580 378 1035 328 L1068 358 Q580 412 92 358 Z" fill="#EAE5DB" stroke="#16171A" strokeWidth="1.3" />
        <path d="M155 316 Q580 362 1005 316" fill="none" stroke="#8A857C" strokeWidth="0.9" strokeDasharray="4 4" />
        <path d="M260 356 Q580 390 900 356 L918 378 Q580 414 242 378 Z" fill="#E1DBD0" stroke="#4A4E55" strokeWidth="1" />
        <path d="M250 367 Q580 402 910 367" fill="none" stroke="#4A4E55" strokeWidth="0.8" />

        {/* Curved LED Wall Frame Shadow + Terracotta Watercolor Wash */}
        <path d="M268 112 Q580 168 892 112 L892 292 Q580 348 268 292 Z" fill="#232529" transform="translate(-4,4)" opacity="0.22" />
        <path d="M268 112 Q580 168 892 112 L892 292 Q580 348 268 292 Z" fill="#F3D9C8" stroke="#16171A" strokeWidth="1.75" />
        {/* Layered translucent watercolor wash patches inside LED wall */}
        <ellipse cx="410" cy="188" rx="110" ry="62" fill="#E6B296" opacity="0.32" />
        <ellipse cx="730" cy="235" rx="125" ry="54" fill="#E2A88A" opacity="0.28" />

        {/* 14x5 Cabinet Matrix + Module Sub-grids + Crosshairs */}
        {Array.from({ length: 13 }, (_, idx) => idx + 1).map((i) => {
          const t = i / 14;
          const x = 268 + 624 * t;
          const sag = 28 * Math.sin(Math.PI * t);
          return <line key={i} x1={x} y1={112 + sag} x2={x} y2={292 + sag} stroke="#9A3D1A" strokeWidth="0.7" opacity="0.65" />;
        })}
        {[0.2, 0.4, 0.6, 0.8].map((v, idx) => (
          <path
            key={idx}
            d={`M268 ${112 + 180 * v} Q580 ${168 + 180 * v} 892 ${112 + 180 * v}`}
            fill="none"
            stroke="#9A3D1A"
            strokeWidth="0.7"
            opacity="0.65"
          />
        ))}
        <circle cx="430" cy="186" r="14" fill="none" stroke="#9A3D1A" strokeWidth="0.75" opacity="0.55" />
        <circle cx="715" cy="242" r="13" fill="none" stroke="#9A3D1A" strokeWidth="0.75" opacity="0.55" />
        <line x1="556" y1="196" x2="604" y2="232" stroke="#9A3D1A" strokeWidth="0.8" opacity="0.5" />
        <line x1="604" y1="196" x2="556" y2="232" stroke="#9A3D1A" strokeWidth="0.8" opacity="0.5" />

        {/* Scale Figures */}
        <g stroke="#16171A" strokeWidth="1.05" fill="#F5F2EC">
          <circle cx="440" cy="300" r="3.6" />
          <path d="M440 304 L437 326 L432 346 M440 326 L446 346" fill="none" />
          <circle cx="705" cy="306" r="3.6" />
          <path d="M705 310 L705 330 L701 348 M705 330 L710 348" fill="none" />
        </g>

        {/* Crisp Dimension Lines & Typography */}
        <path d="M268 94 Q580 148 892 94" fill="none" stroke="#16171A" strokeWidth="0.95" />
        <rect x="520" y="103" width="120" height="21" rx="3" fill="#F5F2EC" />
        <text x="580" y="118" textAnchor="middle" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">{widthText}</text>
        <line x1="912" y1="112" x2="912" y2="292" stroke="#16171A" strokeWidth="0.95" />
        <line x1="906" y1="112" x2="918" y2="112" stroke="#16171A" strokeWidth="0.9" />
        <line x1="906" y1="292" x2="918" y2="292" stroke="#16171A" strokeWidth="0.9" />
        <text x="924" y="206" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">{heightText}</text>

        {/* Leader Callout Pill */}
        <polyline points="736,120 778,56 822,56" fill="none" stroke="#16171A" strokeWidth="0.95" />
        <rect x="822" y="43" width="268" height="26" rx="13" fill="#FFFFFF" stroke="#DEDAD0" />
        <circle cx="837" cy="56" r="3" fill="#9A3D1A" />
        <text x="849" y="60" fontSize="11" fill="#16171A" className="spec-num">{tagText}</text>
      </svg>
    );
  }

  if (shape === "cylindrical") {
    return (
      <svg
        viewBox="0 0 1160 440"
        className="w-full h-full select-none"
        role="img"
        aria-label={`Architectural elevation: ${label}`}
        data-testid="hero-wall-elevation"
      >
        {/* Atrium mezzanine & skylight architectural washes */}
        <polygon points="120,42 1040,42 975,358 185,358" fill="#ECE7DD" opacity="0.5" />
        <polygon points="185,318 975,318 1020,382 140,382" fill="#E3DDD2" opacity="0.7" />
        {/* Skylights */}
        <polygon points="210,55 495,55 470,122 250,122" fill="#DFDDD6" stroke="#4A4E55" strokeWidth="0.9" />
        <polygon points="665,55 950,55 910,122 690,122" fill="#DFDDD6" stroke="#4A4E55" strokeWidth="0.9" />
        {/* Curved mezzanine balconies */}
        <path d="M135 162 Q580 224 1025 162" fill="none" stroke="#16171A" strokeWidth="1.2" />
        <path d="M135 190 Q580 250 1025 190" fill="none" stroke="#4A4E55" strokeWidth="0.9" />
        <path d="M150 240 Q580 294 1010 240" fill="none" stroke="#16171A" strokeWidth="1.1" />
        {[220, 320, 420, 740, 840, 940].map((x) => (
          <line key={x} x1={x} y1="175" x2={x} y2="334" stroke="#8A857C" strokeWidth="0.9" />
        ))}

        {/* Floor reflection of cylindrical LED */}
        <ellipse cx="580" cy="364" rx="95" ry="20" fill="#E6B296" opacity="0.28" />
        {/* Structural concrete column core */}
        <rect x="498" y="42" width="164" height="314" fill="#E5DFD4" stroke="#16171A" strokeWidth="1.25" />
        <rect x="498" y="42" width="38" height="314" fill="#D5CEC1" opacity="0.55" />
        <ellipse cx="580" cy="356" rx="94" ry="18" fill="#DCD6CA" stroke="#16171A" strokeWidth="1.2" />

        {/* 360 Cylindrical LED Wrap */}
        <path d="M490 108 L490 308 A90 22 0 0 0 670 308 L670 108 Z" fill="#F3D9C8" stroke="#16171A" strokeWidth="1.75" />
        <ellipse cx="580" cy="108" rx="90" ry="22" fill="#F8ECE4" stroke="#16171A" strokeWidth="1.4" />
        <ellipse cx="622" cy="218" rx="38" ry="62" fill="#E2A88A" opacity="0.32" />
        {[-0.65, -0.32, 0, 0.32, 0.65].map((s, i) => (
          <line
            key={i}
            x1={580 + s * 90}
            y1={108 + Math.sqrt(1 - s * s) * 22}
            x2={580 + s * 90}
            y2={308 + Math.sqrt(1 - s * s) * 22}
            stroke="#9A3D1A"
            strokeWidth="0.7"
            opacity="0.65"
          />
        ))}
        {[158, 208, 258].map((y, i) => (
          <path key={i} d={`M490 ${y} A90 22 0 0 0 670 ${y}`} fill="none" stroke="#9A3D1A" strokeWidth="0.7" opacity="0.65" />
        ))}
        <circle cx="545" cy="184" r="11" fill="none" stroke="#9A3D1A" strokeWidth="0.7" opacity="0.5" />
        <line x1="605" y1="226" x2="635" y2="254" stroke="#9A3D1A" strokeWidth="0.75" opacity="0.5" />
        <line x1="635" y1="226" x2="605" y2="254" stroke="#9A3D1A" strokeWidth="0.75" opacity="0.5" />

        {/* Scale Figures */}
        <g stroke="#16171A" strokeWidth="1.05" fill="none">
          <circle cx="385" cy="304" r="3.4" />
          <path d="M385 308 L384 328 L379 346 M384 328 L390 346" />
          <circle cx="745" cy="308" r="3.4" />
          <path d="M745 312 L744 332 L740 348 M744 332 L749 348" />
        </g>

        <line x1="490" y1="70" x2="670" y2="70" stroke="#16171A" strokeWidth="0.95" />
        <text x="580" y="62" textAnchor="middle" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">{widthText}</text>
        <line x1="692" y1="108" x2="692" y2="308" stroke="#16171A" strokeWidth="0.95" />
        <text x="704" y="212" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">{heightText}</text>
        <polyline points="644,122 695,58 745,58" fill="none" stroke="#16171A" strokeWidth="0.95" />
        <rect x="745" y="45" width="268" height="26" rx="13" fill="#FFFFFF" stroke="#DEDAD0" />
        <circle cx="760" cy="58" r="3" fill="#9A3D1A" />
        <text x="771" y="62" fontSize="11" fill="#16171A" className="spec-num">{tagText}</text>
      </svg>
    );
  }

  if (shape === "l-shape") {
    return (
      <svg
        viewBox="0 0 1160 440"
        className="w-full h-full select-none"
        role="img"
        aria-label={`Architectural elevation: ${label}`}
        data-testid="hero-wall-elevation"
      >
        {/* Ground sidewalk & plaza shadow */}
        <polygon points="180,342 560,378 960,342 1005,362 560,404 145,362" fill="#E3DDD2" />
        {/* 90-degree corner building mass */}
        <polygon points="220,122 560,58 560,368 220,334" fill="#EAE5DB" stroke="#16171A" strokeWidth="1.4" />
        <polygon points="560,58 940,122 940,334 560,368" fill="#F2EFE8" stroke="#16171A" strokeWidth="1.4" />
        {/* Recessed ground-floor glazing & piers */}
        <polygon points="220,262 560,268 560,368 220,334" fill="#DCD8CF" stroke="#16171A" strokeWidth="1" />
        <polygon points="560,268 940,262 940,334 560,368" fill="#E2DED6" stroke="#16171A" strokeWidth="1" />
        {[280, 355, 430, 505].map((x, i) => (
          <line key={i} x1={x} y1={264} x2={x} y2={340 + i * 5} stroke="#8A857C" strokeWidth="0.9" />
        ))}
        {[620, 695, 770, 845, 905].map((x, i) => (
          <line key={i} x1={x} y1={266} x2={x} y2={360 - i * 5} stroke="#8A857C" strokeWidth="0.9" />
        ))}
        {/* Corner piers */}
        <rect x="550" y="266" width="20" height="102" fill="#EAE5DB" stroke="#16171A" strokeWidth="1.1" />
        <rect x="385" y="264" width="16" height="86" fill="#E4DFD5" stroke="#16171A" strokeWidth="1" />
        <rect x="735" y="264" width="16" height="86" fill="#EAE5DB" stroke="#16171A" strokeWidth="1" />

        {/* Wrapped 90° Corner LED Fascia */}
        <polygon points="292,138 560,92 560,248 292,256" fill="#F3D9C8" stroke="#16171A" strokeWidth="1.75" />
        <polygon points="560,92 868,142 868,256 560,248" fill="#ECC9B4" stroke="#16171A" strokeWidth="1.75" />
        <ellipse cx="440" cy="175" rx="75" ry="42" fill="#E2A88A" opacity="0.28" />
        <ellipse cx="705" cy="188" rx="85" ry="44" fill="#DF9F7F" opacity="0.26" />
        {[1, 2, 3, 4].map((i) => {
          const t = i / 5;
          const xL = 292 + (560 - 292) * t;
          const yLT = 138 + (92 - 138) * t;
          const yLB = 256 + (248 - 256) * t;
          const xR = 560 + (868 - 560) * t;
          const yRT = 92 + (142 - 92) * t;
          const yRB = 248 + (256 - 248) * t;
          return (
            <g key={i} stroke="#9A3D1A" strokeWidth="0.7" opacity="0.65">
              <line x1={xL} y1={yLT} x2={xL} y2={yLB} />
              <line x1={xR} y1={yRT} x2={xR} y2={yRB} />
            </g>
          );
        })}
        {[1 / 3, 2 / 3].map((v, i) => (
          <g key={i} stroke="#9A3D1A" strokeWidth="0.7" opacity="0.65">
            <line x1={292} y1={138 + (256 - 138) * v} x2={560} y2={92 + (248 - 92) * v} />
            <line x1={560} y1={92 + (248 - 92) * v} x2={868} y2={142 + (256 - 142) * v} />
          </g>
        ))}

        {/* Scale figures */}
        <g stroke="#16171A" strokeWidth="1.05" fill="none">
          <circle cx="655" cy="318" r="3.4" />
          <path d="M655 322 L654 342 L649 358 M654 342 L660 358" />
          <circle cx="695" cy="322" r="3.2" />
          <path d="M695 326 L694 344 L690 358 M694 344 L699 358" />
        </g>

        <line x1="292" y1="116" x2="560" y2="70" stroke="#16171A" strokeWidth="0.95" />
        <text x="415" y="82" textAnchor="middle" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">{widthText}</text>
        <line x1="888" y1="142" x2="888" y2="256" stroke="#16171A" strokeWidth="0.95" />
        <text x="902" y="204" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">{heightText}</text>
        <polyline points="696,112 732,58 776,58" fill="none" stroke="#16171A" strokeWidth="0.95" />
        <rect x="776" y="45" width="265" height="26" rx="13" fill="#FFFFFF" stroke="#DEDAD0" />
        <circle cx="791" cy="58" r="3" fill="#9A3D1A" />
        <text x="802" y="62" fontSize="11" fill="#16171A" className="spec-num">{tagText}</text>
      </svg>
    );
  }

  // 01 Facade: High-craft 2-point architectural ink-and-wash vector matching the concept
  return (
    <svg
      viewBox="0 0 1160 440"
      className="w-full h-full select-none"
      role="img"
      aria-label={`Architectural elevation: ${label}`}
      data-testid="hero-wall-elevation"
    >
      {/* Background architectural context wing */}
      <polyline points="168,142 270,126 270,348" fill="none" stroke="#C8C2B6" strokeWidth="0.9" />
      <line x1="168" y1="196" x2="270" y2="184" stroke="#C8C2B6" strokeWidth="0.8" />
      <line x1="168" y1="248" x2="270" y2="240" stroke="#C8C2B6" strokeWidth="0.8" />

      {/* Ground plaza shadow & stepped architectural podium */}
      <polygon points="155,356 970,340 1005,365 180,384" fill="#E3DDD2" opacity="0.85" />
      <polygon points="212,344 655,347 655,372 212,366" fill="#EFEAE1" stroke="#16171A" strokeWidth="0.95" />
      <line x1="212" y1="354" x2="655" y2="357" stroke="#8A857C" strokeWidth="0.8" />
      <line x1="212" y1="362" x2="655" y2="365" stroke="#8A857C" strokeWidth="0.8" />

      {/* Left Recessed Glazed Wing */}
      <polygon points="248,142 398,78 398,340 248,320" fill="#EAE5DB" stroke="#16171A" strokeWidth="1.35" />
      <polygon points="264,152 385,98 385,260 264,272" fill="#DAD6CD" stroke="#4A4E55" strokeWidth="1" />
      {/* Glass diagonal reflection sheen (flat translucent polygons) */}
      <polygon points="264,152 328,124 300,268 264,272" fill="#FFFFFF" opacity="0.22" />
      {[292, 322, 354].map((x, i) => (
        <line key={i} x1={x} y1={139 - i * 13} x2={x} y2={269 - i * 3} stroke="#4A4E55" strokeWidth="0.85" />
      ))}
      <line x1="264" y1="194" x2="385" y2="154" stroke="#4A4E55" strokeWidth="0.85" />
      <line x1="264" y1="234" x2="385" y2="206" stroke="#4A4E55" strokeWidth="0.85" />

      {/* Cantilevered Entrance Canopy + Soft Soffit Shadow */}
      <polygon points="188,274 386,260 404,268 206,284" fill="#F5F2EC" stroke="#16171A" strokeWidth="1.25" />
      <polygon points="188,274 206,284 206,291 188,281" fill="#D5CFC3" stroke="#16171A" strokeWidth="0.9" />
      <polygon points="206,284 404,268 404,275 206,291" fill="#CCC6B9" stroke="#16171A" strokeWidth="0.9" />
      <polygon points="208,291 398,275 398,302 225,304" fill="#D2CCC0" opacity="0.45" />

      {/* Main Architectural Facade Mass */}
      <polygon points="398,78 918,134 918,334 398,340" fill="#F1EDE4" stroke="#16171A" strokeWidth="1.5" />
      {/* Subtle architectural facade panel seams & parapet thickness */}
      <line x1="398" y1="88" x2="918" y2="143" stroke="#CCC6BA" strokeWidth="0.8" />
      <line x1="785" y1="120" x2="785" y2="274" stroke="#D5CFC3" strokeWidth="0.8" />
      <line x1="852" y1="127" x2="852" y2="274" stroke="#D5CFC3" strokeWidth="0.8" />
      <line x1="398" y1="205" x2="918" y2="225" stroke="#D5CFC3" strokeWidth="0.7" opacity="0.7" />

      {/* Ground-Floor Lobby Glazing & 4 Structural Piers */}
      <polygon points="398,272 918,275 918,334 398,340" fill="#DEDAD1" stroke="#16171A" strokeWidth="1.1" />
      {[425, 460, 495, 530, 575, 615, 655, 695, 735, 775, 815, 855, 890].map((x, i) => (
        <line key={i} x1={x} y1={273} x2={x} y2={338 - i * 0.3} stroke="#8A857C" strokeWidth="0.75" />
      ))}
      <line x1="398" y1="292" x2="918" y2="294" stroke="#8A857C" strokeWidth="0.8" />
      {[
        { x: 398, w: 19, yB: 345 },
        { x: 558, w: 19, yB: 343 },
        { x: 704, w: 17, yB: 340 },
        { x: 846, w: 15, yB: 337 },
      ].map((p, i) => (
        <g key={i}>
          <rect x={p.x} y={272} width={p.w} height={p.yB - 272} fill="#EAE5DB" stroke="#16171A" strokeWidth="1.15" />
          <polygon points={`${p.x},${p.yB} ${p.x + p.w},${p.yB} ${p.x + p.w - 20},${p.yB + 15} ${p.x - 20},${p.yB + 15}`} fill="#CFC9BC" opacity="0.65" />
        </g>
      ))}

      {/* Planter beds, shrubs & handrails */}
      <polygon points="432,344 532,344 522,356 422,356" fill="#E3DDD2" stroke="#4A4E55" strokeWidth="0.9" />
      <path d="M440 344 Q452 332 465 344 Q478 331 492 344 Q506 333 520 344" fill="#DCD6CA" stroke="#4A4E55" strokeWidth="0.8" />
      <polyline points="358,358 358,334 384,334 384,358" fill="none" stroke="#4A4E55" strokeWidth="0.95" />

      {/* Architectural Scale Figures */}
      <g stroke="#16171A" strokeWidth="1.05" fill="none" opacity="0.85">
        <circle cx="290" cy="314" r="3" />
        <path d="M290 317 L289 334 L285 348 M289 334 L294 348" />
        <circle cx="672" cy="316" r="3.3" />
        <path d="M672 320 L671 339 L666 356 M671 339 L677 356" />
        <circle cx="724" cy="320" r="3.1" />
        <path d="M724 323 L723 341 L719 355 M723 341 L728 355" />
      </g>

      {/* Proud-Mounted 8×3 Modular LED Screen with Frame Shadow & Watercolor Washes */}
      <polygon points="444,114 750,146 750,256 444,242" fill="#232529" transform="translate(-5,4)" opacity="0.28" />
      <polygon points="444,114 750,146 750,256 444,242" fill="#F3D9C8" stroke="#16171A" strokeWidth="1.8" />
      {/* Translucent terracotta watercolor patches inside LED matrix */}
      <ellipse cx="520" cy="162" rx="68" ry="42" fill="#E6B296" opacity="0.35" />
      <ellipse cx="675" cy="212" rx="62" ry="38" fill="#E2A88A" opacity="0.32" />

      {/* Module Sub-grid Detail inside 2 cabinets */}
      <g stroke="#9A3D1A" strokeWidth="0.45" opacity="0.48">
        {[1, 2, 3].map((s) => (
          <line key={`sg1-${s}`} x1={444 + (750 - 444) * (0.25 + s * 0.031)} y1={120 + s * 1} x2={444 + (750 - 444) * (0.25 + s * 0.031)} y2={162 + s * 1} />
        ))}
        {[1, 2, 3].map((s) => (
          <line key={`sg2-${s}`} x1={444 + (750 - 444) * (0.125 + s * 0.031)} y1={202 + s * 1} x2={444 + (750 - 444) * (0.125 + s * 0.031)} y2={244 + s * 1} />
        ))}
      </g>

      {/* 8 Cabinet Columns */}
      {[1, 2, 3, 4, 5, 6, 7].map((i) => {
        const t = i / 8;
        const x = 444 + (750 - 444) * t;
        const yT = 114 + (146 - 114) * t;
        const yB = 242 + (256 - 242) * t;
        return <line key={i} x1={x} y1={yT} x2={x} y2={yB} stroke="#9A3D1A" strokeWidth="0.8" opacity="0.72" />;
      })}
      {/* 3 Cabinet Rows */}
      {[1 / 3, 2 / 3].map((v, i) => (
        <line
          key={i}
          x1={444}
          y1={114 + (242 - 114) * v}
          x2={750}
          y2={146 + (256 - 146) * v}
          stroke="#9A3D1A"
          strokeWidth="0.8"
          opacity="0.72"
        />
      ))}

      {/* Architectural Crosshair & Registration Circles */}
      <line x1="597" y1="166" x2="635" y2="206" stroke="#9A3D1A" strokeWidth="0.8" opacity="0.58" />
      <line x1="635" y1="170" x2="597" y2="203" stroke="#9A3D1A" strokeWidth="0.8" opacity="0.58" />
      <circle cx="538" cy="144" r="11" fill="none" stroke="#9A3D1A" strokeWidth="0.75" opacity="0.52" />
      <circle cx="654" cy="230" r="10" fill="none" stroke="#9A3D1A" strokeWidth="0.75" opacity="0.52" />

      {/* Crisp Angled Dimension Line (7,680 mm) */}
      <line x1="444" y1="88" x2="750" y2="120" stroke="#16171A" strokeWidth="0.95" />
      <line x1="444" y1="81" x2="444" y2="103" stroke="#16171A" strokeWidth="0.9" />
      <line x1="750" y1="113" x2="750" y2="135" stroke="#16171A" strokeWidth="0.9" />
      <line x1="439" y1="93" x2="449" y2="83" stroke="#16171A" strokeWidth="1" />
      <line x1="745" y1="125" x2="755" y2="115" stroke="#16171A" strokeWidth="1" />
      <text x="597" y="90" textAnchor="middle" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">
        {widthText}
      </text>

      {/* Crisp Vertical Dimension Line (2,880 mm) */}
      <line x1="772" y1="146" x2="772" y2="256" stroke="#16171A" strokeWidth="0.95" />
      <line x1="765" y1="146" x2="779" y2="146" stroke="#16171A" strokeWidth="0.9" />
      <line x1="765" y1="256" x2="779" y2="256" stroke="#16171A" strokeWidth="0.9" />
      <text x="786" y="205" fontSize="12.5" fontWeight="600" fill="#16171A" className="spec-num">
        {heightText}
      </text>

      {/* Crisp Vector Leader Line & Floating Callout Pill */}
      <polyline points="660,111 694,66 746,66" fill="none" stroke="#16171A" strokeWidth="0.95" />
      <rect x="746" y="53" width="252" height="26" rx="13" fill="#FFFFFF" stroke="#DEDAD0" />
      <circle cx="761" cy="66" r="3" fill="#9A3D1A" />
      <text x="772" y="70" fontSize="11" fill="#16171A" className="spec-num">
        {tagText}
      </text>
    </svg>
  );
}
