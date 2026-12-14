"use client";

/**
 * LedViewShell — floating header + "push-down index sheet" navigation.
 */

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";

const NAV = [
  { id: "how-it-works", label: "How it works" },
  { id: "calculator", label: "Calculator" },
  { id: "what-you-get", label: "What you get" },
  { id: "pricing", label: "Pricing" },
  { id: "faq", label: "FAQ" },
] as const;

const DRAWINGS = [
  { code: "LV-0101", name: "Flat facade", spec: "7.7 × 2.9 m · Outdoor P4" },
  { code: "LV-0204", name: "Curved stage", spec: "7.5 × 2.5 m · Indoor P1.95" },
  { code: "LV-0302", name: "Column wrap", spec: "Ø 1.6 m · Flexible P1.25" },
  { code: "LV-0401", name: "Corner fascia", spec: "8.64 × 2.88 m · Outdoor P6" },
] as const;

type Props = {
  children: ReactNode;
  editorHref?: string;
  /** Called when a drawing is picked in the sheet (e.g. switch your hero scene preset). */
  onSelectDrawing?: (code: string) => void;
};

const idx = (n: number): CSSProperties => ({ ["--i" as string]: n }) as CSSProperties;

export function LedViewShell({ children, editorHref = "/editor", onSelectDrawing }: Props) {
  const drawerId = useId();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  const btnRef = useRef<HTMLButtonElement>(null);
  const firstLinkRef = useRef<HTMLAnchorElement>(null);
  const indRef = useRef<HTMLSpanElement>(null);
  const linkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});

  /* ── scroll: pill morph + clear scrollspy at top ── */
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 36);
      if (y < 120) setActive(null);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /* ── scrollspy ── */
  useEffect(() => {
    const els = NAV.map((n) => document.getElementById(n.id)).filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((en) => en.isIntersecting && setActive(en.target.id)),
      { rootMargin: "-45% 0px -50% 0px" }
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);

  /* ── sliding ruling-line indicator under the nav (follows hover, rests on active) ── */
  const target = hover ?? active;
  const measure = useCallback(() => {
    const ind = indRef.current;
    if (!ind) return;
    const el = target ? linkRefs.current[target] : null;
    if (!el) {
      ind.style.opacity = "0";
      return;
    }
    const PAD = 14;
    ind.style.transform = `translate3d(${el.offsetLeft + PAD}px,0,0) scaleX(${el.offsetWidth - PAD * 2})`;
    ind.style.opacity = "1";
    requestAnimationFrame(() => ind.classList.add("is-ready"));
  }, [target]);

  useLayoutEffect(measure, [measure, scrolled]);
  useEffect(() => {
    window.addEventListener("resize", measure);
    document.fonts?.ready.then(measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  /* ── scroll lock, Esc, focus handoff ── */
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const sbw = window.innerWidth - root.clientWidth;
    const prevO = root.style.overflow;
    const prevP = root.style.paddingRight;
    root.style.overflow = "hidden";
    if (sbw > 0) root.style.paddingRight = `${sbw}px`;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    const raf = requestAnimationFrame(() => firstLinkRef.current?.focus({ preventScroll: true }));
    return () => {
      root.style.overflow = prevO;
      root.style.paddingRight = prevP;
      window.removeEventListener("keydown", onKey);
      cancelAnimationFrame(raf);
    };
  }, [open]);

  const goTo = (e: MouseEvent<HTMLElement>, id: string) => {
    e.preventDefault();
    const wasOpen = open;
    setOpen(false);
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
      history.replaceState(null, "", `#${id}`);
    }, wasOpen ? 80 : 0);
  };

  const pickDrawing = (code: string) => {
    setOpen(false);
    onSelectDrawing?.(code);
    window.dispatchEvent(new CustomEvent("ledview:select-drawing", { detail: code }));
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 80);
  };

  return (
    <div className={`lvn-root${open ? " is-open" : ""}`}>
      <style>{CSS}</style>

      {/* ───────── Floating header pill ───────── */}
      <header className="lvn-header">
        <div className="lvn-pill" data-scrolled={scrolled}>
          <Link className="lvn-logo" href="/" aria-label="LedView home">
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              {[0, 1, 2, 3].flatMap((r) =>
                [0, 1, 2, 3].map((c) =>
                  (r + c) % 5 === 4 ? null : (
                    <rect
                      key={`${r}${c}`}
                      x={c * 4.6}
                      y={r * 4.6}
                      width="3.2"
                      height="3.2"
                      rx=".6"
                      fill="currentColor"
                    />
                  )
                )
              )}
            </svg>
            <span>LEDVIEW</span>
          </Link>

          <nav className="lvn-nav" aria-label="Primary" onMouseLeave={() => setHover(null)}>
            <ul>
              {NAV.map((n) => (
                <li key={n.id}>
                  <a
                    ref={(el) => {
                      linkRefs.current[n.id] = el;
                    }}
                    href={`#${n.id}`}
                    aria-current={active === n.id ? "location" : undefined}
                    onClick={(e) => goTo(e, n.id)}
                    onMouseEnter={() => setHover(n.id)}
                    onFocus={() => setHover(n.id)}
                    onBlur={() => setHover(null)}
                  >
                    {n.label}
                  </a>
                </li>
              ))}
              <span ref={indRef} className="lvn-ind" aria-hidden="true" />
            </ul>
          </nav>

          <div className="lvn-right">
            <Link className="lvn-cta" href={editorHref} prefetch={false}>
              Open the editor
            </Link>
            <button
              ref={btnRef}
              type="button"
              className="lvn-menu"
              aria-expanded={open}
              aria-controls={drawerId}
              aria-label={open ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setOpen((v) => !v)}
            >
              <span className="lvn-menu-label" aria-hidden="true">
                <span data-on={!open}>Menu</span>
                <span data-on={open}>Close</span>
              </span>
              <span className="lvn-menu-dot" aria-hidden="true">
                <svg viewBox="0 0 20 20">
                  {[4, 10, 16].flatMap((y) =>
                    [4, 10, 16].map((x) => (
                      <circle key={`${x}${y}`} className="d" cx={x} cy={y} r="1.5" fill="currentColor" />
                    ))
                  )}
                  <line
                    className="x"
                    x1="5"
                    y1="5"
                    x2="15"
                    y2="15"
                    pathLength={1}
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                  <line
                    className="x x2"
                    x1="15"
                    y1="5"
                    x2="5"
                    y2="15"
                    pathLength={1}
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* ───────── Index sheet (revealed as the page is pushed down) ───────── */}
      <div id={drawerId} className="lvn-drawer" role="dialog" aria-label="Site index" inert={!open}>
        <div className="lvn-inner">
          <section className="lvn-col" aria-labelledby={`${drawerId}-a`}>
            <Rise i={0}>
              <h2 id={`${drawerId}-a`} className="lvn-eyebrow">
                01 / Index
              </h2>
            </Rise>
            <ul>
              {NAV.map((n, k) => (
                <li key={n.id}>
                  <a
                    ref={k === 0 ? firstLinkRef : undefined}
                    className="lvn-link"
                    href={`#${n.id}`}
                    onClick={(e) => goTo(e, n.id)}
                  >
                    <Mark />
                    <span className="lvn-shift">
                      <Rise i={k + 1}>
                        {n.label}
                        <span className="lvn-idx">{String(k + 1).padStart(2, "0")}</span>
                      </Rise>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section className="lvn-col" aria-labelledby={`${drawerId}-b`}>
            <Rise i={0}>
              <h2 id={`${drawerId}-b`} className="lvn-eyebrow">
                02 / Drawings
              </h2>
            </Rise>
            <ul>
              {DRAWINGS.map((d, k) => (
                <li key={d.code}>
                  <button
                    type="button"
                    className="lvn-link lvn-link--draw"
                    onClick={() => pickDrawing(d.code)}
                  >
                    <Mark />
                    <span className="lvn-shift">
                      <Rise i={k + 1}>{d.name}</Rise>
                      <Rise i={k + 1}>
                        <span className="lvn-spec">
                          {d.code} · {d.spec}
                        </span>
                      </Rise>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="lvn-col" aria-labelledby={`${drawerId}-c`}>
            <Rise i={0}>
              <h2 id={`${drawerId}-c`} className="lvn-eyebrow">
                03 / Start
              </h2>
            </Rise>
            <Rise i={1}>
              <p className="lvn-copy">
                Drop a site photo or start a clean elevation. Cabinet counts, power and weight come out buildable.
              </p>
            </Rise>
            <Rise i={2}>
              <Link className="lvn-drawer-cta" href={editorHref} prefetch={false}>
                Open the editor <span aria-hidden="true">→</span>
              </Link>
            </Rise>
            <Rise i={3}>
              <a className="lvn-under" href="#calculator" onClick={(e) => goTo(e, "calculator")}>
                See how it calculates
              </a>
            </Rise>
          </section>
        </div>
      </div>

      {/* click-away strip under the sheet */}
      <button
        type="button"
        className="lvn-scrim"
        tabIndex={-1}
        aria-label="Close menu"
        onClick={() => setOpen(false)}
      />

      {/* ───────── The page itself, pushed down ───────── */}
      <div className="lvn-page" inert={open}>
        {children}
      </div>
    </div>
  );
}

function Rise({ i, children }: { i: number; children: ReactNode }) {
  return (
    <span className="lvn-mask">
      <span className="lvn-rise" style={idx(i)}>
        {children}
      </span>
    </span>
  );
}

function Mark() {
  return (
    <span className="lvn-mark" aria-hidden="true">
      <svg width="14" height="14" viewBox="0 0 14 14">
        <rect width="14" height="14" rx="3" fill="#C2410C" />
        <path
          d="M5.5 4l3 3-3 3"
          stroke="#fff"
          strokeWidth="1.5"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

const CSS = `
.lvn-root{
  --ink:#16171A; --paper:#F5F2EC; --accent:#C2410C; --line:#DEDAD0;
  --ease:cubic-bezier(0.22,1,0.36,1);
  --lv-drawer-h:clamp(340px,52vh,460px);
}
@media (max-width:899px){ .lvn-root{ --lv-drawer-h:min(86svh,640px); } }

/* header */
.lvn-header{position:fixed;top:12px;left:0;right:0;z-index:60;padding:0 16px;display:flex;justify-content:center;pointer-events:none}
.lvn-pill{
  pointer-events:auto;position:relative;width:100%;max-width:1240px;height:54px;border-radius:9999px;
  border:1px solid var(--line);background:rgba(255,255,255,.95);color:var(--ink);
  box-shadow:0 6px 22px rgba(22,23,26,.06);
  display:flex;align-items:center;justify-content:space-between;padding:0 6px 0 20px;
  transition:max-width .3s ease-out,background-color .45s var(--ease),border-color .45s var(--ease),box-shadow .45s var(--ease),color .45s var(--ease);
}
.lvn-pill[data-scrolled="true"]{max-width:1040px}
.lvn-root.is-open .lvn-pill{background:transparent;border-color:transparent;box-shadow:none;color:var(--paper);max-width:1240px}

.lvn-logo{display:inline-flex;align-items:center;gap:10px;color:inherit;text-decoration:none;font:600 14px/1 var(--font-sans),system-ui,sans-serif;letter-spacing:.01em}

.lvn-nav{position:absolute;left:50%;top:0;height:100%;transform:translateX(-50%);display:none;transition:opacity .3s var(--ease),visibility 0s linear 0s}
.lvn-nav ul{position:relative;display:flex;height:100%;align-items:center;margin:0;padding:0;list-style:none}
.lvn-nav a{display:block;padding:0 14px;line-height:54px;color:#4A4E55;text-decoration:none;font:400 14px/54px var(--font-sans),system-ui,sans-serif;transition:color 150ms cubic-bezier(.2,0,0,1)}
.lvn-nav a:hover,.lvn-nav a[aria-current]{color:var(--ink)}
.lvn-ind{position:absolute;left:0;bottom:11px;width:1px;height:1.5px;background:#9A3D1A;transform-origin:left center;opacity:0;pointer-events:none}
.lvn-ind.is-ready{transition:transform .45s var(--ease),opacity .2s}
.lvn-root.is-open .lvn-nav{opacity:0;visibility:hidden;pointer-events:none}
@media (min-width:1024px){.lvn-nav{display:block}}

.lvn-right{display:flex;align-items:center;gap:6px}
.lvn-cta{display:none;align-items:center;height:38px;padding:0 18px;border-radius:9999px;background:var(--ink);color:#fff;text-decoration:none;font:500 14px/1 var(--font-sans),system-ui,sans-serif;transition:opacity .3s var(--ease),transform 150ms cubic-bezier(.2,0,0,1),background-color 150ms}
.lvn-cta:hover{background:#2B2D32}
.lvn-cta:active{transform:scale(.97)}
.lvn-root.is-open .lvn-cta{opacity:0;pointer-events:none}
@media (min-width:1024px){.lvn-cta{display:inline-flex}}

.lvn-menu{display:inline-flex;align-items:center;gap:10px;height:42px;padding:0 0 0 12px;border:0;background:none;color:inherit;cursor:pointer;font:400 14px/1 var(--font-sans),system-ui,sans-serif}
.lvn-menu-label{display:inline-grid;text-align:right;min-width:42px}
.lvn-menu-label>span{grid-area:1/1;transition:opacity .25s var(--ease),transform .35s var(--ease)}
.lvn-menu-label>span[data-on="false"]{opacity:0;transform:translate3d(0,6px,0)}
.lvn-menu-dot{width:42px;height:42px;border-radius:9999px;background:var(--ink);color:var(--paper);display:grid;place-items:center;transition:background-color .35s var(--ease),transform 150ms cubic-bezier(.2,0,0,1)}
.lvn-menu:hover .lvn-menu-dot{background:#2B2D32}
.lvn-menu:active .lvn-menu-dot{transform:scale(.94)}
.lvn-root.is-open .lvn-menu-dot,.lvn-root.is-open .lvn-menu:hover .lvn-menu-dot{background:var(--accent);color:#fff}
.lvn-menu-dot svg{width:20px;height:20px;overflow:visible}
.lvn-menu-dot .d{transform-box:fill-box;transform-origin:center;transition:transform .35s var(--ease),opacity .2s}
.lvn-menu-dot .x{stroke-dasharray:1;stroke-dashoffset:1;transition:stroke-dashoffset .3s var(--ease)}
.lvn-root.is-open .lvn-menu-dot .d{opacity:0;transform:scale(.3)}
.lvn-root.is-open .lvn-menu-dot .x{stroke-dashoffset:0;transition-delay:.14s}
.lvn-root.is-open .lvn-menu-dot .x2{transition-delay:.24s}
.lvn-menu:focus-visible,.lvn-link:focus-visible,.lvn-cta:focus-visible,.lvn-nav a:focus-visible,.lvn-drawer-cta:focus-visible,.lvn-under:focus-visible{outline:2px solid var(--accent);outline-offset:4px;border-radius:6px}

/* page push */
.lvn-page{position:relative;z-index:41;background:var(--paper);padding-top:76px;transition:transform .65s var(--ease)}
.lvn-root.is-open .lvn-page{transform:translate3d(0,var(--lv-drawer-h),0)}
.lvn-scrim{display:none;position:fixed;left:0;right:0;bottom:0;top:var(--lv-drawer-h);z-index:45;border:0;padding:0;background:transparent;cursor:pointer}
.lvn-root.is-open .lvn-scrim{display:block}

/* drawer */
.lvn-drawer{
  position:fixed;top:0;left:0;right:0;height:var(--lv-drawer-h);z-index:40;
  background:var(--ink);color:var(--paper);border-bottom:1.5px solid var(--accent);
  overflow-y:auto;overscroll-behavior:contain;
  visibility:hidden;transition:visibility 0s linear .65s;
}
.lvn-root.is-open .lvn-drawer{visibility:visible;transition-delay:0s}
.lvn-inner{max-width:1272px;margin:0 auto;padding:104px 37px 40px;display:grid;grid-template-columns:repeat(3,1fr);align-content:start}
.lvn-col{padding:0 32px;border-left:1px solid rgba(245,242,236,.14)}
.lvn-col:first-child{padding-left:0;border-left:0}
.lvn-col:last-child{padding-right:0}
.lvn-col ul{margin:0;padding:0;list-style:none}
@media (max-width:899px){
  .lvn-inner{grid-template-columns:1fr;padding-top:88px;gap:28px}
  .lvn-col{padding:0;border-left:0}
  .lvn-col+.lvn-col{border-top:1px solid rgba(245,242,236,.14);padding-top:20px}
}

.lvn-eyebrow{margin:0 0 16px;font:400 11px/1 var(--font-mono),ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;color:rgba(245,242,236,.5)}

/* reveal: each line rises out of its own mask */
.lvn-mask{display:block;overflow:hidden;padding-bottom:.12em;margin-bottom:-.12em}
.lvn-rise{display:block;transform:translate3d(0,115%,0);transition:transform .3s var(--ease)}
.lvn-root.is-open .lvn-rise{transform:none;transition:transform .75s var(--ease) calc(.14s + var(--i) * .05s)}

/* links */
.lvn-link{position:relative;display:block;width:100%;padding:4px 0;border:0;background:none;color:var(--paper);text-align:left;text-decoration:none;cursor:pointer;
  font:400 clamp(30px,3vw,40px)/1.15 var(--font-serif),Georgia,serif;letter-spacing:-.01em}
.lvn-link--draw{font-size:clamp(24px,2.2vw,30px);padding:6px 0}
.lvn-shift{display:block;transition:transform .45s var(--ease)}
.lvn-mark{position:absolute;left:0;top:calc(4px + .575em);margin-top:-7px;opacity:0;transform:translate3d(-8px,0,0);transition:transform .45s var(--ease),opacity .2s;display:block;line-height:0}
.lvn-link:hover .lvn-shift,.lvn-link:focus-visible .lvn-shift{transform:translate3d(26px,0,0)}
.lvn-link:hover .lvn-mark,.lvn-link:focus-visible .lvn-mark{opacity:1;transform:none}
.lvn-idx{margin-left:10px;font:400 11px/1 var(--font-mono),ui-monospace,monospace;color:rgba(245,242,236,.4);vertical-align:.9em;font-variant-numeric:tabular-nums}
.lvn-spec{display:block;margin-top:2px;font:400 12px/1.4 var(--font-mono),ui-monospace,monospace;color:rgba(245,242,236,.5);font-variant-numeric:tabular-nums;letter-spacing:0}

.lvn-copy{margin:0 0 20px;max-width:34ch;font:400 15px/1.5 var(--font-sans),system-ui,sans-serif;color:rgba(245,242,236,.7)}
.lvn-drawer-cta{display:inline-flex;align-items:center;gap:8px;height:42px;padding:0 18px;border-radius:6px;background:var(--paper);color:var(--ink);text-decoration:none;font:500 15px/1 var(--font-sans),system-ui,sans-serif;transition:background-color 150ms cubic-bezier(.2,0,0,1),color 150ms,transform 150ms}
.lvn-drawer-cta:hover{background:var(--accent);color:#fff}
.lvn-drawer-cta:active{transform:scale(.98)}
.lvn-mask:has(.lvn-drawer-cta){padding-bottom:4px}
.lvn-under{display:inline-block;margin-top:16px;color:rgba(245,242,236,.7);font:400 14px/1.4 var(--font-sans),system-ui,sans-serif;text-decoration:underline;text-underline-offset:4px;text-decoration-color:rgba(245,242,236,.3);transition:color 150ms,text-decoration-color 150ms}
.lvn-under:hover{color:var(--paper);text-decoration-color:var(--accent)}

@media (prefers-reduced-motion:reduce){
  .lvn-root *{transition-duration:.001ms !important;transition-delay:0s !important}
}
`;
