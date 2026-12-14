"use client";

/**
 * LedView motion kit — components. Paired with src/styles/lv-motion.css.
 */

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type ReactNode,
  type RefObject,
} from "react";

const useIso = typeof window !== "undefined" ? useLayoutEffect : useEffect;
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type RevealState = "idle" | "hidden" | "in";

function useRevealState(ref: RefObject<Element | null>, rootMargin = "0px 0px -10% 0px"): RevealState {
  const [state, setState] = useState<RevealState>("idle");
  useIso(() => {
    const el = ref.current;
    if (!el) return;
    if (reducedMotion() || el.getBoundingClientRect().top < window.innerHeight * 0.92) {
      setState("in");
      return;
    }
    setState("hidden");
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setState("in");
          io.disconnect();
        }
      },
      { rootMargin }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, rootMargin]);
  return state;
}

export function Reveal({
  as = "div",
  variant = "rise",
  delay = 0,
  className,
  style,
  children,
}: {
  as?: ElementType;
  variant?: "rise" | "rule" | "clip";
  /** stagger step, 1 = 80ms */
  delay?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const state = useRevealState(ref);
  const Tag = as as ElementType;
  return (
    <Tag
      ref={ref}
      data-lv={variant}
      data-state={state}
      className={className}
      style={{ ...style, ["--d" as string]: delay } as CSSProperties}
    >
      {children}
    </Tag>
  );
}

export function CountUp({
  value,
  decimals = 0,
  duration = 900,
  className = "",
}: {
  value: number;
  decimals?: number;
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(value);

  useIso(() => {
    const el = ref.current;
    if (!el || reducedMotion() || el.getBoundingClientRect().top < window.innerHeight * 0.92) return;
    setN(0);
    let raf = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const t0 = performance.now();
        const tick = (t: number) => {
          const p = Math.min(1, (t - t0) / duration);
          setN(value * (p === 1 ? 1 : 1 - Math.pow(2, -10 * p)));
          if (p < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { rootMargin: "0px 0px -10% 0px" }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, duration]);

  return (
    <span ref={ref} className={`lv-num ${className}`}>
      {n.toLocaleString("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}
    </span>
  );
}

export function ScrollProgress() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const h = document.documentElement.scrollHeight - window.innerHeight;
      const p = h > 0 ? Math.min(1, Math.max(0, window.scrollY / h)) : 0;
      if (ref.current) ref.current.style.transform = `scaleX(${p})`;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);
  return <div ref={ref} className="lv-progress" aria-hidden="true" />;
}

export function Accordion({
  q,
  children,
  defaultOpen = false,
}: {
  q: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="lv-acc-item">
      <button
        type="button"
        className="lv-acc-btn"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{q}</span>
        <span className="lv-plus" aria-hidden="true" />
      </button>
      <div id={id} role="region" className="lv-acc" data-open={open} inert={!open}>
        <div>{children}</div>
      </div>
    </div>
  );
}
