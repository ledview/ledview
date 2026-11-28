"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  fetchShareById,
  recordLocalShareDecision,
  type SharePayload,
} from "@/lib/share/shareStorage";
import { logTimingEvent } from "@/lib/analytics/timingEvents";
import {
  Sun,
  Moon,
  MoveHorizontal,
  ShieldAlert,
  CheckCircle2,
  MessageSquare,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { computeBuild } from "@/lib/hardware/build";
import { DEFAULT_CATALOG } from "@/lib/hardware/catalog";
import { WallElevationSvg } from "@/components/drawings/WallElevationSvg";
import { SitePhotoPlaceholderSvg } from "@/components/drawings/DocumentPreviewTabs";
import type { ScreenShapeType } from "@/types/editor";

function buildDemoSharePayload(): SharePayload {
  return {
    id: "demo",
    createdAt: "2026-01-15T10:00:00.000Z",
    expiresAt: "2027-01-15T10:00:00.000Z",
    revoked: false,
    title: "Commercial Exterior Facade — Proposed LED Wall (Demo)",
    scaleBadge: "True-to-scale elevation · Rev A",
    beforeDataUrl: "plan:typical-outdoor-p4:7680:2880:flat",
    afterDayDataUrl: "plan:typical-outdoor-p4:7680:2880:flat",
    afterNightDataUrl: "plan:typical-outdoor-p4:7680:2880:flat",
    specs: {
      productName: "Outdoor Mid 960 (P4) · Typical",
      buildableSize: "7,680 × 2,880 mm (25.2 × 9.4 ft)",
      cabinets: "8 × 3 (24 cabinets)",
      areaM2: "22.12 m² (238.1 sq ft)",
      resolution: "1,920 × 720 px",
      power: "Max 15.36 kW / Typ 5.38 kW",
      weight: "672 kg (incl. 10% frame)",
      dataPorts: "3 ports (1 controller)",
      viewingDistance: "4.0 m min · 8.0–12.0 m comfortable",
      isTypical: true,
    },
  };
}

function parsePlanSpec(dataUrl: string): {
  productId: string;
  widthMm: number;
  heightMm: number;
  shape: ScreenShapeType;
} | null {
  if (!dataUrl.startsWith("plan:")) return null;
  const parts = dataUrl.split(":");
  if (parts.length < 4) {
    return {
      productId: "typical-outdoor-p4",
      widthMm: 7680,
      heightMm: 2880,
      shape: "flat",
    };
  }
  return {
    productId: parts[1] || "typical-outdoor-p4",
    widthMm: Math.max(500, Number(parts[2]) || 7680),
    heightMm: Math.max(500, Number(parts[3]) || 2880),
    shape: (parts[4] as ScreenShapeType) || "flat",
  };
}

interface SharePortalClientProps {
  routeShareId?: string;
}

export function SharePortalClient({ routeShareId }: SharePortalClientProps) {
  const [share, setShare] = useState<SharePayload | null>(null);
  const [status, setStatus] = useState<"loading" | "found" | "not_found" | "revoked" | "expired">(
    "loading"
  );
  const [timeOfDay, setTimeOfDay] = useState<"day" | "night">("day");
  const [sliderPct, setSliderPct] = useState<number>(65);
  const [decisionStatus, setDecisionStatus] = useState<"idle" | "approved" | "changes">("idle");
  const [customerName, setCustomerName] = useState("");
  const [decisionNote, setDecisionNote] = useState("");
  const [decisionSubmittedAt, setDecisionSubmittedAt] = useState<string | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [submittingDecision, setSubmittingDecision] = useState(false);

  useEffect(() => {
    let active = true;
    const search = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const isDemoParam = search?.get("demo") === "1";
    const id = routeShareId || search?.get("id") || (isDemoParam ? "demo" : null);

    if (!id) {
      setStatus("not_found");
      return;
    }

    if (id === "demo") {
      setShare(buildDemoSharePayload());
      setStatus("found");
      return;
    }

    void fetchShareById(id).then((res) => {
      if (!active) return;
      if (res.status !== "found" || !res.share) {
        if (res.share) setShare(res.share);
        setStatus(res.status);
        return;
      }
      setShare(res.share);
      setStatus("found");
      logTimingEvent("share_opened");
      if (res.share.approval) {
        setDecisionStatus(res.share.approval.decision);
        setCustomerName(res.share.approval.name);
        setDecisionNote(res.share.approval.comment);
        setDecisionSubmittedAt(res.share.approval.submittedAt);
      }
    });

    return () => {
      active = false;
    };
  }, [routeShareId]);

  if (status === "not_found") {
    return (
      <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex flex-col items-center justify-center p-6 font-sans text-[17px]">
        <div className="max-w-md w-full bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-8 text-center">
          <ShieldAlert className="size-8 text-[var(--accent)] mx-auto mb-3" strokeWidth={1.5} />
          <h1 className="text-xl font-semibold mb-2">Share link not found</h1>
          <p className="text-[15px] text-[var(--ink-2)] mb-6">
            This LedView mockup link may have expired or been cleared from this browser.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-[6px] bg-[var(--ink)] text-[var(--paper)] text-[14px] font-medium hover:opacity-90"
          >
            Back to LedView
          </Link>
        </div>
      </div>
    );
  }

  if (status === "revoked") {
    return (
      <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex flex-col items-center justify-center p-6 font-sans text-[17px]">
        <div className="max-w-md w-full bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-8 text-center">
          <ShieldAlert className="size-8 text-[var(--bad)] mx-auto mb-3" strokeWidth={1.5} />
          <h1 className="text-xl font-semibold mb-2">Link Revoked</h1>
          <p className="text-[15px] text-[var(--ink-2)]">
            This customer preview link has been revoked by the dealer.
          </p>
        </div>
      </div>
    );
  }

  if (status === "expired" || (share?.expiresAt && new Date(share.expiresAt).getTime() < Date.now())) {
    return (
      <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex flex-col items-center justify-center p-6 font-sans text-[17px]">
        <div className="max-w-md w-full bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-8 text-center">
          <ShieldAlert className="size-8 text-[var(--warn)] mx-auto mb-3" strokeWidth={1.5} />
          <h1 className="text-xl font-semibold mb-2">Proposal link expired</h1>
          <p className="text-[15px] text-[var(--ink-2)]">
            {share?.expiresAt
              ? `This preview expired on ${share.expiresAt.slice(0, 10)}. Request an updated link from your dealer.`
              : "This preview link has expired. Request an updated link from your dealer."}
          </p>
        </div>
      </div>
    );
  }

  if (!share || status === "loading") {
    return (
      <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] flex items-center justify-center font-sans text-[15px]">
        Loading proposal view...
      </div>
    );
  }

  const handleSubmitDecision = async (decision: "approved" | "changes") => {
    const cleanName = customerName.trim() || "Client Reviewer";
    if (share.id === "demo") {
      setDecisionStatus(decision);
      setCustomerName(cleanName);
      setDecisionSubmittedAt(new Date().toISOString());
      return;
    }
    setSubmittingDecision(true);
    setDecisionError(null);
    try {
      const res = await fetch("/api/share/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shareId: share.id,
          decision,
          name: cleanName,
          comment: decisionNote.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        approval?: { decision: "approved" | "changes"; name: string; comment: string; submittedAt: string };
      };
      if (!res.ok || !data.ok) {
        setDecisionError(data.error ?? "Could not save response. Please try again.");
        return;
      }
      const approval = data.approval ?? {
        decision,
        name: cleanName,
        comment: decisionNote.trim(),
        submittedAt: new Date().toISOString(),
      };
      recordLocalShareDecision(share.id, approval);
      setDecisionStatus(approval.decision);
      setDecisionSubmittedAt(approval.submittedAt);
      logTimingEvent("share_approved", { decision: approval.decision });
    } catch {
      const fallbackApproval = {
        decision,
        name: cleanName,
        comment: decisionNote.trim(),
        submittedAt: new Date().toISOString(),
      };
      recordLocalShareDecision(share.id, fallbackApproval);
      setDecisionStatus(decision);
      setDecisionSubmittedAt(fallbackApproval.submittedAt);
    } finally {
      setSubmittingDecision(false);
    }
  };

  const afterSrc = timeOfDay === "day" ? share.afterDayDataUrl : share.afterNightDataUrl;
  const planSpec = parsePlanSpec(afterSrc) ?? parsePlanSpec(share.beforeDataUrl);
  const planBuildSheet = planSpec
    ? computeBuild({
        product: DEFAULT_CATALOG.find((p) => p.id === planSpec.productId) ?? DEFAULT_CATALOG[0],
        targetWidthMm: planSpec.widthMm,
        targetHeightMm: planSpec.heightMm,
        lightingEnv: timeOfDay === "night" ? "indoor_dark" : "outdoor_shade",
        shape: planSpec.shape,
      })
    : null;
  const brand = share.dealerBranding;

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)] font-sans text-[17px]">
      <header className="border-b border-[var(--line)] bg-[var(--surface)] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {brand?.logoDataUrl && brand.logoDataUrl.startsWith("data:image/") && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={brand.logoDataUrl}
              alt={brand.companyName}
              className="w-10 h-10 object-contain rounded-[6px] border border-[var(--line)]"
            />
          )}
          <div>
            <span className="text-[13px] font-medium uppercase tracking-wider text-[#9A3D1A] block">
              {brand?.companyName ? `${brand.companyName} · Client Preview` : "LedView Client Preview · View Only"}
            </span>
            <h1 className="text-xl font-semibold text-[var(--ink)]">{share.title}</h1>
            {(brand?.contactLine || share.expiresAt) && (
              <p className="text-[13px] text-[var(--ink-2)]">
                {brand?.contactLine ? `${brand.contactLine}${brand.quoteNumber ? ` · Ref ${brand.quoteNumber}` : ""}` : ""}
                {brand?.contactLine && share.expiresAt ? " · " : ""}
                {share.expiresAt ? `Valid until ${share.expiresAt.slice(0, 10)}` : ""}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {share.scaleBadge && <StatusBadge tone="neutral" label={share.scaleBadge} />}

          <div className="inline-flex rounded-[6px] border border-[var(--line)] bg-[var(--paper)] p-1 gap-1">
            <button
              type="button"
              onClick={() => setTimeOfDay("day")}
              className={`min-h-[40px] px-3.5 py-2 rounded-[6px] text-[14px] font-medium flex items-center gap-1.5 transition-colors duration-150 ${
                timeOfDay === "day"
                  ? "bg-[var(--ink)] text-[var(--paper)]"
                  : "text-[var(--ink-2)] hover:text-[var(--ink)]"
              }`}
            >
              <Sun className="size-4" strokeWidth={1.5} />
              <span>Day</span>
            </button>
            <button
              type="button"
              onClick={() => setTimeOfDay("night")}
              className={`min-h-[40px] px-3.5 py-2 rounded-[6px] text-[14px] font-medium flex items-center gap-1.5 transition-colors duration-150 ${
                timeOfDay === "night"
                  ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                  : "text-[var(--ink-2)] hover:text-[var(--ink)]"
              }`}
            >
              <Moon className="size-4" strokeWidth={1.5} />
              <span>Night</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6 space-y-6">
        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] overflow-hidden">
          {planBuildSheet ? (
            <div className="relative w-full aspect-[16/10] bg-[var(--paper)] select-none overflow-hidden">
              {/* After layer (Proposed LED elevation) */}
              <div className="absolute inset-0 flex items-center justify-center p-2 sm:p-4 bg-[var(--paper)]">
                <WallElevationSvg
                  buildSheet={planBuildSheet}
                  shape={planSpec?.shape ?? "flat"}
                  layer="size"
                  theme={timeOfDay === "night" ? "dark" : "paper"}
                  drawingCode="LV-SHARE"
                  svgTestId="share-elevation-svg"
                />
              </div>
              {/* Before layer (Customer site / blank bay schematic) */}
              <div
                className="absolute inset-0 flex items-center justify-center p-2 sm:p-4 bg-[var(--paper)] overflow-hidden pointer-events-none"
                style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
              >
                <SitePhotoPlaceholderSvg
                  label="Customer site photo"
                  subtitle="Before LED wall installation · Move slider to compare"
                />
              </div>

              <div
                className="absolute top-0 bottom-0 w-px bg-[var(--ink)] pointer-events-none"
                style={{ left: `${sliderPct}%` }}
              >
                <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 size-8 rounded-[6px] bg-[var(--ink)] text-[var(--surface)] border border-[var(--surface)] flex items-center justify-center">
                  <MoveHorizontal className="size-4" strokeWidth={1.5} />
                </div>
              </div>

              <span className="absolute top-3 left-3 bg-[var(--ink)] text-[var(--surface)] text-[12px] font-medium uppercase px-2.5 py-1 rounded-[6px]">
                Before
              </span>
              <span className="absolute top-3 right-3 bg-[var(--accent)] text-[var(--accent-ink)] text-[12px] font-medium uppercase px-2.5 py-1 rounded-[6px]">
                After ({timeOfDay})
              </span>

              <input
                type="range"
                min={0}
                max={100}
                value={sliderPct}
                onChange={(e) => setSliderPct(Number(e.target.value))}
                aria-label="Before and after comparison slider"
                className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
              />
            </div>
          ) : (
            <div className="relative w-full aspect-video bg-[var(--ink)] select-none overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={afterSrc}
                alt="After LED installation"
                className="absolute inset-0 w-full h-full object-contain pointer-events-none"
              />
              <div
                className="absolute inset-0 overflow-hidden pointer-events-none"
                style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={share.beforeDataUrl}
                  alt="Site before LED installation"
                  className="w-full h-full object-contain"
                />
              </div>

              <div
                className="absolute top-0 bottom-0 w-px bg-[var(--surface)] pointer-events-none"
                style={{ left: `${sliderPct}%` }}
              >
                <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 size-8 rounded-[6px] bg-[var(--ink)] text-[var(--surface)] border border-[var(--surface)] flex items-center justify-center">
                  <MoveHorizontal className="size-4" strokeWidth={1.5} />
                </div>
              </div>

              <span className="absolute top-3 left-3 bg-[var(--ink)] text-[var(--surface)] text-[12px] font-medium uppercase px-2.5 py-1 rounded-[6px]">
                Before
              </span>
              <span className="absolute top-3 right-3 bg-[var(--accent)] text-[var(--accent-ink)] text-[12px] font-medium uppercase px-2.5 py-1 rounded-[6px]">
                After ({timeOfDay})
              </span>

              <input
                type="range"
                min={0}
                max={100}
                value={sliderPct}
                onChange={(e) => setSliderPct(Number(e.target.value))}
                aria-label="Before and after comparison slider"
                className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
              />
            </div>
          )}
        </section>

        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-[15px] font-semibold uppercase tracking-wider text-[var(--ink)]">
              Buildable Hardware Specification
            </h2>
            {share.specs.isTypical && (
              <StatusBadge tone="warn" label="Typical spec" detail="— confirm with supplier datasheet" />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[14px]">
            {[
              ["Selected Product", share.specs.productName],
              ["Buildable Size", share.specs.buildableSize],
              ["Cabinet Matrix", share.specs.cabinets],
              ["Active Area", share.specs.areaM2],
              ["Native Resolution", share.specs.resolution],
              ["Electrical Power", share.specs.power],
              ["Total Weight", share.specs.weight],
              ["Data & Control", share.specs.dataPorts],
              ["Viewing Distance", share.specs.viewingDistance],
            ].map(([label, val]) => (
              <div
                key={label}
                className="flex items-center justify-between gap-4 border-b border-[var(--line)] py-2.5"
              >
                <span className="text-[var(--ink-2)] font-medium">{label}</span>
                <span className="spec-num text-right text-[var(--ink)] font-semibold">{val}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--ink)]">Design sign-off</h2>
              <p className="text-[14px] text-[var(--ink-2)]">
                Confirm this wall size and placement with your dealer, or request a revision.
              </p>
            </div>
            {decisionStatus !== "idle" && (
              <StatusBadge
                tone={decisionStatus === "approved" ? "ok" : "warn"}
                label={decisionStatus === "approved" ? "Approved" : "Changes requested"}
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              aria-label="Your name"
              placeholder="Your name (e.g. Priya Sharma)"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="min-h-[42px] rounded-[6px] border border-[var(--line)] bg-[var(--surface)] px-3 text-[14px] text-[var(--ink)] placeholder:text-[var(--ink-2)]"
            />
            <input
              type="text"
              aria-label="Comments for dealer"
              placeholder="Optional comment (e.g., shift 300 mm left)"
              value={decisionNote}
              onChange={(e) => setDecisionNote(e.target.value)}
              className="min-h-[42px] rounded-[6px] border border-[var(--line)] bg-[var(--surface)] px-3 text-[14px] text-[var(--ink)] placeholder:text-[var(--ink-2)]"
            />
          </div>
          {decisionError && (
            <p className="text-[13px] text-[var(--bad)] font-medium">{decisionError}</p>
          )}
          {decisionSubmittedAt && (
            <p className="text-[13px] text-[var(--ink-2)]">
              Recorded by <strong>{customerName || "Client Reviewer"}</strong> at{" "}
              {new Date(decisionSubmittedAt).toLocaleString()}
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={submittingDecision}
              onClick={() => handleSubmitDecision("approved")}
              className="min-h-[42px] px-4 py-2 rounded-[6px] bg-[var(--accent)] text-[var(--accent-ink)] text-[14px] font-medium inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="size-4" strokeWidth={1.5} />
              <span>Approve this design</span>
            </button>
            <button
              type="button"
              disabled={submittingDecision}
              onClick={() => handleSubmitDecision("changes")}
              className="min-h-[42px] px-4 py-2 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] text-[14px] font-medium inline-flex items-center justify-center gap-2 hover:bg-[var(--paper)] disabled:opacity-60 cursor-pointer"
            >
              <MessageSquare className="size-4" strokeWidth={1.5} />
              <span>Request changes</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
