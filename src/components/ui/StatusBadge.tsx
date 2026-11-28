"use client";

import React from "react";
import { CheckCircle2, AlertTriangle, XCircle, Info } from "lucide-react";

export type StatusTone = "ok" | "warn" | "bad" | "neutral";

export interface StatusBadgeProps {
  tone: StatusTone;
  label: string;
  detail?: string;
  theme?: "light" | "dark";
  className?: string;
}

const ICONS: Record<StatusTone, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  ok: CheckCircle2,
  warn: AlertTriangle,
  bad: XCircle,
  neutral: Info,
};

export function StatusBadge({
  tone,
  label,
  detail,
  theme = "light",
  className = "",
}: StatusBadgeProps) {
  const Icon = ICONS[tone];

  const toneStyle =
    theme === "dark"
      ? {
          ok: "border-[var(--ok)]/40 bg-[var(--raised)] text-[var(--ok)]",
          warn: "border-[var(--warn)]/40 bg-[var(--raised)] text-[var(--warn)]",
          bad: "border-[var(--bad)]/40 bg-[var(--raised)] text-[var(--bad)]",
          neutral: "border-[var(--edge)] bg-[var(--raised)] text-[var(--text-2)]",
        }[tone]
      : {
          ok: "border-[var(--ok)]/40 bg-[var(--surface)] text-[var(--ok)]",
          warn: "border-[var(--warn)]/40 bg-[var(--surface)] text-[var(--warn)]",
          bad: "border-[var(--bad)]/40 bg-[var(--surface)] text-[var(--bad)]",
          neutral: "border-[var(--line)] bg-[var(--surface)] text-[var(--ink-2)]",
        }[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border text-[13px] font-medium leading-tight ${toneStyle} ${className}`}
    >
      <Icon className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      <span>{label}</span>
      {detail && <span className="font-normal opacity-90">{detail}</span>}
    </span>
  );
}
