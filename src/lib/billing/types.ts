import type { PlanTierId } from "@/config/plans";

export interface CreateSubscriptionInput {
  userId: string;
  userEmail?: string;
  planId: string;
  totalCount?: number;
}

export interface CreateSubscriptionResult {
  provider: "razorpay";
  subscriptionId: string;
  planId: string;
  status: string;
  shortUrl?: string;
}

export interface ParsedWebhookSubscriptionUpdate {
  eventType: string;
  providerSubscriptionId: string;
  planId: string;
  userId?: string;
  targetTier: PlanTierId;
  status: string;
  currentEndIso?: string;
}

export interface BillingProvider {
  readonly name: "razorpay";
  createSubscription(input: CreateSubscriptionInput): Promise<CreateSubscriptionResult>;
  verifyWebhookSignature(rawBody: string, signature: string): boolean;
  parseWebhookEvent(payload: unknown): ParsedWebhookSubscriptionUpdate | null;
}
