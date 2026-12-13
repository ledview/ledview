"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

const NAV_LINKS = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#calculator", label: "Calculator" },
  { href: "#what-you-get", label: "What you get" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
] as const;

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 36);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="sticky top-0 z-40 px-4 sm:px-8 pt-4 pb-2 pointer-events-none">
      <div
        className={`pointer-events-auto mx-auto transition-all duration-300 ease-out flex items-center justify-between gap-4 px-5 h-[54px] rounded-full border border-[#DEDAD0] bg-[#FFFFFF]/95 shadow-[0_6px_22px_rgba(22,23,26,0.06)] ${
          scrolled ? "max-w-[1040px]" : "max-w-[1240px]"
        }`}
      >
        <Link
          href="/"
          className="flex items-center gap-2.5 text-[#16171A] font-semibold tracking-tight text-[15px] shrink-0"
        >
          {/* Crisp 4x4 LED matrix mark matching concept */}
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            {[0, 1, 2, 3].map((r) =>
              [0, 1, 2, 3].map((c) => {
                const dark = (r + c) % 2 === 0 || (r === 1 && c === 2);
                return (
                  <rect
                    key={`${r}-${c}`}
                    x={1 + c * 4.75}
                    y={1 + r * 4.75}
                    width="3.2"
                    height="3.2"
                    rx="0.5"
                    fill="#16171A"
                    opacity={dark ? 0.95 : 0.35}
                  />
                );
              })
            )}
          </svg>
          <span>LEDVIEW</span>
        </Link>

        <nav
          className="hidden md:flex items-center gap-7 text-[14px] text-[#4A4E55]"
          aria-label="Main"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="hover:text-[#16171A] transition-colors py-1"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/editor"
            prefetch={false}
            className="min-h-[38px] px-5 py-1.5 rounded-full bg-[#16171A] text-[#F5F2EC] text-[13px] font-medium inline-flex items-center hover:opacity-90 transition-opacity"
          >
            Open the editor
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            className="md:hidden min-h-[38px] min-w-[38px] rounded-full border border-[#DEDAD0] bg-[#F5F2EC] text-[#16171A] inline-flex items-center justify-center"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden pointer-events-auto mt-2 mx-auto max-w-[1240px] rounded-[12px] border border-[#DEDAD0] bg-[#FFFFFF] p-3 shadow-sm">
          <nav className="flex flex-col gap-1 text-[15px]" aria-label="Mobile">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2.5 rounded-[6px] text-[#16171A] hover:bg-[#F5F2EC]"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
