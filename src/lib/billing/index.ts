import { RazorpayBillingProvider } from "./razorpay";
import type { BillingProvider } from "./types";

export function isBillingEnabled(): boolean {
  return process.env.BILLING_ENABLED?.trim().toLowerCase() === "true";
}

export function getBillingProvider(): BillingProvider {
  const configured = (process.env.BILLING_PROVIDER || "razorpay").trim().toLowerCase();
  switch (configured) {
    case "razorpay":
    default:
      return new RazorpayBillingProvider();
  }
}

export function getDefaultProPlanId(): string | null {
  const id = process.env.RAZORPAY_PRO_PLAN_ID?.trim();
  return id ? id : null;
}
