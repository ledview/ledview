import crypto from "node:crypto";
import type { PlanTierId } from "@/config/plans";
import type {
  BillingProvider,
  CreateSubscriptionInput,
  CreateSubscriptionResult,
  ParsedWebhookSubscriptionUpdate,
} from "./types";

interface RazorpaySubscriptionEntity {
  id?: string;
  plan_id?: string;
  status?: string;
  current_end?: number | null;
  short_url?: string;
  notes?: Record<string, string>;
}

interface RazorpayWebhookBody {
  event?: string;
  payload?: {
    subscription?: {
      entity?: RazorpaySubscriptionEntity;
    };
  };
}

export function computeRazorpayHmacHex(rawBody: string, webhookSecret: string): string {
  return crypto.createHmac("sha256", webhookSecret).update(rawBody, "utf8").digest("hex");
}

export function verifyRazorpaySignature(
  rawBody: string,
  signatureHeader: string,
  webhookSecret: string
): boolean {
  if (!rawBody || !signatureHeader || !webhookSecret) return false;
  const expected = computeRazorpayHmacHex(rawBody, webhookSecret);
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signatureHeader.trim(), "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function mapRazorpayEventToTier(eventType: string, status: string): PlanTierId {
  const activeEvents = new Set([
    "subscription.activated",
    "subscription.charged",
    "subscription.resumed",
  ]);
  if (activeEvents.has(eventType)) return "pro";
  if (eventType === "subscription.authenticated" && status === "active") return "pro";
  return "free";
}

export class RazorpayBillingProvider implements BillingProvider {
  readonly name = "razorpay" as const;

  private getCredentials(): { keyId: string; keySecret: string } {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim() || "";
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || "";
    if (!keyId || !keySecret) {
      throw new Error("Razorpay API credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured.");
    }
    return { keyId, keySecret };
  }

  private getWebhookSecret(): string {
    return process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "";
  }

  async createSubscription(input: CreateSubscriptionInput): Promise<CreateSubscriptionResult> {
    const { keyId, keySecret } = this.getCredentials();
    const authToken = Buffer.from(`${keyId}:${keySecret}`, "utf8").toString("base64");

    const response = await fetch("https://api.razorpay.com/v1/subscriptions", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        plan_id: input.planId,
        total_count: input.totalCount ?? 12,
        customer_notify: 1,
        notes: {
          user_id: input.userId,
          ...(input.userEmail ? { email: input.userEmail } : {}),
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Razorpay subscription creation failed (${response.status}): ${errText.slice(0, 200)}`);
    }

    const entity = (await response.json()) as RazorpaySubscriptionEntity;
    if (!entity.id) {
      throw new Error("Razorpay response did not return a subscription id.");
    }

    return {
      provider: "razorpay",
      subscriptionId: entity.id,
      planId: entity.plan_id || input.planId,
      status: entity.status || "created",
      shortUrl: entity.short_url,
    };
  }

  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    const secret = this.getWebhookSecret();
    return verifyRazorpaySignature(rawBody, signature, secret);
  }

  parseWebhookEvent(payload: unknown): ParsedWebhookSubscriptionUpdate | null {
    if (!payload || typeof payload !== "object") return null;
    const body = payload as RazorpayWebhookBody;
    const eventType = body.event?.trim() || "";
    const entity = body.payload?.subscription?.entity;
    if (!eventType.startsWith("subscription.") || !entity?.id) {
      return null;
    }

    const status = entity.status || "unknown";
    const currentEndIso =
      typeof entity.current_end === "number" && entity.current_end > 0
        ? new Date(entity.current_end * 1000).toISOString()
        : undefined;

    return {
      eventType,
      providerSubscriptionId: entity.id,
      planId: entity.plan_id || "",
      userId: entity.notes?.user_id,
      targetTier: mapRazorpayEventToTier(eventType, status),
      status,
      currentEndIso,
    };
  }
}
