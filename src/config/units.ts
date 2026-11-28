export type LengthUnit = "mm" | "m" | "ft-in";
export type AreaUnit = "m2" | "sqft";
export type NumberLocaleFormat = "en-IN" | "en-US";
export type CurrencyCode = "INR" | "USD" | "EUR" | "GBP" | "AED";

export interface UserSettings {
  lengthUnit: LengthUnit;
  areaUnit: AreaUnit;
  currency: CurrencyCode;
  numberFormat: NumberLocaleFormat;
  taxRatePct: number;
  viewingMultiplierMin: number;
  viewingMultiplierMax: number;
  defaultSparePct: number;
  brightnessPowerExponent: number;
}

export const USER_SETTINGS_STORAGE_KEY = "ledview_user_settings_v1";

export const DEFAULT_USER_SETTINGS: UserSettings = {
  lengthUnit: "mm",
  areaUnit: "m2",
  currency: "INR",
  numberFormat: "en-IN",
  taxRatePct: 18,
  viewingMultiplierMin: 2,
  viewingMultiplierMax: 3,
  defaultSparePct: 2,
  brightnessPowerExponent: 1.0,
};

export const MM_PER_FOOT = 304.8;
export const MM_PER_INCH = 25.4;
export const SQFT_PER_SQM = 10.7639104167;

export function mmToMeters(mm: number): number {
  return mm / 1000;
}

export function metersToMm(m: number): number {
  return m * 1000;
}

export function mmToTotalInches(mm: number): number {
  return mm / MM_PER_INCH;
}

export function inchesToMm(inches: number): number {
  return inches * MM_PER_INCH;
}

export function mmToFtIn(mm: number): { feet: number; inches: number } {
  const totalIn = Math.max(0, mm / MM_PER_INCH);
  let feet = Math.floor(totalIn / 12);
  let inches = Number((totalIn - feet * 12).toFixed(2));
  if (inches >= 12) {
    feet += 1;
    inches = 0;
  }
  return { feet, inches };
}

export function ftInToMm(feet: number, inches: number): number {
  return (feet * 12 + inches) * MM_PER_INCH;
}

export function sqmToSqft(m2: number): number {
  return m2 * SQFT_PER_SQM;
}

export function sqftToSqm(sqft: number): number {
  return sqft / SQFT_PER_SQM;
}

export function formatNumberLocale(
  value: number,
  locale: NumberLocaleFormat = "en-IN",
  maxDecimals = 2
): string {
  if (!Number.isFinite(value)) return "0";
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: maxDecimals,
    minimumFractionDigits: 0,
  }).format(value);
}

export function formatLength(
  mm: number,
  unit: LengthUnit = "mm",
  locale: NumberLocaleFormat = "en-IN"
): string {
  if (unit === "m") {
    return `${formatNumberLocale(mmToMeters(mm), locale, 2)} m`;
  }
  if (unit === "ft-in") {
    const { feet, inches } = mmToFtIn(mm);
    return `${feet}' ${Number(inches.toFixed(1))}"`;
  }
  return `${formatNumberLocale(Math.round(mm), locale, 0)} mm`;
}

export function formatDimensionsPair(
  wMm: number,
  hMm: number,
  unit: LengthUnit = "mm",
  locale: NumberLocaleFormat = "en-IN"
): string {
  if (unit === "m") {
    return `${formatNumberLocale(mmToMeters(wMm), locale, 2)} × ${formatNumberLocale(mmToMeters(hMm), locale, 2)} m`;
  }
  if (unit === "ft-in") {
    return `${formatLength(wMm, "ft-in", locale)} × ${formatLength(hMm, "ft-in", locale)}`;
  }
  return `${formatNumberLocale(Math.round(wMm), locale, 0)} × ${formatNumberLocale(Math.round(hMm), locale, 0)} mm`;
}

export function formatArea(
  areaM2: number,
  unit: AreaUnit = "m2",
  locale: NumberLocaleFormat = "en-IN"
): string {
  if (unit === "sqft") {
    return `${formatNumberLocale(sqmToSqft(areaM2), locale, 2)} sq ft`;
  }
  return `${formatNumberLocale(areaM2, locale, 2)} m²`;
}

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
  AED: "AED ",
};

export function formatCurrencyAmount(
  amount: number,
  currency: CurrencyCode = "INR",
  locale: NumberLocaleFormat = "en-IN"
): string {
  const sym = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  return `${sym}${new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0)}`;
}

export function loadUserSettings(): UserSettings {
  if (typeof window === "undefined") return DEFAULT_USER_SETTINGS;
  try {
    const raw = window.localStorage.getItem(USER_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_USER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      ...DEFAULT_USER_SETTINGS,
      ...parsed,
      taxRatePct:
        typeof parsed.taxRatePct === "number" && Number.isFinite(parsed.taxRatePct) && parsed.taxRatePct >= 0
          ? parsed.taxRatePct
          : DEFAULT_USER_SETTINGS.taxRatePct,
    };
  } catch {
    return DEFAULT_USER_SETTINGS;
  }
}

export function saveUserSettings(next: UserSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(USER_SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}
