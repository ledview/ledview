import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ChevronDown } from "lucide-react";
import { PLANS, isBetaPricingActive } from "@/config/plans";
import { SHOWCASE_APP_SCREENS, SHOWCASE_SCENES } from "@/config/showcaseManifest";
import { HeroBeforeAfter } from "@/components/home/HeroBeforeAfter";
import { SharePreviewTabs } from "@/components/home/SharePreviewTabs";
import { WaitlistForm } from "@/components/home/WaitlistForm";

const QUOTE_SHEET_ROWS = [
  {
    item: "Buildable size",
    detail: "Snapped to whole cabinets so width, height and wall area match fabrication.",
    example: "7,680 × 2,880 mm (22.12 m²)",
  },
  {
    item: "Resolution",
    detail: "Exact native pixel grid computed from module pixel count across the whole array.",
    example: "1,920 × 720 px",
  },
  {
    item: "Cabinets (with spares)",
    detail: "Columns × rows active cabinets plus editable spares and receiving-card counts.",
    example: "24 active (8 × 3) + 1 spare",
  },
  {
    item: "Power and circuits",
    detail: "Typical running load and max peak draw, split across circuit runs and phases.",
    example: "5.8 kW typical / 17.7 kW peak",
  },
  {
    item: "Weight",
    detail: "Total cabinet weight for wall mounting and rigging load checks.",
    example: "768 kg (cabinet total)",
  },
  {
    item: "Data ports",
    detail: "Port chains routed within per-port pixel capacity and controller count.",
    example: "3 Gigabit ports (1.38M px total)",
  },
  {
    item: "Viewing distance",
    detail: "Minimum and comfortable spectator viewing ranges derived from pixel pitch.",
    example: "4 m minimum · 8–20 m comfortable",
  },
  {
    item: "Price (internal only)",
    detail: "Dealer cost breakdown per cabinet, area, structure, install and tax — omitted from customer share links.",
    example: "Shown only in dealer view",
  },
] as const;

const FAQ_ITEMS = [
  {
    q: "Do I need design skills?",
    a: "No. Upload a photo of the site, drag the four corners onto the wall, column or stage, type one real measurement, and pick a cabinet preset.",
  },
  {
    q: "How accurate is the size from a photo?",
    a: "Accuracy depends on corner placement and lens distortion. While you work, LedView displays a clear accuracy indicator and flags any corner or perspective stretch before you quote.",
  },
  {
    q: "Where do the hardware numbers come from?",
    a: "Included cabinet presets start as typical industry values and are labelled clearly as typical. Replace them with your supplier’s datasheet specifications once and every future quote uses your figures.",
  },
  {
    q: "Can I use my own logo and terms?",
    a: "Yes. Add your dealer name, contact details, tax assumptions and proposal terms so they appear cleanly on exported PDFs.",
  },
  {
    q: "Does my customer see my prices?",
    a: "No. Customer share links show the visual mockup, dimensions, resolution and approval controls. Dealer pricing fields remain internal to the quote sheet.",
  },
  {
    q: "Can my customer approve from the link?",
    a: "Yes. Shared links include an Approve this design button and a Request changes option so buyers can sign off or send feedback directly.",
  },
  {
    q: "Which devices work?",
    a: "Build on a laptop. Customers can open shared links on any phone.",
  },
  {
    q: "Where is my data stored?",
    a: "Working projects stay in your browser by default. Creating a share link stores the customer preview payload so it opens cleanly on their device.",
  },
] as const;

export default function HomePage() {
  const betaPricing = isBetaPricingActive();
  const planList = Object.values(PLANS);

  return (
    <div className="min-h-screen bg-[#F5F2EC] text-[#16171A] text-[17px] leading-[1.6]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-[6px] focus:bg-[#16171A] focus:text-[#FFFFFF] focus:text-[14px]"
      >
        Skip to content
      </a>

      {/* 1. Nav */}
      <header className="border-b border-[#DEDAD0] bg-[#F5F2EC]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 min-h-[72px] flex flex-wrap items-center justify-between gap-4 py-3">
          <Link
            href="/"
            className="text-[18px] font-semibold tracking-[0.04em] text-[#16171A] min-h-[40px] inline-flex items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028]"
          >
            LEDVIEW
          </Link>

          <nav
            aria-label="Primary navigation"
            className="flex flex-wrap items-center gap-2 sm:gap-6 text-[15px] font-medium"
          >
            <a
              href="#how-it-works"
              className="text-[#4A4E55] hover:text-[#16171A] min-h-[40px] inline-flex items-center px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028]"
            >
              How it works
            </a>
            <a
              href="#quote-sheet"
              className="text-[#4A4E55] hover:text-[#16171A] min-h-[40px] inline-flex items-center px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028]"
            >
              Quote sheet
            </a>
            <a
              href="#pricing"
              className="text-[#4A4E55] hover:text-[#16171A] min-h-[40px] inline-flex items-center px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028]"
            >
              Pricing
            </a>
            <a
              href="#faq"
              className="text-[#4A4E55] hover:text-[#16171A] min-h-[40px] inline-flex items-center px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028]"
            >
              FAQ
            </a>
            <Link
              href="/editor"
              className="min-h-[42px] px-4 rounded-[6px] bg-[#16171A] hover:bg-[#2B2D33] text-[#FFFFFF] text-[14px] font-medium inline-flex items-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028]"
            >
              Open the editor
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content">
        {/* 2. Hero */}
        <section className="border-b border-[#DEDAD0] py-12 sm:py-16">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-5 space-y-5">
              <p className="text-[14px] font-semibold uppercase tracking-[0.06em] text-[#9A3D1A]">
                LED screen mockups for dealers
              </p>
              <h1 className="text-[36px] sm:text-[42px] font-semibold leading-[1.15] tracking-[-0.02em] text-[#16171A]">
                Show the wall they’ll approve. Quote the wall you can build.
              </h1>
              <p className="text-[17px] leading-[1.6] text-[#4A4E55]">
                Place an LED screen on your customer’s own building photo. Get the size, cabinets, power, weight and data ports on one sheet, and send a link they can open on any phone.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/editor?sample=facade&model=flat_wall"
                  className="min-h-[46px] px-5 rounded-[6px] bg-[#B85028] hover:bg-[#9E421F] text-[#FFFFFF] text-[15px] font-medium inline-flex items-center gap-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028]"
                >
                  Try it on a sample photo
                  <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                </Link>
                <Link
                  href="/editor"
                  className="min-h-[46px] px-5 rounded-[6px] border border-[#DEDAD0] bg-[#FFFFFF] hover:bg-[#EAE5DB] text-[#16171A] text-[15px] font-medium inline-flex items-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028]"
                >
                  Open the editor
                </Link>
              </div>
              <p className="text-[14px] text-[#52565E]">
                Runs in your browser. Free while in beta.
              </p>
            </div>

            <div className="lg:col-span-7">
              <HeroBeforeAfter scenes={SHOWCASE_SCENES} />
            </div>
          </div>
        </section>

        {/* 3. Three things that cost you the order (3 columns, plain text, no icons) */}
        <section className="border-b border-[#DEDAD0] py-12 sm:py-16 bg-[#FFFFFF]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-8">
            <h2 className="text-[28px] font-semibold leading-[1.25] text-[#16171A]">
              Three things that cost you the order
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="border border-[#DEDAD0] rounded-[6px] p-6 bg-[#F5F2EC] space-y-2">
                <h3 className="text-[18px] font-semibold text-[#16171A]">
                  The customer can’t picture it.
                </h3>
                <p className="text-[17px] text-[#4A4E55]">
                  A flat picture pasted on a wall doesn’t convince someone who is about to spend real money.
                </p>
              </div>
              <div className="border border-[#DEDAD0] rounded-[6px] p-6 bg-[#F5F2EC] space-y-2">
                <h3 className="text-[18px] font-semibold text-[#16171A]">
                  The mockup isn’t what you can build.
                </h3>
                <p className="text-[17px] text-[#4A4E55]">
                  Screens drawn freehand don’t fit whole cabinets, so size, resolution and price change after the customer said yes.
                </p>
              </div>
              <div className="border border-[#DEDAD0] rounded-[6px] p-6 bg-[#F5F2EC] space-y-2">
                <h3 className="text-[18px] font-semibold text-[#16171A]">
                  The numbers get rebuilt by hand.
                </h3>
                <p className="text-[17px] text-[#4A4E55]">
                  Cabinet counts, power and data ports in a spreadsheet, again for every revision.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 4. How it works (3 steps, each with a real screenshot) */}
        <section id="how-it-works" className="border-b border-[#DEDAD0] py-12 sm:py-16">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-8">
            <h2 className="text-[28px] font-semibold leading-[1.25] text-[#16171A]">
              How it works
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <article className="border border-[#DEDAD0] bg-[#FFFFFF] rounded-[6px] overflow-hidden flex flex-col">
                <Image
                  src={SHOWCASE_APP_SCREENS.step1Photo.src}
                  alt="Step 1: Uploading the building site photo into the editor"
                  width={SHOWCASE_APP_SCREENS.step1Photo.width}
                  height={SHOWCASE_APP_SCREENS.step1Photo.height}
                  unoptimized
                  loading="lazy"
                  className="w-full h-48 object-cover block bg-[#EAE5DB] border-b border-[#DEDAD0]"
                />
                <div className="p-5 space-y-2">
                  <p className="text-[13px] font-mono font-medium text-[#9A3D1A]">
                    STEP 1
                  </p>
                  <h3 className="text-[18px] font-semibold text-[#16171A]">
                    Add a photo of the site.
                  </h3>
                  <p className="text-[16px] text-[#4A4E55]">
                    Upload the facade, stage or street photo straight from your phone or laptop.
                  </p>
                </div>
              </article>

              <article className="border border-[#DEDAD0] bg-[#FFFFFF] rounded-[6px] overflow-hidden flex flex-col">
                <Image
                  src={SHOWCASE_APP_SCREENS.step2Draw.src}
                  alt="Step 2: Placing screen corners on the building and entering a real width"
                  width={SHOWCASE_APP_SCREENS.step2Draw.width}
                  height={SHOWCASE_APP_SCREENS.step2Draw.height}
                  unoptimized
                  loading="lazy"
                  className="w-full h-48 object-cover block bg-[#EAE5DB] border-b border-[#DEDAD0]"
                />
                <div className="p-5 space-y-2">
                  <p className="text-[13px] font-mono font-medium text-[#9A3D1A]">
                    STEP 2
                  </p>
                  <h3 className="text-[18px] font-semibold text-[#16171A]">
                    Draw the screen and set its real size.
                  </h3>
                  <p className="text-[16px] text-[#4A4E55]">
                    Match a flat wall, curved wall, column or 90-degree corner and calibrate with one known length.
                  </p>
                </div>
              </article>

              <article className="border border-[#DEDAD0] bg-[#FFFFFF] rounded-[6px] overflow-hidden flex flex-col">
                <Image
                  src={SHOWCASE_APP_SCREENS.step3Quote.src}
                  alt="Step 3: Choosing a cabinet product, reviewing the quote sheet, and sending the link"
                  width={SHOWCASE_APP_SCREENS.step3Quote.width}
                  height={SHOWCASE_APP_SCREENS.step3Quote.height}
                  unoptimized
                  loading="lazy"
                  className="w-full h-48 object-cover block bg-[#EAE5DB] border-b border-[#DEDAD0]"
                />
                <div className="p-5 space-y-2">
                  <p className="text-[13px] font-mono font-medium text-[#9A3D1A]">
                    STEP 3
                  </p>
                  <h3 className="text-[18px] font-semibold text-[#16171A]">
                    Choose a product, check the quote sheet, send the link.
                  </h3>
                  <p className="text-[16px] text-[#4A4E55]">
                    Dimensions snap to real cabinets. Review power, weight and data ports, then send a customer link or PDF.
                  </p>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 5. What your customer receives */}
        <section className="border-b border-[#DEDAD0] py-12 sm:py-16 bg-[#FFFFFF]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-[28px] font-semibold leading-[1.25] text-[#16171A]">
                What your customer receives
              </h2>
              <p className="text-[17px] text-[#4A4E55]">
                Send one link they can open on any phone, or attach a clean PDF proposal built directly from the verified array.
              </p>
            </div>
            <SharePreviewTabs
              shareDay={SHOWCASE_APP_SCREENS.shareDay}
              shareNight={SHOWCASE_APP_SCREENS.shareNight}
              pdfPage1={SHOWCASE_APP_SCREENS.pdfPage1}
            />
          </div>
        </section>

        {/* 6. What is on every quote sheet */}
        <section id="quote-sheet" className="border-b border-[#DEDAD0] py-12 sm:py-16">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-6">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-[28px] font-semibold leading-[1.25] text-[#16171A]">
                What is on every quote sheet
              </h2>
              <p className="text-[17px] text-[#4A4E55]">
                Every change on the building updates every engineering number on the same screen.
              </p>
            </div>

            <div className="overflow-x-auto border border-[#DEDAD0] rounded-[6px] bg-[#FFFFFF]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#DEDAD0] bg-[#EAE5DB] text-[14px] font-semibold text-[#16171A]">
                    <th scope="col" className="py-3.5 px-4">
                      Item
                    </th>
                    <th scope="col" className="py-3.5 px-4">
                      What it gives you
                    </th>
                    <th scope="col" className="py-3.5 px-4">
                      Example
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDAD0] text-[15px]">
                  {QUOTE_SHEET_ROWS.map((row) => (
                    <tr key={row.item}>
                      <th scope="row" className="py-3.5 px-4 font-semibold text-[#16171A] align-top whitespace-nowrap">
                        {row.item}
                      </th>
                      <td className="py-3.5 px-4 text-[#4A4E55] align-top">
                        {row.detail}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[14px] text-[#16171A] spec-num align-top whitespace-nowrap">
                        {row.example}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 7. Your numbers, not ours */}
        <section className="border-b border-[#DEDAD0] py-12 sm:py-16 bg-[#FFFFFF]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <div className="border border-[#DEDAD0] rounded-[6px] bg-[#F5F2EC] p-6 sm:p-8 max-w-3xl space-y-3">
              <h2 className="text-[28px] font-semibold leading-[1.25] text-[#16171A]">
                Your numbers, not ours
              </h2>
              <p className="text-[17px] text-[#4A4E55]">
                Product data starts as typical values, clearly marked. Add your supplier’s datasheet values once and every quote uses them.
              </p>
            </div>
          </div>
        </section>

        {/* 8. Pricing */}
        <section id="pricing" className="border-b border-[#DEDAD0] py-12 sm:py-16">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-[28px] font-semibold leading-[1.25] text-[#16171A]">
                Pricing
              </h2>
              <p className="text-[17px] text-[#4A4E55]">
                {betaPricing
                  ? "Free while in beta. Leave your email below if you want notice before paid plans begin."
                  : "Transparent plans matched to your quoting volume."}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
              {planList.map((plan) => {
                const isNullPrice = plan.priceMonthlyInr === null && plan.priceMonthlyUsd === null;
                return (
                  <div
                    key={plan.id}
                    className="border border-[#DEDAD0] bg-[#FFFFFF] rounded-[6px] p-6 flex flex-col justify-between space-y-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-baseline justify-between gap-4">
                        <h3 className="text-[20px] font-semibold text-[#16171A]">
                          {plan.name}
                        </h3>
                        <span className="text-[15px] font-medium text-[#9A3D1A]">
                          {isNullPrice ? "Free while in beta" : `₹${plan.priceMonthlyInr}/mo`}
                        </span>
                      </div>
                      <p className="text-[15px] text-[#4A4E55]">
                        {plan.tagline}
                      </p>
                      <ul className="space-y-2 pt-2 text-[15px] text-[#16171A]">
                        {plan.features.map((feature) => (
                          <li key={feature} className="flex items-start gap-2">
                            <span className="font-mono text-[#9A3D1A] select-none">—</span>
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                );
              })}
            </div>

            {betaPricing && <WaitlistForm />}
          </div>
        </section>

        {/* 9. FAQ */}
        <section id="faq" className="border-b border-[#DEDAD0] py-12 sm:py-16 bg-[#FFFFFF]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-6">
            <h2 className="text-[28px] font-semibold leading-[1.25] text-[#16171A]">
              Frequently asked questions
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {FAQ_ITEMS.map((item) => (
                <details
                  key={item.q}
                  open
                  className="border border-[#DEDAD0] bg-[#F5F2EC] rounded-[6px] p-4 group"
                >
                  <summary className="flex items-center justify-between gap-2 cursor-pointer font-semibold text-[16px] text-[#16171A] list-none min-h-[40px]">
                    <span>{item.q}</span>
                    <ChevronDown
                      className="w-4 h-4 text-[#4A4E55] shrink-0 transition-transform duration-150 group-open:rotate-180"
                      strokeWidth={1.5}
                    />
                  </summary>
                  <p className="mt-2 text-[15px] leading-[1.6] text-[#4A4E55]">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 10. Closing */}
        <section className="py-12 sm:py-16">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-[28px] font-semibold leading-[1.25] text-[#16171A]">
                Make your next mockup one you can build.
              </h2>
              <p className="text-[17px] text-[#4A4E55]">
                Open the sample facade and generate your first customer share link in under two minutes.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/editor?sample=facade&model=flat_wall"
                className="min-h-[46px] px-5 rounded-[6px] bg-[#B85028] hover:bg-[#9E421F] text-[#FFFFFF] text-[15px] font-medium inline-flex items-center gap-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028]"
              >
                Try it on a sample photo
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </Link>
              <Link
                href="/editor"
                className="min-h-[46px] px-5 rounded-[6px] border border-[#DEDAD0] bg-[#FFFFFF] hover:bg-[#EAE5DB] text-[#16171A] text-[15px] font-medium inline-flex items-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028]"
              >
                Open the editor
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#DEDAD0] bg-[#EAE5DB] py-8">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-[14px] text-[#4A4E55]">
          <div className="font-semibold text-[#16171A] tracking-[0.04em]">
            LEDVIEW
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Link
              href="/terms"
              className="hover:text-[#16171A] underline underline-offset-4 min-h-[40px] inline-flex items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028]"
            >
              Terms
            </Link>
            <Link
              href="/privacy"
              className="hover:text-[#16171A] underline underline-offset-4 min-h-[40px] inline-flex items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028]"
            >
              Privacy
            </Link>
            <Link
              href="/contact"
              className="hover:text-[#16171A] underline underline-offset-4 min-h-[40px] inline-flex items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B85028]"
            >
              Contact
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
