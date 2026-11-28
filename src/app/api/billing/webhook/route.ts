import { NextRequest, NextResponse } from "next/server";
import { getBillingProvider, isBillingEnabled } from "@/lib/billing";
import {
  hasProcessedWebhookEvent,
  markProcessedWebhookEvent,
} from "@/lib/billing/idempotency";
import { captureError } from "@/lib/monitoring/reporter";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  if (!isBillingEnabled()) {
    return NextResponse.json(
      { ok: false, error: "Billing webhooks are disabled while BILLING_ENABLED is false." },
      { status: 503 }
    );
  }

  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature") || "";
    const eventId = req.headers.get("x-razorpay-event-id")?.trim() || "";

    const provider = getBillingProvider();
    if (!provider.verifyWebhookSignature(rawBody, signature)) {
      return NextResponse.json({ ok: false, error: "Invalid webhook signature." }, { status: 401 });
    }

    if (eventId && hasProcessedWebhookEvent(eventId)) {
      return NextResponse.json({ ok: true, deduplicated: true }, { status: 200 });
    }

    const parsedJson = JSON.parse(rawBody) as unknown;
    const update = provider.parseWebhookEvent(parsedJson);
    if (!update) {
      return NextResponse.json({ ok: true, ignored: true }, { status: 200 });
    }

    if (eventId) {
      markProcessedWebhookEvent(eventId);
    }

    const sb = createSupabaseServiceClient();
    if (sb) {
      if (eventId) {
        const { data: existing } = await sb
          .from("webhook_events")
          .select("event_id")
          .eq("event_id", eventId)
          .maybeSingle();
        if (existing) {
          return NextResponse.json({ ok: true, deduplicated: true }, { status: 200 });
        }
        await sb.from("webhook_events").insert({
          event_id: eventId,
          provider: provider.name,
          event_type: update.eventType,
        });
      }

      if (update.userId) {
        await sb
          .from("profiles")
          .update({ plan_tier: update.targetTier, updated_at: new Date().toISOString() })
          .eq("id", update.userId);
        await sb.from("subscriptions").upsert({
          user_id: update.userId,
          provider: provider.name,
          provider_subscription_id: update.providerSubscriptionId,
          plan_id: update.planId,
          plan_tier: update.targetTier,
          status: update.status,
          current_end: update.currentEndIso ?? null,
          updated_at: new Date().toISOString(),
        });
      }
    }

    return NextResponse.json({ ok: true, update }, { status: 200 });
  } catch (err) {
    captureError(err, { route: "/api/billing/webhook", action: "process" });
    return NextResponse.json({ ok: false, error: "Malformed webhook payload." }, { status: 400 });
  }
}
