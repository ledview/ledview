import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getBillingProvider,
  getDefaultProPlanId,
  isBillingEnabled,
} from "@/lib/billing";
import { checkRateLimit, getClientIp } from "@/lib/security/rateLimit";
import { createSupabaseServiceClient, getAuthenticatedUser } from "@/lib/supabase/server";

const subscribeSchema = z.object({
  planId: z.string().trim().min(4).max(120).optional(),
  totalCount: z.number().int().min(1).max(120).optional(),
});

export async function POST(req: NextRequest) {
  if (!isBillingEnabled()) {
    return NextResponse.json(
      { ok: false, error: "Paid billing is disabled while LedView is in beta." },
      { status: 503 }
    );
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`billing:subscribe:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: "Rate limited" }, { status: 429 });
  }

  const { user } = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ ok: false, error: "Sign in to start a subscription." }, { status: 401 });
  }

  try {
    const raw = await req.json();
    const parsed = subscribeSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Invalid subscription request." }, { status: 400 });
    }

    const planId = parsed.data.planId || getDefaultProPlanId();
    if (!planId) {
      return NextResponse.json(
        { ok: false, error: "Billing plan id is not configured in environment variables." },
        { status: 503 }
      );
    }

    const result = await getBillingProvider().createSubscription({
      userId: user.id,
      userEmail: user.email ?? undefined,
      planId,
      totalCount: parsed.data.totalCount,
    });

    const sb = createSupabaseServiceClient();
    if (sb) {
      await sb.from("subscriptions").upsert({
        user_id: user.id,
        provider: result.provider,
        provider_subscription_id: result.subscriptionId,
        plan_id: result.planId,
        plan_tier: "free",
        status: result.status,
      });
    }

    return NextResponse.json({ ok: true, subscription: result }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Subscription error." },
      { status: 400 }
    );
  }
}
