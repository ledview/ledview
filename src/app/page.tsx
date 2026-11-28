"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, MoveHorizontal } from "lucide-react";

interface CarouselMockup {
  id: string;
  title: string;
  model: string;
  beforeImg: string;
  afterImg: string;
  specLine: string;
}

const CAROUSEL_MOCKUPS: CarouselMockup[] = [
  {
    id: "auditorium",
    title: "Auditorium Curved Wall",
    model: "curved_stage",
    beforeImg: "/showcase/webp/showcase_07.webp",
    afterImg: "/showcase/webp/showcase_01.webp",
    specLine: "12 × 12 cabinets · 7,200 × 4,050 mm · 7,680 × 4,320 px",
  },
  {
    id: "lobby-column",
    title: "Hotel Lobby Column",
    model: "column_wrap",
    beforeImg: "/showcase/webp/showcase_05.webp",
    afterImg: "/showcase/webp/showcase_02.webp",
    specLine: "8 × 7 cabinets · 2,560 × 1,120 mm · 2,048 × 896 px",
  },
  {
    id: "retail-corner",
    title: "Retail 90° Corner",
    model: "corner_90",
    beforeImg: "/showcase/webp/showcase_12.webp",
    afterImg: "/showcase/webp/showcase_03.webp",
    specLine: "14 × 5 cabinets · 7,000 × 2,500 mm · 3,584 × 1,280 px",
  },
  {
    id: "stadium",
    title: "Stadium Perimeter Ribbon",
    model: "curved_stage",
    beforeImg: "/showcase/webp/showcase_08.webp",
    afterImg: "/showcase/webp/showcase_06.webp",
    specLine: "16 × 1 cabinets · 15,360 × 960 mm · 2,560 × 160 px",
  },
  {
    id: "control-room",
    title: "Control Room Video Wall",
    model: "flat_wall",
    beforeImg: "/showcase/webp/showcase_10.webp",
    afterImg: "/showcase/webp/showcase_11.webp",
    specLine: "12 × 6 cabinets · 7,200 × 2,025 mm · 7,680 × 2,160 px",
  },
  {
    id: "museum-cave",
    title: "Three-Wall Exhibition Room",
    model: "multi_screen",
    beforeImg: "/showcase/webp/showcase_04.webp",
    afterImg: "/showcase/webp/showcase_09.webp",
    specLine: "24 × 5 cabinets · 12,000 × 2,500 mm · 4,800 × 1,000 px",
  },
];

function BeforeAfterCard({
  item,
  lazy,
}: {
  item: CarouselMockup;
  lazy?: boolean;
}) {
  const [splitPct, setSplitPct] = useState(62);

  return (
    <article className="w-[340px] sm:w-[440px] shrink-0 border border-[var(--line)] bg-[var(--surface)] rounded-[6px] overflow-hidden">
      <div className="relative w-full aspect-[3/2] bg-[var(--ink)] overflow-hidden select-none">
        {/* After image */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.afterImg}
          alt={`${item.title} after LED wall installation`}
          width={1200}
          height={800}
          loading={lazy ? "lazy" : "eager"}
          decoding="async"
          fetchPriority={lazy ? "auto" : "high"}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />
        {/* Before image clipped */}
        <div
          className="absolute inset-0 overflow-hidden pointer-events-none"
          style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.beforeImg}
            alt={`${item.title} before installation`}
            width={1200}
            height={800}
            loading={lazy ? "lazy" : "eager"}
            decoding="async"
            className="w-full h-full object-cover"
          />
        </div>

        {/* Vertical divider */}
        <div
          className="absolute top-0 bottom-0 w-px bg-[var(--surface)] pointer-events-none"
          style={{ left: `${splitPct}%` }}
        >
          <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 size-8 rounded-[6px] bg-[var(--ink)] text-[var(--surface)] border border-[var(--surface)] flex items-center justify-center">
            <MoveHorizontal className="size-4" strokeWidth={1.5} />
          </div>
        </div>

        <span className="absolute top-2.5 left-2.5 bg-[var(--ink)] text-[var(--surface)] text-[12px] font-medium uppercase px-2 py-0.5 rounded-[6px]">
          Before
        </span>
        <span className="absolute top-2.5 right-2.5 bg-[var(--accent)] text-[var(--accent-ink)] text-[12px] font-medium uppercase px-2 py-0.5 rounded-[6px]">
          After
        </span>

        <input
          type="range"
          min={5}
          max={95}
          value={splitPct}
          onChange={(e) => setSplitPct(Number(e.target.value))}
          aria-label={`Compare before and after for ${item.title}`}
          className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
        />
      </div>

      <div className="p-4 flex items-center justify-between gap-4 border-t border-[var(--line)]">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-[var(--ink)] truncate">
            {item.title}
          </h3>
          <p className="spec-num text-[13px] text-[var(--ink-2)] mt-0.5 truncate">
            {item.specLine}
          </p>
        </div>
        <Link
          href={`/editor?model=${item.model}`}
          prefetch={false}
          className="shrink-0 min-h-[40px] inline-flex items-center px-3 rounded-[6px] border border-[var(--line)] text-[13px] font-medium text-[var(--accent)] hover:bg-[var(--paper)]"
        >
          Open
        </Link>
      </div>
    </article>
  );
}

export default function Home() {
  const carouselRef = useRef<HTMLDivElement | null>(null);

  const scrollCarousel = (dir: -1 | 1) => {
    if (!carouselRef.current) return;
    carouselRef.current.scrollBy({
      left: dir * 464,
      behavior: "smooth",
    });
  };

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] font-sans text-[17px]">

      {/* Top Navigation */}
      <header className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between border-b border-[var(--line)]">
        <div className="flex items-baseline gap-3">
          <span className="text-lg font-semibold tracking-tight text-[var(--ink)]">
            LEDVIEW
          </span>
          <span className="text-[13px] text-[var(--ink-2)]">
            Dealer Quote Studio
          </span>
        </div>

        <nav className="flex items-center gap-4 text-[14px] font-medium text-[var(--ink)]">
          <a
            href="#workflow"
            className="hidden sm:inline-flex items-center min-h-[40px] px-2 hover:text-[var(--accent)]"
          >
            Workflow
          </a>
          <a
            href="#specs"
            className="hidden sm:inline-flex items-center min-h-[40px] px-2 hover:text-[var(--accent)]"
          >
            Build Sheet
          </a>
          <a
            href="#faq"
            className="hidden sm:inline-flex items-center min-h-[40px] px-2 hover:text-[var(--accent)]"
          >
            FAQ
          </a>
          <Link
            href="/editor"
            prefetch={false}
            className="inline-flex items-center min-h-[40px] px-4 rounded-[6px] bg-[var(--ink)] text-[var(--paper)] font-semibold hover:opacity-90 transition-colors duration-150"
          >
            Open the editor
          </Link>
        </nav>
      </header>

      <main>
        {/* 1. Hero + Horizontal Drag Carousel */}
        <section className="max-w-6xl mx-auto px-6 pt-12 pb-16">
          <div className="mb-8">
            <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-[var(--ink)] max-w-[34ch]">
              The mockup is also the buildable quote.
            </h1>
            <p className="text-[17px] text-[var(--ink-2)] mt-4 max-w-[62ch] leading-relaxed">
              Draw an LED screen on your customer&apos;s building photo. Get the size, cabinets, power and a quote.
            </p>

            <div className="flex flex-wrap items-center gap-3 mt-6">
              <Link
                href="/editor?sample=auditorium"
                prefetch={false}
                className="min-h-[40px] px-5 py-2.5 rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] text-[15px] font-medium hover:opacity-90 transition-colors duration-150 inline-flex items-center gap-2"
              >
                <span>Try with a sample photo</span>
                <ArrowRight className="size-4" strokeWidth={1.5} />
              </Link>
              <Link
                href="/editor"
                prefetch={false}
                className="min-h-[40px] px-5 py-2.5 rounded-[6px] border border-[var(--ink)] bg-[var(--surface)] text-[var(--ink)] text-[15px] font-medium hover:bg-[var(--paper)] transition-colors duration-150 inline-flex items-center"
              >
                Open the editor
              </Link>
            </div>
          </div>

          {/* Carousel Controls + Horizontal Drag Strip */}
          <div className="flex items-center justify-between mb-3">
            <span className="text-[13px] font-medium uppercase tracking-wider text-[var(--ink-2)]">
              Drag sliders to compare before and after
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => scrollCarousel(-1)}
                aria-label="Scroll examples left"
                className="min-h-[40px] min-w-[40px] p-2 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--paper)] text-[var(--ink)] transition-colors duration-150 flex items-center justify-center"
              >
                <ChevronLeft className="size-4" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={() => scrollCarousel(1)}
                aria-label="Scroll examples right"
                className="min-h-[40px] min-w-[40px] p-2 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--paper)] text-[var(--ink)] transition-colors duration-150 flex items-center justify-center"
              >
                <ChevronRight className="size-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>

          <div
            ref={carouselRef}
            className="flex gap-6 overflow-x-auto pb-4 scroll-smooth"
          >
            {CAROUSEL_MOCKUPS.map((item, idx) => (
              <BeforeAfterCard key={item.id} item={item} lazy={idx > 0} />
            ))}
          </div>
        </section>

        {/* 2. Photo to quote in three steps */}
        <section id="workflow" className="border-t border-[var(--line)] bg-[var(--surface)] py-16">
          <div className="max-w-6xl mx-auto px-6">
            <h2 className="text-2xl font-semibold text-[var(--ink)] mb-8">
              Photo to quote in three steps
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  num: "01",
                  title: "Upload a photo or use ours",
                  desc: "Drop a photo or looping video of the building wall, lobby column, or stage.",
                  img: "/samples/auditorium-stage.webp",
                  alt: "Step 1: Site photo uploaded to LedView",
                },
                {
                  num: "02",
                  title: "Draw the screen and set its size",
                  desc: "Drag the four corners onto the wall and calibrate mm scale from a door or known width.",
                  img: "/samples/brown-facade.webp",
                  alt: "Step 2: Screen perspective and physical scale set",
                },
                {
                  num: "03",
                  title: "Pick a product, read the quote sheet, send the link",
                  desc: "See whole cabinets, resolution, power, weight, and send a view-only preview or A4 PDF.",
                  img: "/samples/ksfe-corner.webp",
                  alt: "Step 3: Buildable specification and proposal",
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="border border-[var(--line)] bg-[var(--paper)] rounded-[6px] overflow-hidden flex flex-col"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={step.img}
                    alt={step.alt}
                    width={420}
                    height={280}
                    loading="lazy"
                    className="w-full aspect-video object-cover border-b border-[var(--line)]"
                  />
                  <div className="p-5">
                    <span className="text-[13px] font-semibold text-[var(--accent)]">
                      STEP {step.num}
                    </span>
                    <h3 className="text-[17px] font-semibold text-[var(--ink)] mt-1">
                      {step.title}
                    </h3>
                    <p className="text-[15px] text-[var(--ink-2)] mt-2 leading-relaxed max-w-[62ch]">
                      {step.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. What you get on every project */}
        <section id="specs" className="border-t border-[var(--line)] py-16">
          <div className="max-w-6xl mx-auto px-6">
            <h2 className="text-2xl font-semibold text-[var(--ink)] mb-2">
              What you get on every project
            </h2>
            <p className="text-[16px] text-[var(--ink-2)] mb-8 max-w-[62ch]">
              Every screen drawn in LedView calculates buildable hardware numbers from your product catalog.
            </p>

            <div className="border border-[var(--line)] bg-[var(--surface)] rounded-[6px] overflow-x-auto">
              <table className="spec-table w-full text-left border-collapse text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--line)] bg-[var(--paper)] text-[13px] font-medium uppercase text-[var(--ink-2)]">
                    <th className="py-3 px-4">Quote Sheet Field</th>
                    <th className="py-3 px-4">How LedView Computes It</th>
                    <th className="py-3 px-4">Example Output</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {[
                    ["Buildable Size", "Snaps requested mm to whole cabinet dimensions (cols × rows)", "4,800 × 1,687.5 mm (8 × 5 cabinets)"],
                    ["Resolution", "Multiplies whole cabinets by cabinet pixel matrix", "5,120 × 1,800 px (9.22 MP)"],
                    ["Power & Circuits", "Peak and typical kW, BTU/h heat load, and breaker circuits", "6.80 kW max · 2.38 kW typ · 3 circuits"],
                    ["Weight", "Cabinet weight plus configurable rigging structure allowance", "300.0 kg net · 330.0 kg total (33.0 kg/m²)"],
                    ["Data Ports", "Total pixels divided by 650,000 px per 1G Ethernet port", "15 ports · 1 × 16-Port Processor"],
                    ["Viewing Distance", "Rule of thumb from pixel pitch (1× min, 2–3× comfortable)", "1.95 m min · 3.9–5.9 m comfortable"],
                  ].map(([field, method, example]) => (
                    <tr key={field}>
                      <td className="py-3 px-4 font-semibold text-[var(--ink)]">{field}</td>
                      <td className="py-3 px-4 text-[var(--ink-2)]">{method}</td>
                      <td data-num="true" className="py-3 px-4 text-[13px] text-[var(--ink)]">{example}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 4. Pricing + FAQ */}
        <section id="faq" className="border-t border-[var(--line)] py-16">
          <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 md:grid-cols-3 gap-10">
            <div>
              <span className="text-[13px] font-semibold uppercase text-[var(--accent)]">
                Pricing
              </span>
              <h2 className="text-2xl font-semibold text-[var(--ink)] mt-1">
                Free while in beta
              </h2>
              <p className="text-[15px] text-[var(--ink-2)] mt-3 leading-relaxed max-w-[62ch]">
                Full access to the 5 geometry models, hardware catalog, A4 PDF proposals, and view-only share links. Runs in your browser with local project saves.
              </p>
              <Link
                href="/editor"
                prefetch={false}
                className="inline-flex items-center min-h-[40px] mt-5 px-4 py-2 rounded-[6px] bg-[var(--ink)] text-[var(--paper)] text-[14px] font-medium hover:opacity-90 transition-colors duration-150"
              >
                Open the editor
              </Link>
            </div>

            <div className="md:col-span-2 space-y-5">
              <h2 className="text-xl font-semibold text-[var(--ink)]">
                Frequently asked questions
              </h2>
              {[
                {
                  q: "Where do the hardware numbers come from?",
                  a: "LedView ships with typical generic cabinet entries (marked clearly as typical). Dealers can add, edit, import, and export their own supplier catalog via JSON or CSV.",
                },
                {
                  q: "How does LedView know the real-world size on a site photo?",
                  a: "Type one known screen dimension, draw a reference line over a known object on the same wall (like a 2,100 mm door), or recover aspect ratio from a flat quad's perspective corners.",
                },
                {
                  q: "Can I model curved stages, columns, and 90-degree corners?",
                  a: "Yes. Switch any screen between Flat wall, Curved concave/convex/arch, Round column wrap, Corner (90°), or Custom shape.",
                },
                {
                  q: "Are dealer cabinet prices shown to customers on share links?",
                  a: "No. Share links only display the Day/Night preview, Before/After slider, and technical quote sheet. Pricing stays internal or on an optional internal PDF page.",
                },
                {
                  q: "Does my project data leave my computer?",
                  a: "Projects autosave to browser storage and export as portable .ledview files, so you can work offline and reload scenes anytime.",
                },
              ].map((item) => (
                <div key={item.q} className="border-b border-[var(--line)] pb-4">
                  <h3 className="text-[16px] font-semibold text-[var(--ink)]">{item.q}</h3>
                  <p className="text-[15px] text-[var(--ink-2)] mt-1.5 leading-relaxed max-w-[62ch]">
                    {item.a}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--line)] bg-[var(--paper)] py-6">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[13px] text-[var(--ink-2)]">
          <div>© 2026 LEDVIEW · Buildable LED Screen Mockups</div>
          <div className="flex items-center gap-5">
            <Link href="/editor" prefetch={false} className="min-h-[40px] inline-flex items-center hover:text-[var(--ink)]">
              Editor
            </Link>
            <Link href="/editor?sample=auditorium" prefetch={false} className="min-h-[40px] inline-flex items-center hover:text-[var(--ink)]">
              Sample Project
            </Link>
            <a href="#specs" className="min-h-[40px] inline-flex items-center hover:text-[var(--ink)]">
              Specifications
            </a>
            <a href="#faq" className="min-h-[40px] inline-flex items-center hover:text-[var(--ink)]">
              FAQ
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
