import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { PlanTierId } from "@/config/plans";
import { canCreateShareLink } from "@/lib/billing/gating";
import { checkRateLimitShared, getClientIp } from "@/lib/security/rateLimit";
import {
  createServerShare,
  ShareStorageUnavailableError,
} from "@/lib/share/serverShareStore";
import { createSupabaseAnonClient, getAuthenticatedUser } from "@/lib/supabase/server";

const createShareSchema = z.object({
  id: z.string().trim().min(22).max(128).optional(),
  dealerEmail: z.string().trim().email().max(180).optional(),
  projectJson: z.unknown().optional(),
  payload: z.object({
    title: z.string().trim().min(1).max(200),
    scaleBadge: z.string().trim().max(160).optional(),
    expiresAt: z.string().trim().max(64).optional(),
    dealerBranding: z
      .object({
        companyName: z.string().max(160),
        contactLine: z.string().max(200),
        primaryColorHex: z.string().max(32),
        logoDataUrl: z.string().max(600_000).optional(),
        quoteNumber: z.string().max(80).optional(),
        validityDate: z.string().max(40).optional(),
      })
      .optional(),
    beforeDataUrl: z.string().max(4_000_000),
    afterDayDataUrl: z.string().max(4_000_000),
    afterNightDataUrl: z.string().max(4_000_000),
    specs: z.object({
      productName: z.string().max(200),
      buildableSize: z.string().max(160),
      cabinets: z.string().max(160),
      areaM2: z.string().max(80),
      resolution: z.string().max(120),
      power: z.string().max(160),
      weight: z.string().max(120),
      dataPorts: z.string().max(160),
      viewingDistance: z.string().max(160),
      isTypical: z.boolean(),
    }),
  }),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await checkRateLimitShared(`share:create:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many share links created. Please wait a minute." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = createShareSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid share link payload." },
        { status: 400 }
      );
    }

    const { user, accessToken } = await getAuthenticatedUser(req);
    if (user && accessToken) {
      const sb = createSupabaseAnonClient(accessToken);
      if (sb) {
        const { data: profile } = await sb
          .from("profiles")
          .select("plan_tier")
          .eq("id", user.id)
          .maybeSingle();
        const tier: PlanTierId = profile?.plan_tier === "pro" ? "pro" : "free";
        const { count } = await sb
          .from("shares")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("revoked", false);

        const gate = canCreateShareLink(tier, count ?? 0);
        if (!gate.allowed) {
          return NextResponse.json(
            { ok: false, error: gate.reason, code: "PLAN_LIMIT" },
            { status: 403 }
          );
        }
      }
    }

    const { id, share } = await createServerShare({
      id: parsed.data.id,
      userId: user?.id ?? null,
      dealerEmail: parsed.data.dealerEmail ?? user?.email ?? null,
      projectJson: parsed.data.projectJson,
      payload: parsed.data.payload,
    });

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "") ||
      req.nextUrl.origin;

    return NextResponse.json(
      {
        ok: true,
        id,
        url: `${baseUrl}/share/${id}`,
        share,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof ShareStorageUnavailableError) {
      return NextResponse.json(
        { ok: false, error: err.message, code: "PRODUCTION_ENV_MISSING" },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { ok: false, error: "Unable to create share link." },
      { status: 400 }
    );
  }
}
