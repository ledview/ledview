export type PlanTierId = "free" | "pro";

export interface PlanDefinition {
  id: PlanTierId;
  name: string;
  tagline: string;
  priceMonthlyInr: number | null;
  priceMonthlyUsd: number | null;
  limits: {
    maxSavedProjects: number | null;
    watermarkOnExports: boolean;
    maxShareLinks: number | null;
    multiScreenEnabled: boolean;
    customLogoOnPdf: boolean;
    dxfAndZipExports: boolean;
  };
  features: string[];
}

export const PLANS: Record<PlanTierId, PlanDefinition> = {
  free: {
    id: "free",
    name: "Dealer Beta",
    tagline: "Build mockups and quotes in your browser while plans are in beta.",
    priceMonthlyInr: null,
    priceMonthlyUsd: null,
    limits: {
      maxSavedProjects: 5,
      watermarkOnExports: true,
      maxShareLinks: 10,
      multiScreenEnabled: true,
      customLogoOnPdf: true,
      dxfAndZipExports: true,
    },
    features: [
      "All 5 LED wall shapes (Flat, Curved, Column, Corner, Custom)",
      "Real cabinet snapping, power circuits & port calculations",
      "Customer share links with Day/Night and Before/After toggle",
      "A4 proposal PDF, elevation SVG/DXF & procurement exports",
    ],
  },
  pro: {
    id: "pro",
    name: "Dealer Pro",
    tagline: "Unlimited saved quotes, unbranded customer PDFs & email approvals.",
    priceMonthlyInr: null,
    priceMonthlyUsd: null,
    limits: {
      maxSavedProjects: null,
      watermarkOnExports: false,
      maxShareLinks: null,
      multiScreenEnabled: true,
      customLogoOnPdf: true,
      dxfAndZipExports: true,
    },
    features: [
      "Unlimited cloud-saved projects and supplier catalogs",
      "Unbranded dealer PDFs & share links with customer approvals",
      "Good / Better / Best pitch comparison exports",
      "Priority email notifications and account backups",
    ],
  },
};

export function getPlanDefinition(tier: PlanTierId = "free"): PlanDefinition {
  return PLANS[tier] ?? PLANS.free;
}

export function isBetaPricingActive(): boolean {
  return PLANS.free.priceMonthlyInr === null && PLANS.pro.priceMonthlyInr === null;
}
