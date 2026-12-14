import Link from "next/link";
import type { Metadata } from "next";
import { WaitlistForm } from "@/components/home/WaitlistForm";
import { LedViewShell } from "@/components/home/LedViewShell";
import { Accordion, CountUp, Reveal, ScrollProgress } from "@/components/home/LvMotion";
import { HeroElevationShowcase, type HeroPresetData } from "@/components/home/HeroElevationShowcase";
import { WallElevationSvg } from "@/components/drawings/WallElevationSvg";
import {
  LazyDocumentPreviewSlot,
  LazyHowItWorksStepSvg,
  LazyInteractiveWallSlot,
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

const QUOTE_SHEET_ROWS: { field: string; example: React.ReactNode; note: string }[] = [
  {
    field: "Buildable size",
    example: (
      <>
        <CountUp value={7680} /> × <CountUp value={2880} /> mm (vs 7,500 × 2,900 mm requested)
      </>
    ),
    note: "Rounded strictly to whole physical cabinets.",
  },
  {
    field: "Cabinet count",
    example: (
      <>
        8 cols × 3 rows = <CountUp value={24} /> cabinets
      </>
    ),
    note: "Plus configurable spare stock (e.g., +2 spares = 26).",
  },
  {
    field: "Native resolution",
    example: (
      <>
        <CountUp value={1920} /> × <CountUp value={720} /> px (<CountUp value={1.38} decimals={2} /> MP)
      </>
    ),
    note: "Shows content scaling note relative to standard 1080p.",
  },
  {
    field: "Power load",
    example: (
      <>
        Max <CountUp value={15.36} decimals={2} /> kW · Typical <CountUp value={5.38} decimals={2} /> kW
      </>
    ),
    note: "Shows breaker circuits and 3-phase R / Y / B load split.",
  },
  {
    field: "Structure weight",
    example: (
      <>
        <CountUp value={612} /> kg net · <CountUp value={673} /> kg with 10% frame
      </>
    ),
    note: "Alerts when exceeding facade or hanging limit.",
  },
  {
    field: "Controller & data",
    example: (
      <>
        <CountUp value={1} /> controller · <CountUp value={3} /> active CAT6 ports
      </>
    ),
    note: "Computed directly from pixels and port limit.",
  },
  {
    field: "Viewing distance",
    example: (
      <>
        <CountUp value={4.0} decimals={1} /> m minimum · 8.0–12.0 m comfortable
      </>
    ),
    note: "Helps customer choose the right pitch for the room.",
  },
  {
    field: "Brightness check",
    example: (
      <>
        <CountUp value={5000} /> nits vs Outdoor Shade (4,000–5,000 nits)
      </>
    ),
    note: "Warns if an indoor cabinet is placed in sunlit site.",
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
    <>
      <ScrollProgress />
      <LedViewShell editorHref="/editor">
      <div className="min-h-screen bg-[#F5F2EC] text-[#16171A] font-sans text-[17px] leading-[1.55]">
        <main>
        {/* 2. Unslopped Full-Bleed Architectural Hero + Interactive Scene Switcher */}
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

        {/* 1. How it works — Hairline-divided 3-column architectural workflow */}
        <section id="how-it-works" className="border-b border-[#DEDAD0] bg-[#FFFFFF]">
          <div className="max-w-[1260px] mx-auto border-x border-[#E2DDD3]/90 px-4 sm:px-8 py-14 sm:py-20">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-[#DEDAD0]">
              <div className="space-y-1.5">
                <Reveal as="span" className="block text-[12px] spec-num text-[#9A3D1A]">01 / WORKFLOW</Reveal>
                <Reveal as="h2" delay={1} className="font-serif text-[clamp(1.85rem,2.6vw,2.35rem)] font-normal tracking-[-0.015em] leading-[1.15] text-[#16171A]">
                  How it works
                </Reveal>
              </div>
              <Reveal delay={2} className="text-[15px] text-[#4A4E55] max-w-md" as="p">
                From your customer’s site photo—or from a blank elevation drawing—to a buildable quote in three steps.
              </Reveal>
            </div>

            <div style={BELOW_FOLD_BLOCK_STYLE} className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#DEDAD0] border-b border-[#DEDAD0]">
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
              ].map((s, i) => (
                <div key={s.step} className="py-6 md:px-6 first:md:pl-0 last:md:pr-0 flex flex-col justify-between gap-4">
                  <Reveal variant="clip" delay={i} className="bg-[#F5F2EC]/60 border border-[#DEDAD0] p-3">
                    <LazyHowItWorksStepSvg step={s.step} />
                  </Reveal>
                  <div className="space-y-1.5">
                    <h3 className="text-[17px] font-semibold text-[#16171A]">{s.title}</h3>
                    <p className="text-[15px] text-[#4A4E55]">{s.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 2. Try the numbers — Interactive wall calculator + live elevation drawing */}
        <section id="calculator" className="py-12 sm:py-16 border-b border-[#DEDAD0] bg-[#FFFFFF]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-8 space-y-1.5">
              <Reveal as="span" className="block text-[12px] spec-num text-[#9A3D1A]">02 / CALCULATOR</Reveal>
              <Reveal as="h2" delay={1} className="font-serif text-[clamp(1.85rem,2.6vw,2.35rem)] font-normal tracking-[-0.015em] leading-[1.15] text-[#16171A]">
                Try the numbers
              </Reveal>
              <Reveal as="p" delay={2} className="text-[16px] text-[#4A4E55]">
                Enter width, height, and product pitch below. Watch the elevation drawing, power circuits, and data port chains update together.
              </Reveal>
            </div>

            <div style={BELOW_FOLD_BLOCK_STYLE}>
              <LazyInteractiveWallSlot />
            </div>
          </div>
        </section>

        {/* 3. What your customer receives + collapsible sample quote sheet */}
        <section id="what-you-get" className="py-12 sm:py-16 border-b border-[#DEDAD0]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl space-y-1.5">
              <Reveal as="span" className="block text-[12px] spec-num text-[#9A3D1A]">03 / DELIVERABLE</Reveal>
              <Reveal as="h2" delay={1} className="font-serif text-[clamp(1.85rem,2.6vw,2.35rem)] font-normal tracking-[-0.015em] leading-[1.15] text-[#16171A]">
                What your customer receives
              </Reveal>
              <Reveal as="p" delay={2} className="text-[16px] text-[#4A4E55]">
                A view-only share link for desktop or phone and a printable proposal PDF. Internal cost rates stay excluded unless you export the Dealer quote template.
              </Reveal>
            </div>

            <div style={BELOW_FOLD_BLOCK_STYLE}>
              <LazyDocumentPreviewSlot />
            </div>

            <details className="overflow-x-auto border border-[#DEDAD0] rounded-[6px] bg-[#FFFFFF] group">
              <summary className="px-4 py-3.5 bg-[#F5F2EC] flex flex-wrap items-center justify-between gap-2 cursor-pointer list-none">
                <span className="text-[15px] font-semibold text-[#16171A]">
                  What is computed on every quote sheet
                </span>
                <span className="text-[13px] font-medium text-[#9A3D1A]">
                  Inspect 8 buildable fields ▾
                </span>
              </summary>
              <table className="w-full text-left border-collapse text-[15px] border-t border-[#DEDAD0]">
                <thead>
                  <tr className="border-b border-[#DEDAD0] bg-[#FAF8F4]">
                    <th className="py-3 px-4 font-semibold text-[#16171A] w-48">Field</th>
                    <th className="py-3 px-4 font-semibold text-[#16171A]">Example value</th>
                    <th className="py-3 px-4 font-semibold text-[#16171A]">Why it prevents surprises</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDAD0]">
                  {QUOTE_SHEET_ROWS.map((row) => (
                    <tr key={row.field} className="lv-row bg-[#FFFFFF]/80">
                      <td className="py-3 px-4 font-medium text-[#16171A]">{row.field}</td>
                      <td className="py-3 px-4 spec-num text-[#16171A]">{row.example}</td>
                      <td className="py-3 px-4 text-[#4A4E55]">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </div>
        </section>

        {/* 4. Pricing + Waitlist */}
        <section id="pricing" className="py-12 sm:py-16 border-b border-[#DEDAD0] bg-[#FFFFFF]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <Reveal as="span" className="block text-[12px] spec-num text-[#9A3D1A]">04 / PRICING</Reveal>
              <Reveal as="h2" delay={1} className="font-serif text-[clamp(1.85rem,2.6vw,2.35rem)] font-normal tracking-[-0.015em] leading-[1.15] text-[#16171A]">
                Free while in beta
              </Reveal>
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

            <div style={BELOW_FOLD_BLOCK_STYLE} className="lg:col-span-7 grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#DEDAD0] border border-[#DEDAD0] bg-[#F5F2EC]">
              {(Object.values(PLANS) as PlanDefinition[]).map((plan) => (
                <div
                  key={plan.id}
                  className="p-6 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-[18px] font-semibold text-[#16171A]">{plan.name}</h3>
                      <span className="text-[12px] spec-num text-[#9A3D1A]">
                        {plan.id === "free" ? "ACTIVE NOW" : "PLANNED"}
                      </span>
                    </div>
                    <p className="text-[24px] font-semibold spec-num text-[#16171A]">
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

        {/* 5. FAQ — Sticky Editorial Split */}
        <section id="faq" className="border-b border-[#DEDAD0]">
          <div className="max-w-[1260px] mx-auto border-x border-[#E2DDD3]/90 px-4 sm:px-8 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-2">
              <Reveal as="span" className="block text-[12px] spec-num text-[#9A3D1A]">05 / QUESTIONS</Reveal>
              <Reveal as="h2" delay={1} className="font-serif text-[clamp(1.85rem,2.6vw,2.35rem)] font-normal tracking-[-0.015em] leading-[1.15] text-[#16171A]">
                Frequently asked questions
              </Reveal>
            </div>
            <div style={BELOW_FOLD_BLOCK_STYLE} className="lg:col-span-7 text-[17px] font-semibold text-[#16171A]">
              {FAQ_ITEMS.map((item) => (
                <Accordion key={item.q} q={item.q}>
                  <p className="pb-5 text-[15px] font-normal text-[#4A4E55] leading-[1.55]">{item.a}</p>
                </Accordion>
              ))}
            </div>
          </div>
        </section>

        {/* 6. Closing CTA */}
        <section className="py-14 sm:py-20 bg-[#16171A] text-[#F5F2EC]">
          <div className="max-w-[900px] mx-auto px-4 sm:px-6 text-center space-y-5">
            <Reveal as="h2" className="font-serif text-[clamp(2rem,3vw,2.75rem)] font-normal tracking-[-0.02em] leading-[1.12]">
              Make your next mockup one you can build.
            </Reveal>
            <Reveal as="p" delay={1} className="text-[17px] text-[#DEDAD0] max-w-xl mx-auto">
              Upload your customer’s site photo or start from a clean elevation drawing, snap to exact cabinet matrices, and hand your client a share link they can approve on any phone.
            </Reveal>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                href="/editor"
                prefetch={false}
                className="lv-btn min-h-[44px] px-6 py-2.5 rounded-[6px] bg-[#F5F2EC] text-[#16171A] text-[15px] font-medium inline-flex items-center gap-1.5 hover:opacity-90"
              >
                <span>Open the editor</span>
                <span className="lv-arrow" aria-hidden="true">→</span>
              </Link>
              <Link
                href="/share/demo"
                prefetch={false}
                className="lv-btn min-h-[44px] px-6 py-2.5 rounded-[6px] border border-[#DEDAD0] text-[#F5F2EC] text-[15px] font-medium inline-flex items-center hover:bg-white/10"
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
            <Link href="/terms" className="lv-link-u hover:text-[#16171A]">
              Terms
            </Link>
            <Link href="/privacy" className="lv-link-u hover:text-[#16171A]">
              Privacy
            </Link>
            <Link href="/contact" className="lv-link-u hover:text-[#16171A]">
              Contact
            </Link>
            <span>Build on a laptop. Customers can open shared links on any phone.</span>
          </div>
        </div>
      </footer>
      </div>
    </LedViewShell>
    </>
  );
}
