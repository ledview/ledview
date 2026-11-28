import React from "react";
import type { ScreenShapeType } from "@/types/editor";

interface ShapeDiagramSvgProps {
  shape: ScreenShapeType;
  variant?: "light" | "dark";
  compact?: boolean;
  className?: string;
}

export function ShapeDiagramSvg({
  shape,
  variant = "light",
  compact = false,
  className = "",
}: ShapeDiagramSvgProps) {
  const palette =
    variant === "dark"
      ? {
          paper: "#1B1E26",
          ink: "#F3F1EA",
          muted: "#7D8390",
          hatch: "#303543",
          accent: "#F0A03C",
          screenFill: "rgba(240, 160, 60, 0.14)",
        }
      : {
          paper: "#F5F2EC",
          ink: "#16171A",
          muted: "#6E6A60",
          hatch: "#DEDAD0",
          accent: "#B85028",
          screenFill: "rgba(184, 80, 40, 0.10)",
        };

  if (compact) {
    if (shape === "curved") {
      return (
        <svg width="38" height="24" viewBox="0 0 38 24" fill="none" className={className} aria-hidden="true">
          <path d="M4 5C12 10 26 10 34 5" stroke={palette.accent} strokeWidth="1.2" strokeDasharray="2 2" />
          <path d="M4 9C11 6.5 27 6.5 34 9V19C27 16.5 11 16.5 4 19V9Z" stroke="currentColor" strokeWidth="1.25" fill={palette.screenFill} />
          <path d="M14 7.2V17.2M24 7.2V17.2" stroke="currentColor" strokeWidth="0.9" />
        </svg>
      );
    }
    if (shape === "cylindrical") {
      return (
        <svg width="38" height="24" viewBox="0 0 38 24" fill="none" className={className} aria-hidden="true">
          <ellipse cx="19" cy="5.5" rx="9" ry="2.6" stroke="currentColor" strokeWidth="1.2" fill={palette.screenFill} />
          <path d="M10 5.5V18.5C10 20 14 21 19 21C24 21 28 20 28 18.5V5.5" stroke="currentColor" strokeWidth="1.25" />
          <line x1="19" y1="8.1" x2="19" y2="21" stroke={palette.accent} strokeWidth="1" />
        </svg>
      );
    }
    if (shape === "l-shape") {
      return (
        <svg width="38" height="24" viewBox="0 0 38 24" fill="none" className={className} aria-hidden="true">
          <path d="M4 6L19 3.5V20.5L4 18V6Z" stroke="currentColor" strokeWidth="1.2" fill={palette.screenFill} />
          <path d="M19 3.5L34 6.5V17.5L19 20.5" stroke="currentColor" strokeWidth="1.2" />
          <line x1="19" y1="3.5" x2="19" y2="20.5" stroke={palette.accent} strokeWidth="1.25" />
        </svg>
      );
    }
    if (shape === "custom") {
      return (
        <svg width="38" height="24" viewBox="0 0 38 24" fill="none" className={className} aria-hidden="true">
          <rect x="6" y="4" width="26" height="16" stroke={palette.muted} strokeWidth="0.8" strokeDasharray="2 2" />
          <polygon points="8,5 25,3.5 33,12 27,20.5 6,18" stroke="currentColor" strokeWidth="1.25" fill={palette.screenFill} />
        </svg>
      );
    }
    return (
      <svg width="38" height="24" viewBox="0 0 38 24" fill="none" className={className} aria-hidden="true">
        <rect x="4" y="4.5" width="30" height="15" stroke="currentColor" strokeWidth="1.25" fill={palette.screenFill} />
        <path d="M14 4.5V19.5M24 4.5V19.5M4 12H34" stroke="currentColor" strokeWidth="0.9" />
      </svg>
    );
  }

  return (
    <svg
      width="240"
      height="148"
      viewBox="0 0 240 148"
      fill="none"
      className={`w-full h-auto block ${className}`}
      role="img"
      aria-label={`${shape} LED wall engineering diagram`}
    >
      <rect x="0.5" y="0.5" width="239" height="147" rx="4" fill={palette.paper} stroke={palette.hatch} strokeWidth="1" />

      {shape === "flat" && (
        <g>
          <rect x="24" y="24" width="192" height="98" fill="#FFFFFF" stroke={palette.hatch} strokeWidth="1" strokeDasharray="4 3" />
          <path d="M50 14H190M50 10V36M190 10V36M202 36V108M194 36H206M194 108H206" stroke={palette.accent} strokeWidth="1" />
          <rect x="50" y="36" width="140" height="72" fill={palette.screenFill} stroke={palette.ink} strokeWidth="1.5" />
          <path d="M85 36V108M120 36V108M155 36V108M50 60H190M50 84H190" stroke={palette.ink} strokeWidth="0.9" />
          <line x1="16" y1="122" x2="224" y2="122" stroke={palette.ink} strokeWidth="1" />
          <text x="120" y="137" textAnchor="middle" fill={palette.muted} fontSize="10" fontFamily="system-ui, sans-serif">
            ELEVATION · W × H CABINETS
          </text>
        </g>
      )}

      {shape === "curved" && (
        <g>
          <circle cx="120" cy="18" r="2.2" fill={palette.accent} />
          <path d="M120 18L46 70M120 18L194 70" stroke={palette.muted} strokeWidth="0.9" strokeDasharray="3 2" />
          <line x1="46" y1="70" x2="194" y2="70" stroke={palette.hatch} strokeWidth="1" strokeDasharray="4 2" />
          <line x1="120" y1="70" x2="120" y2="92" stroke={palette.accent} strokeWidth="1.3" />
          <path d="M46 70 L70 82 L95 90 L120 92 L145 90 L170 82 L194 70" stroke={palette.ink} strokeWidth="2" fill="none" />
          <text x="86" y="48" fill={palette.ink} fontSize="10" fontFamily="system-ui, sans-serif" fontWeight="600">
            R · s (sagitta)
          </text>
          <text x="120" y="137" textAnchor="middle" fill={palette.muted} fontSize="10" fontFamily="system-ui, sans-serif">
            PLAN · CONCAVE / CONVEX ARC
          </text>
        </g>
      )}

      {shape === "cylindrical" && (
        <g>
          <circle cx="64" cy="68" r="32" fill="#FFFFFF" stroke={palette.ink} strokeWidth="1.2" />
          <path d="M36 84 A32 32 0 1 0 92 84" stroke={palette.accent} strokeWidth="2.5" fill="none" />
          <line x1="32" y1="68" x2="96" y2="68" stroke={palette.ink} strokeWidth="0.9" strokeDasharray="2 2" />
          <text x="64" y="64" textAnchor="middle" fill={palette.ink} fontSize="10" fontFamily="system-ui, sans-serif" fontWeight="600">
            Ø D
          </text>
          <ellipse cx="172" cy="40" rx="34" ry="9" fill={palette.screenFill} stroke={palette.ink} strokeWidth="1.3" />
          <path d="M138 40 V102 C138 107.5 153 111 172 111 C191 111 206 107.5 206 102 V40" fill={palette.screenFill} stroke={palette.ink} strokeWidth="1.3" />
          <path d="M154 47V109M190 47V109" stroke={palette.ink} strokeWidth="0.8" />
          <line x1="172" y1="49" x2="172" y2="111" stroke={palette.accent} strokeWidth="1.1" />
          <text x="120" y="137" textAnchor="middle" fill={palette.muted} fontSize="10" fontFamily="system-ui, sans-serif">
            360° WRAP · C = π·D
          </text>
        </g>
      )}

      {shape === "l-shape" && (
        <g>
          <path d="M52 28 V86 H112" stroke={palette.ink} strokeWidth="2.4" fill="none" />
          <polyline points="52,72 66,72 66,86" stroke={palette.accent} strokeWidth="1.2" fill="none" />
          <text x="72" y="68" fill={palette.ink} fontSize="10.5" fontFamily="system-ui, sans-serif" fontWeight="600">
            90°
          </text>
          <path d="M138 38 L180 26 V100 L138 90 V38Z" fill={palette.screenFill} stroke={palette.ink} strokeWidth="1.3" />
          <path d="M180 26 L218 42 V94 L180 100" fill={palette.screenFill} stroke={palette.ink} strokeWidth="1.3" />
          <line x1="180" y1="26" x2="180" y2="100" stroke={palette.accent} strokeWidth="1.8" />
          <text x="120" y="137" textAnchor="middle" fill={palette.muted} fontSize="10" fontFamily="system-ui, sans-serif">
            CORNER SPINE · 2 WINGS
          </text>
        </g>
      )}

      {shape === "custom" && (
        <g>
          <rect x="44" y="28" width="152" height="84" fill="#FFFFFF" stroke={palette.muted} strokeWidth="1" strokeDasharray="4 3" />
          <path d="M74 28V112M105 28V112M135 28V112M166 28V112M44 56H196M44 84H196" stroke={palette.hatch} strokeWidth="0.9" />
          <polygon points="66,30 166,28 196,62 178,112 46,108 44,58" fill={palette.screenFill} stroke={palette.ink} strokeWidth="1.6" />
          <text x="120" y="137" textAnchor="middle" fill={palette.muted} fontSize="10" fontFamily="system-ui, sans-serif">
            POLYGON CUT · MASKED GRID
          </text>
        </g>
      )}
    </svg>
  );
}
