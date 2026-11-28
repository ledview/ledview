export interface DealerProfile {
  companyName: string;
  contactLine: string;
  primaryColorHex: string;
  logoDataUrl?: string;
  termsText: string;
  validityDate: string;
  quoteNumber: string;
  customerName: string;
}

const DEALER_PROFILE_KEY = "ledview_dealer_branding_v1";

export const DEFAULT_DEALER_PROFILE: DealerProfile = {
  companyName: "LedView Authorized Dealer",
  contactLine: "sales@ledview.example",
  primaryColorHex: "#B85028",
  termsText:
    "Quotation subject to final structural inspection, AC mains feeder confirmation, and supplier datasheet verification.",
  validityDate: "30 days from quote date",
  quoteNumber: "LV-2026-001",
  customerName: "Valued Client",
};

export function loadDealerProfile(): DealerProfile {
  if (typeof window === "undefined") {
    return DEFAULT_DEALER_PROFILE;
  }
  try {
    const raw = window.localStorage.getItem(DEALER_PROFILE_KEY);
    if (!raw) return DEFAULT_DEALER_PROFILE;
    const parsed = JSON.parse(raw) as Partial<DealerProfile>;
    return {
      ...DEFAULT_DEALER_PROFILE,
      ...parsed,
    };
  } catch {
    return DEFAULT_DEALER_PROFILE;
  }
}

export function saveDealerProfile(profile: DealerProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEALER_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace(/[^0-9a-fA-F]/g, "");
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length >= 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [184, 80, 40];
}
