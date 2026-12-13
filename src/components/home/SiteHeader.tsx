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
    <header className="sticky top-0 z-40 px-3 sm:px-6 pt-3 pb-2 pointer-events-none">
      <div
        className={`pointer-events-auto mx-auto transition-all duration-300 ease-out flex items-center justify-between gap-4 px-4 sm:px-5 h-14 ${
          scrolled
            ? "max-w-[1040px] rounded-[12px] border border-[#DEDAD0] bg-[#FFFFFF]/95 shadow-[0_6px_20px_rgba(22,23,26,0.06)]"
            : "max-w-[1280px] rounded-[10px] border border-[#DEDAD0]/80 bg-[#FFFFFF]/90"
        }`}
      >
        <Link
          href="/"
          className="flex items-center gap-2.5 text-[#16171A] font-semibold tracking-tight text-[16px] shrink-0"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="2" y="3" width="20" height="14" stroke="#16171A" strokeWidth="1.75" />
            <path d="M2 10H22" stroke="#B85028" strokeWidth="1.25" />
            <path d="M9 3V17" stroke="#16171A" strokeWidth="1.25" />
            <path d="M15 3V17" stroke="#16171A" strokeWidth="1.25" />
            <path d="M6 21H18" stroke="#16171A" strokeWidth="1.75" />
          </svg>
          <span>LEDVIEW</span>
        </Link>

        <nav
          className="hidden md:flex items-center gap-6 text-[14px] text-[#4A4E55]"
          aria-label="Main"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="hover:text-[#16171A] transition-colors relative py-1"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/editor"
            prefetch={false}
            className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#16171A] text-[#F5F2EC] text-[13px] font-medium inline-flex items-center hover:opacity-90 transition-opacity"
          >
            Open the editor
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            className="md:hidden min-h-[38px] min-w-[38px] rounded-[6px] border border-[#DEDAD0] bg-[#F5F2EC] text-[#16171A] inline-flex items-center justify-center"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden pointer-events-auto mt-2 mx-auto max-w-[1280px] rounded-[10px] border border-[#DEDAD0] bg-[#FFFFFF] p-3 shadow-sm">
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
