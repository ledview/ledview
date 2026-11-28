import Link from "next/link";
import type { Metadata } from "next";
import { WaitlistForm } from "@/components/home/WaitlistForm";
import { HeroElevationShowcase, type HeroPresetData } from "@/components/home/HeroElevationShowcase";
import { WallElevationSvg } from "@/components/drawings/WallElevationSvg";
import {
  LazyDocumentPreviewSlot,
  LazyHowItWorksStepSvg,
  LazyInteractiveWallSlot,
  LazyShapeDiagramSvg,
} from "@/components/home/LazyBelowFoldShowcases";
import { computeBuild } from "@/lib/hardware/build";
import { DEFAULT_CATALOG } from "@/lib/hardware/catalog";
import { PLANS, type PlanDefinition } from "@/config/plans";

function buildHeroConfig(): {
  presets: HeroPresetData[];
  initialBuildSheet: ReturnType<typeof computeBuild>;
} {
  const specs = [
    {
      id: "facade",
      label: "Facade 7.7×2.9 m",
      shape: "flat" as const,
      productId: "typical-outdoor-p4",
      widthMm: 7680,
      heightMm: 2880,
      lightingEnv: "outdoor_shade" as const,
      drawingCode: "LV-0101",
      modelQuery: "flat_wall",
    },
    {
      id: "stage",
      label: "Curved stage 7.5×2.5 m",
      shape: "curved" as const,
      productId: "typical-indoor-p195",
      widthMm: 7500,
      heightMm: 2500,
      lightingEnv: "indoor_dark" as const,
      drawingCode: "LV-0204",
      modelQuery: "curved_stage",
    },
    {
      id: "column",
      label: "Column wrap Ø 1.6 m",
      shape: "cylindrical" as const,
      productId: "typical-flexible-p125",
      widthMm: 5000,
      heightMm: 3000,
      lightingEnv: "indoor_windows" as const,
      drawingCode: "LV-0302",
      modelQuery: "column_wrap",
    },
    {
      id: "corner",
      label: "Corner 90° fascia",
      shape: "l-shape" as const,
      productId: "typical-outdoor-p6",
      widthMm: 8640,
      heightMm: 2880,
      lightingEnv: "direct_sun" as const,
      drawingCode: "LV-0401",
      modelQuery: "corner_90",
    },
  ];
  let initialBuildSheet!: ReturnType<typeof computeBuild>;
  const presets: HeroPresetData[] = specs.map((c, idx) => {
    const bs = computeBuild({
      product: DEFAULT_CATALOG.find((p) => p.id === c.productId) ?? DEFAULT_CATALOG[0],
      targetWidthMm: c.widthMm,
      targetHeightMm: c.heightMm,
      lightingEnv: c.lightingEnv,
      shape: c.shape,
    });
    if (idx === 0) initialBuildSheet = bs;
    return {
      ...c,
      summaryText: `${bs.product.name} · ${bs.size.cols}×${bs.size.rows} cab (${bs.size.cabinetCount}) · Max ${bs.power.maxKw.toFixed(1)} kW`,
    };
  });
  return { presets, initialBuildSheet };
}

export const metadata: Metadata = {
  title: "LedView — LED Screen Mockups & Buildable Quotes",
  description:
    "Place an LED screen on your customer's photo or start a clean engineering elevation. Get cabinet counts, circuits, data ports, and a shareable proposal.",
};

const QUOTE_SHEET_ROWS: [string, string, string][] = [
  [
    "Buildable size",
    "7,680 × 2,880 mm (vs 7,500 × 2,900 mm requested)",
    "Rounded strictly to whole physical cabinets.",
  ],
  [
    "Cabinet count",
    "8 cols × 3 rows = 24 cabinets",
    "Plus configurable spare stock (e.g., +2 spares = 26).",
  ],
  [
    "Native resolution",
    "1,920 × 720 px (1.38 MP)",
    "Shows content scaling note relative to standard 1080p.",
  ],
  [
    "Power load",
    "Max 15.36 kW · Typical 5.38 kW",
    "Shows breaker circuits and 3-phase R / Y / B load split.",
  ],
  [
    "Structure weight",
    "612 kg net · 673 kg with 10% frame",
    "Alerts when exceeding facade or hanging limit.",
  ],
  [
    "Controller & data",
    "1 controller · 3 active CAT6 ports",
    "Computed directly from pixels and port limit.",
  ],
  [
    "Viewing distance",
    "4.0 m minimum · 8.0–12.0 m comfortable",
    "Helps customer choose the right pitch for the room.",
  ],
  [
    "Brightness check",
    "5,000 nits vs Outdoor Shade (4,000–5,000 nits)",
    "Warns if an indoor cabinet is placed in sunlit site.",
  ],
];

const MODEL_CARDS = [
  {
    shape: "flat" as const,
    name: "Flat wall",
    query: "flat_wall",
    desc: "Rectangular facades, lobby walls, and stage backdrops snapped cleanly to cabinet pitch.",
  },
  {
    shape: "curved" as const,
    name: "Curved wall",
    query: "curved_stage",
    desc: "Concave or convex faceted arcs with mechanical lock angle checks and radius limits.",
  },
  {
    shape: "cylindrical" as const,
    name: "Round column",
    query: "column_wrap",
    desc: "Cylindrical wrap calculated from column diameter, circumference, and rigid vs flex modules.",
  },
  {
    shape: "l-shape" as const,
    name: "Corner (90°)",
    query: "corner_90",
    desc: "Two connected fascia walls meeting on an exterior or corridor right-angle spine.",
  },
  {
    shape: "custom" as const,
    name: "Custom shape",
    query: "custom_poly",
    desc: "Multi-point polygon cutouts tailored around architectural arches, stairs, or openings.",
  },
];

const FAQ_ITEMS: { q: string; a: string }[] = [
  {
    q: "Do I have to upload a photo to start?",
    a: "No. Upload your customer's building photo whenever you have one, or use LedView's interactive elevation and editor without any photo to calculate cabinet matrices, power circuits, and proposals.",
  },
  {
    q: "Does the calculator work for odd wall sizes?",
    a: "Yes. Enter any target width and height, and LedView rounds cleanly to exact buildable cabinet counts for the cabinet size you select, showing the small width and height difference clearly.",
  },
  {
    q: "How accurate are the Typical product numbers?",
    a: "Typical presets represent common generic cabinets across the industry so you can draft immediately. Before ordering hardware, replace them in My Hardware Catalog with your supplier's exact datasheet values.",
  },
  {
    q: "Are my buy prices visible on customer share links?",
    a: "No. Internal unit prices, spares cost, and tax breakdowns are stripped from every customer share link and from Customer Summary PDF exports.",
  },
  {
    q: "What devices can run the editor?",
    a: "You build mockups on a laptop or desktop browser. Your customers can open shared links, inspect specs, and approve designs on any phone or computer.",
  },
  {
    q: "Is an account required while in beta?",
    a: "No. Open the editor immediately, work on your customer's site photo or elevation drawing locally in your browser, export PDFs, or generate share links right away.",
  },
];

const BELOW_FOLD_BLOCK_STYLE = {
  contentVisibility: "auto",
  containIntrinsicSize: "0 420px",
} as const;

export default function LandingPage() {
  const { presets: heroPresets, initialBuildSheet } = buildHeroConfig();
  return (
    <div className="min-h-screen bg-[#F5F2EC] text-[#16171A] font-sans text-[17px] leading-[1.55]">
      {/* 1. Navigation */}
      <header className="border-b border-[#DEDAD0] bg-[#FFFFFF]/90 sticky top-0 z-40">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[#16171A] font-semibold tracking-tight text-[18px]"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="2" y="3" width="20" height="14" stroke="#16171A" strokeWidth="1.75" />
              <path d="M2 10H22" stroke="#B85028" strokeWidth="1.25" />
              <path d="M9 3V17" stroke="#16171A" strokeWidth="1.25" />
              <path d="M15 3V17" stroke="#16171A" strokeWidth="1.25" />
              <path d="M6 21H18" stroke="#16171A" strokeWidth="1.75" />
            </svg>
            <span>LEDVIEW</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-[15px] text-[#4A4E55]" aria-label="Main">
            <a href="#how-it-works" className="hover:text-[#16171A] transition-colors">
              How it works
            </a>
            <a href="#calculator" className="hover:text-[#16171A] transition-colors">
              Try the numbers
            </a>
            <a href="#what-you-get" className="hover:text-[#16171A] transition-colors">
              What you get
            </a>
            <a href="#pricing" className="hover:text-[#16171A] transition-colors">
              Pricing
            </a>
            <a href="#faq" className="hover:text-[#16171A] transition-colors">
              FAQ
            </a>
          </nav>

          <Link
            href="/editor"
            prefetch={false}
            className="min-h-[40px] px-4 py-2 rounded-[6px] bg-[#16171A] text-[#F5F2EC] text-[14px] font-medium inline-flex items-center hover:opacity-90 transition-opacity shrink-0"
          >
            Open the editor
          </Link>
        </div>
      </header>

      <main>
        {/* 2. Hero — strict non-overlapping CSS grid with minmax(0, 1fr) + min-w-0 columns */}
        <section className="border-b border-[#DEDAD0] py-10 sm:py-16">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-8 lg:gap-10 items-start">
            <div className="min-w-0 space-y-5">
              <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#9A3D1A]">
                LED screen mockups for dealers
              </p>
              <h1 className="text-[clamp(2rem,3.2vw,2.75rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-[#16171A] break-words">
                Show the wall they’ll approve. Quote the wall you can build.
              </h1>
              <p className="text-[18px] text-[#4A4E55] leading-[1.55]">
                Drop your customer’s site photo—or start with an architectural elevation drawing. Enter one real measurement, snap to exact cabinet counts, and send a client approval link and quote PDF.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/editor"
                  prefetch={false}
                  data-testid="hero-open-editor"
                  className="min-h-[44px] px-5 py-2.5 rounded-[6px] bg-[#16171A] text-[#F5F2EC] text-[15px] font-medium inline-flex items-center hover:opacity-90 transition-opacity"
                >
                  Open the editor
                </Link>
                <Link
                  href="/editor?mode=plan"
                  prefetch={false}
                  data-testid="hero-start-plan"
                  className="min-h-[44px] px-5 py-2.5 rounded-[6px] border border-[#16171A] bg-[#FFFFFF] text-[#16171A] text-[15px] font-medium inline-flex items-center hover:bg-[#ECE7DC] transition-colors"
                >
                  Start without a photo
                </Link>
                <a
                  href="#calculator"
                  data-testid="hero-try-numbers"
                  className="text-[14px] font-medium text-[#9A3D1A] underline underline-offset-4 hover:opacity-80"
                >
                  Try the numbers
                </a>
              </div>
              <p className="text-[13px] text-[#4A4E55]">
                Free during beta · Works in the browser · Uses your customer’s photo or no photo at all
              </p>
            </div>

            <div className="min-w-0 w-full" style={{ contain: "layout style" }}>
              <HeroElevationShowcase
                presets={heroPresets}
                initialElevation={
                  <WallElevationSvg
                    buildSheet={initialBuildSheet}
                    shape={heroPresets[0].shape}
                    layer="size"
                    drawingCode={heroPresets[0].drawingCode}
                    svgTestId="hero-wall-elevation"
                  />
                }
              />
            </div>
          </div>
        </section>

        {/* 3. Three problems dealers run into */}
        <section className="py-12 sm:py-16 border-b border-[#DEDAD0]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <h2 className="text-[26px] font-semibold tracking-[-0.015em] text-[#16171A] mb-8">
              Three things that cost you the order
            </h2>
            <div style={BELOW_FOLD_BLOCK_STYLE} className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <article className="bg-[#FFFFFF] border border-[#DEDAD0] rounded-[6px] p-6 space-y-2">
                <h3 className="text-[19px] font-semibold text-[#16171A]">
                  1. Waiting days for a concept mockup
                </h3>
                <p className="text-[15px] text-[#4A4E55]">
                  Customers decide faster when they can inspect a clear placement and specification first. Build the mockup and quote sheet on your laptop in a couple of minutes.
                </p>
              </article>

              <article className="bg-[#FFFFFF] border border-[#DEDAD0] rounded-[6px] p-6 space-y-2">
                <h3 className="text-[19px] font-semibold text-[#16171A]">
                  2. Quoting a size you cannot actually assemble
                </h3>
                <p className="text-[15px] text-[#4A4E55]">
                  Hand-drawn boxes ignore physical cabinet dimensions. LedView rounds straight to buildable columns and rows, flags locked arc angles, and keeps Indicative geometry labeled clearly.
                </p>
              </article>

              <article className="bg-[#FFFFFF] border border-[#DEDAD0] rounded-[6px] p-6 space-y-2">
                <h3 className="text-[19px] font-semibold text-[#16171A]">
                  3. Power and port surprises after sign-off
                </h3>
                <p className="text-[15px] text-[#4A4E55]">
                  Every placement updates breaker circuits, 3-phase balance, data port chains, heat load, and total weight live as you edit size or pitch.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* 4. How it works (3 technical SVG line diagrams — zero raster photos) */}
        <section id="how-it-works" className="py-12 sm:py-16 border-b border-[#DEDAD0] bg-[#FFFFFF]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-8">
              <h2 className="text-[26px] font-semibold tracking-[-0.015em] text-[#16171A] mb-2">
                How it works
              </h2>
              <p className="text-[16px] text-[#4A4E55]">
                From your customer’s site photo—or from a blank elevation drawing—to a buildable quote in three steps.
              </p>
            </div>

            <div style={BELOW_FOLD_BLOCK_STYLE} className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  step: 1 as const,
                  title: "1. Add a site photo (optional)",
                  desc: "Drop your customer’s photo or video clip—or start straight in an engineering elevation plan without any photo.",
                },
                {
                  step: 2 as const,
                  title: "2. Place the wall and set scale",
                  desc: "Pick flat, curved, round column, corner, or custom polygon. Enter a real wall width or draw a reference measurement line.",
                },
                {
                  step: 3 as const,
                  title: "3. Check the numbers and share",
                  desc: "Pick any cabinet product to verify whole-cabinet fit, circuits, ports, PDF proposal, and a view-only client approval link.",
                },
              ].map((s) => (
                <div
                  key={s.step}
                  className="border border-[#DEDAD0] bg-[#F5F2EC] rounded-[6px] overflow-hidden flex flex-col"
                >
                  <div className="p-3 bg-[#FFFFFF] border-b border-[#DEDAD0]">
                    <LazyHowItWorksStepSvg step={s.step} />
                  </div>
                  <div className="p-5 space-y-1.5">
                    <h3 className="text-[17px] font-semibold text-[#16171A]">{s.title}</h3>
                    <p className="text-[15px] text-[#4A4E55]">{s.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. What you can model — 5 architectural shape diagrams */}
        <section className="py-12 sm:py-16 border-b border-[#DEDAD0]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-8">
              <h2 className="text-[26px] font-semibold tracking-[-0.015em] text-[#16171A] mb-2">
                What you can model
              </h2>
              <p className="text-[16px] text-[#4A4E55]">
                Five LED installation geometries drawn with exact cabinet counts, corner seams, and arc depth constraints.
              </p>
            </div>

            <div style={BELOW_FOLD_BLOCK_STYLE} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {MODEL_CARDS.map((card) => (
                <div
                  key={card.shape}
                  className="bg-[#FFFFFF] border border-[#DEDAD0] rounded-[6px] overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="p-2.5 border-b border-[#DEDAD0] bg-[#F5F2EC]">
                      <LazyShapeDiagramSvg shape={card.shape} />
                    </div>
                    <div className="p-4 space-y-1.5">
                      <h3 className="text-[16px] font-semibold text-[#16171A]">{card.name}</h3>
                      <p className="text-[13px] text-[#4A4E55] leading-snug">{card.desc}</p>
                    </div>
                  </div>
                  <div className="px-4 pb-4">
                    <Link
                      href={`/editor?model=${card.query}`}
                      prefetch={false}
                      className="text-[13px] font-medium text-[#9A3D1A] underline underline-offset-4 hover:opacity-80"
                    >
                      Model {card.name.toLowerCase()} →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 6. Try the numbers — Interactive wall calculator + live elevation drawing */}
        <section className="py-12 sm:py-16 border-b border-[#DEDAD0] bg-[#FFFFFF]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-8">
              <h2 className="text-[26px] font-semibold tracking-[-0.015em] text-[#16171A] mb-2">
                Try the numbers
              </h2>
              <p className="text-[16px] text-[#4A4E55]">
                Enter width, height, and product pitch below. Watch the elevation drawing, power circuits, and data port chains update together.
              </p>
            </div>

            <div style={BELOW_FOLD_BLOCK_STYLE}>
              <LazyInteractiveWallSlot />
            </div>
          </div>
        </section>

        {/* 7. What your customer receives (Document & share portal SVG previews) */}
        <section id="what-you-get" className="py-12 sm:py-16 border-b border-[#DEDAD0]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-8">
              <h2 className="text-[26px] font-semibold tracking-[-0.015em] text-[#16171A] mb-2">
                What your customer receives
              </h2>
              <p className="text-[16px] text-[#4A4E55]">
                A view-only share link for desktop or phone and a printable proposal PDF. Internal cost rates stay excluded unless you export the Dealer quote template.
              </p>
            </div>

            <div style={BELOW_FOLD_BLOCK_STYLE}>
              <LazyDocumentPreviewSlot />
            </div>
          </div>
        </section>

        {/* 8. What is on every quote sheet */}
        <section className="py-12 sm:py-16 border-b border-[#DEDAD0] bg-[#FFFFFF]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-8">
              <h2 className="text-[26px] font-semibold tracking-[-0.015em] text-[#16171A] mb-2">
                What is on every quote sheet
              </h2>
              <p className="text-[16px] text-[#4A4E55]">
                Every field is computed directly from physical cabinet dimensions, power draw, and port limits—plus clear Indicative geometry labels when estimating curved or corner perspectives.
              </p>
            </div>

            <div style={BELOW_FOLD_BLOCK_STYLE} className="overflow-x-auto border border-[#DEDAD0] rounded-[6px] bg-[#F5F2EC]">
              <table className="w-full text-left border-collapse text-[15px]">
                <thead>
                  <tr className="border-b border-[#DEDAD0] bg-[#FFFFFF]">
                    <th className="py-3 px-4 font-semibold text-[#16171A] w-48">Field</th>
                    <th className="py-3 px-4 font-semibold text-[#16171A]">Example value</th>
                    <th className="py-3 px-4 font-semibold text-[#16171A]">Why it prevents surprises</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDAD0]">
                  {QUOTE_SHEET_ROWS.map(([field, example, note]) => (
                    <tr key={field} className="bg-[#FFFFFF]/80">
                      <td className="py-3 px-4 font-medium text-[#16171A]">{field}</td>
                      <td className="py-3 px-4 spec-num text-[#16171A]">{example}</td>
                      <td className="py-3 px-4 text-[#4A4E55]">{note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 9. Your numbers, not ours + Catalog data table */}
        <section className="py-12 sm:py-16 border-b border-[#DEDAD0]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-3xl space-y-4">
              <h2 className="text-[26px] font-semibold tracking-[-0.015em] text-[#16171A]">
                Your numbers, not ours
              </h2>
              <p className="text-[16px] text-[#4A4E55]">
                Included presets cover typical indoor, outdoor, transparent glass, and flexible modules and are clearly marked <strong className="font-semibold text-[#16171A]">Typical</strong> so you never mistake starter data for a manufacturer datasheet. Paste or edit your own supplier SKUs once—cabinet dimensions, pixel counts, nits, max watts, kg per cabinet, and cost per m² stay saved locally in your browser.
              </p>
            </div>

            <details className="overflow-x-auto border border-[#DEDAD0] rounded-[6px] bg-[#FFFFFF] group">
              <summary className="px-4 py-3.5 bg-[#F5F2EC] flex flex-wrap items-center justify-between gap-2 cursor-pointer list-none">
                <h3 className="text-[15px] font-semibold text-[#16171A]">
                  Your product data — Starter presets included
                </h3>
                <span className="text-[13px] font-medium text-[#9A3D1A]">
                  Inspect 7 starter presets (Typical) ▾
                </span>
              </summary>
              <table className="w-full text-left border-collapse text-[14px] border-t border-[#DEDAD0]">
                <thead>
                  <tr className="border-b border-[#DEDAD0] bg-[#FAF8F4] text-[#4A4E55]">
                    <th className="py-2.5 px-4 font-semibold">Product</th>
                    <th className="py-2.5 px-4 font-semibold">Cabinet (mm)</th>
                    <th className="py-2.5 px-4 font-semibold">Pitch</th>
                    <th className="py-2.5 px-4 font-semibold">Brightness</th>
                    <th className="py-2.5 px-4 font-semibold">Max W</th>
                    <th className="py-2.5 px-4 font-semibold">kg/cab</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDAD0]">
                  {DEFAULT_CATALOG.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 font-medium text-[#16171A]">{p.name}</td>
                      <td className="py-2.5 px-4 spec-num text-[#16171A]">
                        {p.cabinetMm.w} × {p.cabinetMm.h}
                      </td>
                      <td className="py-2.5 px-4 spec-num text-[#16171A]">{p.pitchMm} mm</td>
                      <td className="py-2.5 px-4 spec-num text-[#16171A]">
                        {p.nits.toLocaleString("en-US")} nits
                      </td>
                      <td className="py-2.5 px-4 spec-num text-[#16171A]">{p.maxWattsPerCabinet} W</td>
                      <td className="py-2.5 px-4 spec-num text-[#16171A]">{p.kgPerCabinet} kg</td>
                      <td className="py-2.5 px-4">
                        <span className="inline-block px-2 py-0.5 rounded-[4px] bg-[#F5F2EC] border border-[#DEDAD0] text-[12px] font-medium text-[#9A3D1A]">
                          Typical
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </div>
        </section>

        {/* 10. Pricing + Waitlist */}
        <section id="pricing" className="py-12 sm:py-16 border-b border-[#DEDAD0] bg-[#FFFFFF]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#9A3D1A]">
                Pricing
              </p>
              <h2 className="text-[28px] font-semibold tracking-[-0.015em] text-[#16171A]">
                Free while in beta
              </h2>
              <p className="text-[16px] text-[#4A4E55]">
                Every tool—flat, curved, round column, corner walls, no-photo elevation planning, quote calculator, PDF export, DXF/SVG elevation, and client share links—is available right now at no charge.
              </p>

              <div className="bg-[#F5F2EC] border border-[#DEDAD0] rounded-[6px] p-5 space-y-3">
                <h3 className="text-[16px] font-semibold text-[#16171A]">Tell me when plans launch</h3>
                <p className="text-[14px] text-[#4A4E55]">
                  Optional email notification before paid plans start. No spam, unsubscribe any time.
                </p>
                <WaitlistForm />
              </div>
            </div>

            <div style={BELOW_FOLD_BLOCK_STYLE} className="lg:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-4">
              {(Object.values(PLANS) as PlanDefinition[]).map((plan) => (
                <div
                  key={plan.id}
                  className="bg-[#F5F2EC] border border-[#DEDAD0] rounded-[6px] p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-[18px] font-semibold text-[#16171A]">{plan.name}</h3>
                      <span className="text-[13px] font-medium text-[#9A3D1A]">
                        {plan.id === "free" ? "Active now" : "Planned after beta"}
                      </span>
                    </div>
                    <p className="text-[22px] font-semibold spec-num text-[#16171A]">
                      {plan.priceMonthlyUsd != null ? `$${plan.priceMonthlyUsd}/mo` : "$0 during beta"}
                    </p>
                    <p className="text-[14px] text-[#4A4E55]">{plan.tagline}</p>
                    <ul className="space-y-1.5 text-[14px] text-[#16171A] list-disc list-inside">
                      {plan.features.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 11. FAQ */}
        <section id="faq" className="py-12 sm:py-16 border-b border-[#DEDAD0]">
          <div className="max-w-[900px] mx-auto px-4 sm:px-6">
            <h2 className="text-[26px] font-semibold tracking-[-0.015em] text-[#16171A] mb-8">
              Frequently asked questions
            </h2>
            <div style={BELOW_FOLD_BLOCK_STYLE} className="divide-y divide-[#DEDAD0] border-y border-[#DEDAD0] bg-[#FFFFFF]">
              {FAQ_ITEMS.map((item) => (
                <details key={item.q} className="group p-5">
                  <summary className="list-none flex items-center justify-between gap-4 cursor-pointer font-semibold text-[17px] text-[#16171A]">
                    <span>{item.q}</span>
                    <span className="text-[#9A3D1A] text-[20px] leading-none group-open:rotate-45 transition-transform">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-[15px] text-[#4A4E55]">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 12. Closing CTA */}
        <section className="py-14 sm:py-20 bg-[#16171A] text-[#F5F2EC]">
          <div className="max-w-[900px] mx-auto px-4 sm:px-6 text-center space-y-5">
            <h2 className="text-[30px] sm:text-[36px] font-semibold tracking-[-0.015em]">
              Make your next mockup one you can build.
            </h2>
            <p className="text-[17px] text-[#DEDAD0] max-w-xl mx-auto">
              Upload your customer’s site photo or start from a clean elevation drawing, snap to exact cabinet matrices, and hand your client a share link they can approve on any phone.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                href="/editor"
                prefetch={false}
                className="min-h-[44px] px-6 py-2.5 rounded-[6px] bg-[#F5F2EC] text-[#16171A] text-[15px] font-medium inline-flex items-center hover:opacity-90"
              >
                Open the editor
              </Link>
              <Link
                href="/editor?mode=plan"
                prefetch={false}
                className="min-h-[44px] px-6 py-2.5 rounded-[6px] border border-[#DEDAD0] text-[#F5F2EC] text-[15px] font-medium inline-flex items-center hover:bg-white/10"
              >
                Start without a photo
              </Link>
              <Link
                href="/share/demo"
                prefetch={false}
                className="min-h-[44px] px-6 py-2.5 rounded-[6px] border border-[#DEDAD0] text-[#F5F2EC] text-[15px] font-medium inline-flex items-center hover:bg-white/10"
              >
                Open demo share view
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#F5F2EC] border-t border-[#DEDAD0] py-8 text-[14px] text-[#4A4E55]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
          <span>LedView — Built for LED display dealers and integrators.</span>
          <div className="flex items-center gap-6">
            <Link href="/terms" className="hover:text-[#16171A]">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-[#16171A]">
              Privacy
            </Link>
            <Link href="/contact" className="hover:text-[#16171A]">
              Contact
            </Link>
            <span>Build on a laptop. Customers can open shared links on any phone.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
