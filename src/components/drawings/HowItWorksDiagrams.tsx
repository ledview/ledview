import React from "react";

interface HowItWorksDiagramProps {
  step: 1 | 2 | 3;
  className?: string;
}

export function HowItWorksDiagram({ step, className = "" }: HowItWorksDiagramProps) {
  return (
    <svg
      width="320"
      height="176"
      viewBox="0 0 320 176"
      fill="none"
      className={`w-full h-auto block ${className}`}
      role="img"
      aria-label={
        step === 1
          ? "Step 1 diagram: site photo or clean plan frame"
          : step === 2
          ? "Step 2 diagram: corner markers and real width dimension"
          : "Step 3 diagram: quote sheet summary and sign-off"
      }
    >
      <rect x="0.5" y="0.5" width="319" height="175" rx="4" fill="#F5F2EC" stroke="#DEDAD0" strokeWidth="1" />

      {step === 1 && (
        <g>
          <rect x="34" y="24" width="252" height="128" fill="#FAF8F4" stroke="#16171A" strokeWidth="1.2" strokeDasharray="5 3" />
          <path d="M26 38V18H46M274 18H294V38M26 138V158H46M274 158H294V138" stroke="#B85028" strokeWidth="1.5" fill="none" />
          <rect x="108" y="64" width="104" height="44" rx="2" fill="#FFFFFF" stroke="#16171A" strokeWidth="1" />
          <text x="160" y="90" textAnchor="middle" fill="#16171A" fontSize="12.5" fontFamily="system-ui, sans-serif" fontWeight="600">
            Site photo
          </text>
          <text x="160" y="136" textAnchor="middle" fill="#4A4E55" fontSize="10.5" fontFamily="system-ui, sans-serif">
            OR START WITHOUT A PHOTO
          </text>
        </g>
      )}

      {step === 2 && (
        <g>
          <rect x="34" y="22" width="252" height="114" fill="#FAF8F4" stroke="#DEDAD0" strokeWidth="1" />
          <polygon
            points="72,38 248,46 248,116 72,122"
            fill="#FFFFFF"
            stroke="#16171A"
            strokeWidth="1.5"
          />
          <path d="M116 40V120M160 42V119M204 44V117M72 80L248 81" stroke="#DEDAD0" strokeWidth="1" />
          <circle cx="72" cy="38" r="5" fill="#B85028" stroke="#16171A" strokeWidth="1" />
          <circle cx="248" cy="46" r="5" fill="#B85028" stroke="#16171A" strokeWidth="1" />
          <circle cx="248" cy="116" r="5" fill="#B85028" stroke="#16171A" strokeWidth="1" />
          <circle cx="72" cy="122" r="5" fill="#B85028" stroke="#16171A" strokeWidth="1" />
          <path d="M72 150H248M72 126V156M248 120V156" stroke="#B85028" strokeWidth="1.2" />
          <rect x="118" y="140" width="84" height="18" fill="#F5F2EC" />
          <text x="160" y="153" textAnchor="middle" fill="#16171A" fontSize="11.5" fontFamily="system-ui, sans-serif" fontWeight="600">
            6,000 mm
          </text>
        </g>
      )}

      {step === 3 && (
        <g>
          <rect x="44" y="18" width="232" height="140" rx="3" fill="#FFFFFF" stroke="#16171A" strokeWidth="1.2" />
          <line x1="58" y1="42" x2="262" y2="42" stroke="#16171A" strokeWidth="1" />
          <text x="58" y="34" fill="#16171A" fontSize="11" fontFamily="system-ui, sans-serif" fontWeight="700">
            QUOTE SHEET · BUILDABLE SPEC
          </text>
          <text x="58" y="64" fill="#4A4E55" fontSize="10.5" fontFamily="system-ui, sans-serif">
            12 × 5 cabinets · 2,400 × 1,000 px
          </text>
          <text x="58" y="88" fill="#4A4E55" fontSize="10.5" fontFamily="system-ui, sans-serif">
            Max 10.2 kW · 5 ports · 450 kg
          </text>
          <rect x="182" y="124" width="80" height="22" rx="2" fill="#EBF4ED" stroke="#1F7A3F" strokeWidth="1" />
          <text x="222" y="139" textAnchor="middle" fill="#1F7A3F" fontSize="10.5" fontFamily="system-ui, sans-serif" fontWeight="700">
            APPROVED
          </text>
        </g>
      )}
    </svg>
  );
}
