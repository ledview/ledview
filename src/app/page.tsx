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
    <article className="w-[340px] sm:w-[440px] shrink-0 border border-[#D8D6CE] bg-white">
      <div className="relative w-full aspect-[3/2] bg-[#111214] overflow-hidden select-none">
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
          className="absolute top-0 bottom-0 w-px bg-white pointer-events-none"
          style={{ left: `${splitPct}%` }}
        >
          <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 size-7 rounded-full bg-[#111214] text-white border border-white flex items-center justify-center">
            <MoveHorizontal className="size-3.5" />
          </div>
        </div>

        <span className="absolute top-2.5 left-2.5 bg-[#111214]/85 text-[#F4F3EF] text-[10px] font-mono uppercase px-1.5 py-0.5">
          Before
        </span>
        <span className="absolute top-2.5 right-2.5 bg-[#0B7285] text-white text-[10px] font-mono uppercase px-1.5 py-0.5">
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

      <div className="p-4 flex items-center justify-between gap-4 border-t border-[#E6E4DC]">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[#111214] truncate">
            {item.title}
          </h3>
          <p className="text-xs font-mono text-[#4B4E54] mt-0.5 truncate">
            {item.specLine}
          </p>
        </div>
        <Link
          href={`/editor?model=${item.model}`}
          prefetch={false}
          className="shrink-0 text-xs font-mono font-semibold text-[#0B7285] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7285] px-1 py-0.5"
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
    <div className="min-h-screen bg-[#F4F3EF] text-[#111214] font-sans">

      {/* Top Navigation */}
      <header className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between border-b border-[#DEDCD4]">
        <div className="flex items-baseline gap-3">
          <span className="text-lg font-bold tracking-tight text-[#111214]">
            LEDVIEW
          </span>
          <span className="text-xs font-mono text-[#52555C]">
            v1.5 · Dealer Spec Studio
          </span>
        </div>

        <nav className="flex items-center gap-6 text-xs font-medium text-[#373A40]">
          <a
            href="#workflow"
            className="hidden sm:inline hover:text-[#111214] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7285]"
          >
            Workflow
          </a>
          <a
            href="#specs"
            className="hidden sm:inline hover:text-[#111214] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7285]"
          >
            Build Sheet
          </a>
          <a
            href="#faq"
            className="hidden sm:inline hover:text-[#111214] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7285]"
          >
            FAQ
          </a>
          <Link
            href="/editor"
            prefetch={false}
            className="px-3.5 py-2 bg-[#111214] text-[#F4F3EF] font-semibold hover:bg-[#26282D] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7285]"
          >
            Open the editor
          </Link>
        </nav>
      </header>

      <main>
        {/* 1. Hero + Oversized LEDVIEW Wordmark + Horizontal Drag Carousel */}
        <section className="max-w-6xl mx-auto px-6 pt-12 pb-16">
          <div className="mb-8">
            <div className="text-[14vw] sm:text-[108px] font-bold leading-[0.88] tracking-tighter text-[#111214] select-none mb-6">
              LEDVIEW
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111214] max-w-[34ch]">
              The mockup is also the buildable quote.
            </h1>
            <p className="text-base text-[#373A40] mt-3 max-w-[62ch] leading-relaxed">
              Draw an LED screen on your customer&apos;s building photo. Get the size, cabinets, power and a quote.
            </p>

            <div className="flex flex-wrap items-center gap-3 mt-6">
              <Link
                href="/editor?sample=auditorium"
                prefetch={false}
                className="px-5 py-2.5 bg-[#0B7285] text-white text-sm font-semibold hover:bg-[#095C6B] transition-colors duration-150 inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111214]"
              >
                <span>Try with a sample photo</span>
                <ArrowRight className="size-4" />
              </Link>
              <Link
                href="/editor"
                prefetch={false}
                className="px-5 py-2.5 border border-[#111214] text-[#111214] text-sm font-semibold hover:bg-[#E7E5DD] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7285]"
              >
                Open the editor
              </Link>
            </div>
          </div>

          {/* Carousel Controls + Horizontal Drag Strip */}
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-mono uppercase tracking-wider text-[#52555C]">
              Drag sliders to compare before and after
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => scrollCarousel(-1)}
                aria-label="Scroll examples left"
                className="p-1.5 border border-[#D8D6CE] bg-white hover:bg-[#E7E5DD] text-[#111214] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7285]"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollCarousel(1)}
                aria-label="Scroll examples right"
                className="p-1.5 border border-[#D8D6CE] bg-white hover:bg-[#E7E5DD] text-[#111214] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7285]"
              >
                <ChevronRight className="size-4" />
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
        <section id="workflow" className="border-t border-[#DEDCD4] bg-white py-16">
          <div className="max-w-6xl mx-auto px-6">
            <h2 className="text-xl sm:text-2xl font-bold text-[#111214] mb-8">
              Photo to quote in three steps
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  num: "01",
                  title: "Upload a photo or use ours",
                  desc: "Drop a photo or looping video of the building wall, lobby column, or stage.",
                  img: "/showcase/webp/showcase_01.webp",
                  alt: "Step 1: Site photo uploaded to LedView",
                },
                {
                  num: "02",
                  title: "Draw the screen and set its size",
                  desc: "Drag the four corners onto the wall and calibrate mm scale from a door or known width.",
                  img: "/showcase/webp/showcase_03.webp",
                  alt: "Step 2: Screen perspective and physical scale set",
                },
                {
                  num: "03",
                  title: "Pick a product, read the build sheet, send the link",
                  desc: "See whole cabinets, resolution, power, weight, and send a view-only preview or A4 PDF.",
                  img: "/showcase/webp/showcase_11.webp",
                  alt: "Step 3: Buildable specification and proposal",
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="border border-[#DEDCD4] bg-[#F4F3EF] flex flex-col"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={step.img}
                    alt={step.alt}
                    width={1200}
                    height={800}
                    loading="lazy"
                    className="w-full aspect-video object-cover border-b border-[#DEDCD4]"
                  />
                  <div className="p-5">
                    <span className="text-xs font-mono font-semibold text-[#0B7285]">
                      STEP {step.num}
                    </span>
                    <h3 className="text-base font-bold text-[#111214] mt-1">
                      {step.title}
                    </h3>
                    <p className="text-sm text-[#373A40] mt-2 leading-relaxed max-w-[62ch]">
                      {step.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. What you get on every project */}
        <section id="specs" className="border-t border-[#DEDCD4] py-16">
          <div className="max-w-6xl mx-auto px-6">
            <h2 className="text-xl sm:text-2xl font-bold text-[#111214] mb-2">
              What you get on every project
            </h2>
            <p className="text-sm text-[#373A40] mb-8 max-w-[62ch]">
              Every screen drawn in LedView calculates buildable hardware numbers from your product catalog.
            </p>

            <div className="border border-[#DEDCD4] bg-white overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#DEDCD4] bg-[#F4F3EF] text-xs font-mono uppercase text-[#52555C]">
                    <th className="py-3 px-4">Build Sheet Field</th>
                    <th className="py-3 px-4">How LedView Computes It</th>
                    <th className="py-3 px-4">Example Output</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E4DC]">
                  {[
                    ["Buildable Size", "Snaps requested mm to whole cabinet dimensions (cols × rows)", "4,800 × 1,687.5 mm (8 × 5 cabinets)"],
                    ["Resolution", "Multiplies whole cabinets by cabinet pixel matrix", "5,120 × 1,800 px (9.22 MP)"],
                    ["Power & Circuits", "Peak and typical kW, BTU/h heat load, and breaker circuits", "6.80 kW max · 2.38 kW typ · 3 circuits"],
                    ["Weight", "Cabinet weight plus configurable rigging structure allowance", "300.0 kg net · 330.0 kg total (33.0 kg/m²)"],
                    ["Data Ports", "Total pixels divided by 650,000 px per 1G Ethernet port", "15 ports · 1 × 16-Port Processor"],
                    ["Viewing Distance", "Rule of thumb from pixel pitch (1× min, 2–3× comfortable)", "1.95 m min · 3.9–5.9 m comfortable"],
                  ].map(([field, method, example]) => (
                    <tr key={field}>
                      <td className="py-3 px-4 font-semibold text-[#111214]">{field}</td>
                      <td className="py-3 px-4 text-[#373A40]">{method}</td>
                      <td className="py-3 px-4 font-mono text-xs text-[#0B7285]">{example}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 4. Honest comparison table: Photoshop mockup vs LedView */}
        <section className="border-t border-[#DEDCD4] bg-white py-16">
          <div className="max-w-6xl mx-auto px-6">
            <h2 className="text-xl sm:text-2xl font-bold text-[#111214] mb-8">
              Photoshop mockup vs LedView
            </h2>

            <div className="border border-[#DEDCD4] overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#DEDCD4] bg-[#F4F3EF] text-xs font-mono uppercase text-[#52555C]">
                    <th className="py-3 px-4">Requirement</th>
                    <th className="py-3 px-4">Photoshop Mockup</th>
                    <th className="py-3 px-4 text-[#0B7285]">LedView</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E4DC]">
                  {[
                    ["Real size from site photo", "Manual guesswork", "Quick mm entry, quad homography, or photo reference line"],
                    ["Whole cabinets", "Freehand rectangle, often unbuildable", "Snaps to exact cabinet cols × rows and draws real seams"],
                    ["Power & weight", "Separate spreadsheet calculation", "Live max/typical kW, circuits, BTU/h, and kg/m²"],
                    ["Daylight honesty", "Overlay looks bright regardless of nits", "Under-bright indoor panels visibly wash out in direct sun"],
                    ["Shareable client link", "Static image attachment", "View-only link with Day/Night toggle and Before/After slider"],
                  ].map(([req, ps, lv]) => (
                    <tr key={req}>
                      <td className="py-3 px-4 font-semibold text-[#111214]">{req}</td>
                      <td className="py-3 px-4 text-[#52555C]">{ps}</td>
                      <td className="py-3 px-4 text-[#111214] font-medium">{lv}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 5. Pricing + FAQ */}
        <section id="faq" className="border-t border-[#DEDCD4] py-16">
          <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 md:grid-cols-3 gap-10">
            <div>
              <span className="text-xs font-mono uppercase text-[#0B7285] font-semibold">
                Pricing
              </span>
              <h2 className="text-2xl font-bold text-[#111214] mt-1">
                Free while in beta
              </h2>
              <p className="text-sm text-[#373A40] mt-3 leading-relaxed max-w-[62ch]">
                Full access to the 5 geometry models, hardware catalog, A4 PDF proposals, and view-only share links. Runs in your browser with local project saves.
              </p>
              <Link
                href="/editor"
                prefetch={false}
                className="inline-block mt-5 px-4 py-2.5 bg-[#111214] text-[#F4F3EF] text-xs font-semibold hover:bg-[#26282D] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7285]"
              >
                Open the editor
              </Link>
            </div>

            <div className="md:col-span-2 space-y-5">
              <h2 className="text-xl font-bold text-[#111214]">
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
                  a: "Yes. Switch any screen between Flat 4-point, Curved concave/convex/arch, 360-degree Column wrap, 90-degree L-Corner, or Custom multi-point polygon.",
                },
                {
                  q: "Are dealer cabinet prices shown to customers on share links?",
                  a: "No. Share links only display the Day/Night preview, Before/After slider, and technical build sheet. Pricing stays internal or on an optional second PDF page.",
                },
                {
                  q: "Does my project data leave my computer?",
                  a: "Projects autosave to browser storage and export as portable .ledview files, so you can work offline and reload scenes anytime.",
                },
              ].map((item) => (
                <div key={item.q} className="border-b border-[#DEDCD4] pb-4">
                  <h3 className="text-sm font-bold text-[#111214]">{item.q}</h3>
                  <p className="text-sm text-[#373A40] mt-1.5 leading-relaxed max-w-[62ch]">
                    {item.a}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#DEDCD4] bg-[#F4F3EF] py-6">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs font-mono text-[#52555C]">
          <div>© 2026 LEDVIEW · Buildable LED Screen Mockups</div>
          <div className="flex items-center gap-5">
            <Link href="/editor" prefetch={false} className="hover:text-[#111214]">
              Editor
            </Link>
            <Link href="/editor?sample=auditorium" prefetch={false} className="hover:text-[#111214]">
              Sample Project
            </Link>
            <a href="#specs" className="hover:text-[#111214]">
              Specifications
            </a>
            <a href="#faq" className="hover:text-[#111214]">
              FAQ
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
