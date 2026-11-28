import Link from "next/link";

const CALC_SECTIONS = [
  {
    title: "1. Buildable Size & Cabinet Snapping",
    formula: "cols = max(1, round(requestedWidthMm / cabinetWidthMm)), rows = max(1, round(requestedHeightMm / cabinetHeightMm))",
    explanation:
      "LED screens cannot be cut across module borders arbitrarily. Requested dimensions snap to the nearest integer columns and rows so the physical screen dimensions equal cols × cabW and rows × cabH.",
    assumption: "For custom multi-point polygons, only grid cells intersecting the polygon boundary are counted.",
  },
  {
    title: "2. Native Resolution & Pixel Grid",
    formula: "resolutionW = cols × cabinetPxW, resolutionH = rows × cabinetPxH, totalPixels = activeCabinets × cabinetPxW × cabinetPxH",
    explanation:
      "Every physical cabinet has a fixed LED diode resolution. Total megapixels equals totalPixels / 1,000,000.",
    assumption: "Cabinet pixel pitch is derived directly as cabinetWidthMm / cabinetPxW.",
  },
  {
    title: "3. Power Draw, Typical Load & Brightness Scaling",
    formula: "maxWatts = cabinets × maxWattsPerCabinet; typicalWatts = maxWatts × avgPowerFactor × clamp((operatingBrightness% / 100)^exponent, 0.1, 1.5)",
    explanation:
      "Peak load uses full-white rated wattage per cabinet. Typical load during video playback multiplies max load by the product average power factor (0.35 typical) and scales dynamically with operating brightness (exponent default 1.0, editable in Advanced).",
    assumption: "Circuit count uses circuitCapacityWatts = mainsVoltage × circuitAmps × designMargin (default 230V × 16A × 0.8 = 2,944 W). Heat load = watts × 3.412 BTU/h.",
  },
  {
    title: "4. Physical Power Runs & Three-Phase Balancing (R / Y / B)",
    formula: "imbalancePct = ((maxPhaseWatts - minPhaseWatts) / meanPhaseWatts) × 100",
    explanation:
      "Cabinets are routed into serpentine circuit runs without exceeding circuitCapacityWatts. When 3-phase balancing is enabled, circuits are distributed heaviest-first across R, Y and B phases to minimize neutral current imbalance.",
    assumption: "Assumes uniform per-cabinet power rating across the active array.",
  },
  {
    title: "5. Data Port Chains, Controllers & Receiving Cards",
    formula: "portPixelCapacity = 650,000 px/port (editable); each chain ≤ portPixelCapacity and ≤ maxCabinetsPerChain",
    explanation:
      "Cabinets are grouped row by row into port chains without splitting a single cabinet across ports. Sender/processor count picks the smallest controller covering both port count and total canvas pixels.",
    assumption: "Assumes 1 receiving card per active cabinet plus 1 receiving card per spare cabinet unless overridden.",
  },
  {
    title: "6. Spares, Power Supplies & Cable BOM Rules",
    formula: "spareCabinets = max(1, ceil(activeCabinets × sparePct / 100))",
    explanation:
      "Bill of materials includes active cabinets, spare cabinets (default 2%, minimum 1), receiving cards, cabinet power supplies, sender main Cat6 home-runs (1 per port), inter-cabinet data jumpers (activeCabinets - ports), mains power trunks (1 per circuit), and AC loop-through cables.",
    assumption: "Items not explicitly defined in your product catalog datasheet are labeled cleanly as Assumed.",
  },
  {
    title: "7. Viewing Distance Rule of Thumb",
    formula: "minMeters = pixelPitchMm; comfortableRange = [minMeters × multMin, minMeters × multMax] (default 2× to 3×)",
    explanation:
      "Closest viewing distance before discrete diodes become visible is approximately 1 metre per millimetre of pixel pitch. Comfortable broadcast/signage viewing defaults to 2×–3× pitch and can be edited in Advanced.",
    assumption: "Standard visual acuity heuristic; indoor lobbies often target finer pitch for near-field reading.",
  },
  {
    title: "8. Weight & Structural Allowance",
    formula: "netKg = activeCabinets × kgPerCabinet; totalKg = netKg × (1 + structureAllowancePct / 100)",
    explanation:
      "Net weight reflects manufacturer cabinet weight only. Total estimated mounting load adds an editable structural truss/frame allowance (default +10%).",
    assumption: "Final anchor, sub-frame and truss load ratings must be signed off by a qualified structural engineer.",
  },
  {
    title: "9. Dealer Pricing & Tax Privacy Rule",
    formula: "subtotal = screenEquipment + spares + controllers + structure% + install%; tax = subtotal × (taxRatePct / 100)",
    explanation:
      "Dealers may price per cabinet, per sq ft or per m², with editable tax rate (default 18% — confirm with your accountant). Cost and margin fields are strictly stripped before creating or serving public customer share links.",
    assumption: "Internal cost figures never leave dealer views or internal procurement spreadsheets unless explicitly included on PDFs.",
  },
] as const;

export default function HowCalculatedPage() {
  return (
    <div className="min-h-screen bg-[#F5F2EC] text-[#16171A] text-[17px] leading-[1.6]">
      <header className="border-b border-[#DEDAD0] bg-[#F5F2EC]">
        <div className="max-w-4xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="text-[18px] font-semibold tracking-[0.04em] text-[#16171A] min-h-[40px] inline-flex items-center">
            LEDVIEW
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/editor"
              className="min-h-[42px] px-4 rounded-[6px] bg-[#16171A] text-[#FFFFFF] text-[14px] font-medium inline-flex items-center"
            >
              Open editor
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-12 space-y-8">
        <div className="space-y-2">
          <p className="text-[14px] font-semibold uppercase tracking-[0.06em] text-[#9A3D1A]">
            Engineering transparency
          </p>
          <h1 className="text-[34px] font-semibold leading-[1.2] text-[#16171A]">
            How these numbers are calculated
          </h1>
          <p className="text-[17px] text-[#4A4E55] max-w-[68ch]">
            Every cabinet count, pixel total, electrical circuit, data port chain and bill-of-materials item on LedView is deterministic. Every rule-of-thumb assumption is documented below and labeled as assumed in quotes and PDFs.
          </p>
        </div>

        <div className="space-y-4">
          {CALC_SECTIONS.map((sec) => (
            <section
              key={sec.title}
              className="border border-[#DEDAD0] bg-[#FFFFFF] rounded-[6px] p-6 space-y-2.5"
            >
              <h2 className="text-[19px] font-semibold text-[#16171A]">{sec.title}</h2>
              <p className="font-mono text-[13px] bg-[#EAE5DB] text-[#16171A] px-3 py-2 rounded-[6px] border border-[#DEDAD0] overflow-x-auto">
                {sec.formula}
              </p>
              <p className="text-[16px] text-[#4A4E55]">{sec.explanation}</p>
              <p className="text-[14px] text-[#52565E]">
                <strong>Assumption:</strong> {sec.assumption}
              </p>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
