export type ProductEnvironment = "indoor" | "outdoor" | "transparent" | "flexible";

export interface DimensionsMm {
  w: number;
  h: number;
}

export interface DimensionsPx {
  w: number;
  h: number;
}

export interface Product {
  id: string;
  name: string;
  brand: string;
  environment: ProductEnvironment;
  cabinetMm: DimensionsMm;
  cabinetPx: DimensionsPx;
  /** Derived as cabinetMm.w / cabinetPx.w */
  pitchMm: number;
  nits: number;
  kgPerCabinet: number;
  maxWattsPerCabinet: number;
  /** Default 0.35 */
  avgPowerFactor: number;
  ip: string;
  minCurveRadiusM?: number;
  /** Maximum mechanical lock angle per cabinet in degrees (default 7.5°) */
  maxLockAngleDeg?: number;
  /** Optional physical cap on cabinets per data port chain (controller/product limit) */
  maxCabinetsPerChain?: number;
  /** Optional PSU count per cabinet defined in datasheet */
  powerSuppliesPerCabinet?: number;
  /** Internal dealer cost/price per cabinet, never shown to customers */
  pricePerCabinet?: number;
  /** Optional internal dealer price per sq ft */
  pricePerSqFt?: number;
  /** Optional internal dealer price per m² */
  pricePerSqM?: number;
  currency: string;
  /** True for seeded generic entries until dealer edits or confirms */
  isTypical?: boolean;
}

export const CATALOG_STORAGE_KEY = "ledview_hardware_catalog_v1";

export function derivePitchMm(cabinetMm: DimensionsMm, cabinetPx: DimensionsPx): number {
  if (cabinetPx.w <= 0) return 0;
  return Number((cabinetMm.w / cabinetPx.w).toFixed(4));
}

function makeSeedProduct(
  p: Omit<Product, "pitchMm" | "avgPowerFactor" | "isTypical"> & {
    avgPowerFactor?: number;
    isTypical?: boolean;
  }
): Product {
  return {
    ...p,
    pitchMm: derivePitchMm(p.cabinetMm, p.cabinetPx),
    avgPowerFactor: p.avgPowerFactor ?? 0.35,
    isTypical: p.isTypical ?? true,
  };
}

export const DEFAULT_CATALOG: Product[] = [
  makeSeedProduct({
    id: "typical-indoor-p094",
    name: "Indoor Fine Pitch 16:9 (P0.94)",
    brand: "Generic",
    environment: "indoor",
    cabinetMm: { w: 600, h: 337.5 },
    cabinetPx: { w: 640, h: 360 },
    nits: 800,
    kgPerCabinet: 5.5,
    maxWattsPerCabinet: 110,
    ip: "IP30",
    currency: "USD",
  }),
  makeSeedProduct({
    id: "typical-indoor-p25",
    name: "Indoor Standard 500 (P2.5)",
    brand: "Generic",
    environment: "indoor",
    cabinetMm: { w: 500, h: 500 },
    cabinetPx: { w: 200, h: 200 },
    nits: 1200,
    kgPerCabinet: 7.5,
    maxWattsPerCabinet: 170,
    ip: "IP30",
    minCurveRadiusM: 3.0,
    currency: "USD",
  }),
  makeSeedProduct({
    id: "typical-indoor-p195",
    name: "Indoor High-Res 500 (P1.95)",
    brand: "Generic",
    environment: "indoor",
    cabinetMm: { w: 500, h: 500 },
    cabinetPx: { w: 256, h: 256 },
    nits: 1500,
    kgPerCabinet: 7.5,
    maxWattsPerCabinet: 170,
    ip: "IP30",
    minCurveRadiusM: 3.0,
    currency: "USD",
  }),
  makeSeedProduct({
    id: "typical-outdoor-p6",
    name: "Outdoor High-Brite 960 (P6)",
    brand: "Generic",
    environment: "outdoor",
    cabinetMm: { w: 960, h: 960 },
    cabinetPx: { w: 160, h: 160 },
    nits: 7000,
    kgPerCabinet: 32,
    maxWattsPerCabinet: 600,
    ip: "IP65",
    currency: "USD",
  }),
  makeSeedProduct({
    id: "typical-outdoor-p4",
    name: "Outdoor High-Brite 960 (P4)",
    brand: "Generic",
    environment: "outdoor",
    cabinetMm: { w: 960, h: 960 },
    cabinetPx: { w: 240, h: 240 },
    nits: 5500,
    kgPerCabinet: 30,
    maxWattsPerCabinet: 550,
    ip: "IP65",
    currency: "USD",
  }),
  makeSeedProduct({
    id: "typical-transparent-p391",
    name: "Transparent Glass 1000×500 (P3.91)",
    brand: "Generic",
    environment: "transparent",
    cabinetMm: { w: 1000, h: 500 },
    cabinetPx: { w: 256, h: 128 },
    nits: 4500,
    kgPerCabinet: 6,
    maxWattsPerCabinet: 150,
    ip: "IP40",
    currency: "USD",
  }),
  makeSeedProduct({
    id: "typical-flexible-p125",
    name: "Flexible Curve Module 320×160 (P1.25)",
    brand: "Generic",
    environment: "flexible",
    cabinetMm: { w: 320, h: 160 },
    cabinetPx: { w: 256, h: 128 },
    nits: 1000,
    kgPerCabinet: 1.1,
    maxWattsPerCabinet: 45,
    ip: "IP30",
    minCurveRadiusM: 0.4,
    currency: "USD",
  }),
];

export function normalizeProduct(raw: Product): Product {
  return {
    ...raw,
    pitchMm: derivePitchMm(raw.cabinetMm, raw.cabinetPx),
    avgPowerFactor: raw.avgPowerFactor > 0 && raw.avgPowerFactor <= 1 ? raw.avgPowerFactor : 0.35,
    currency: raw.currency || "USD",
  };
}

export function loadCatalog(): Product[] {
  if (typeof window === "undefined") return DEFAULT_CATALOG;
  try {
    const raw = window.localStorage.getItem(CATALOG_STORAGE_KEY);
    if (!raw) return DEFAULT_CATALOG;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_CATALOG;
    return (parsed as Product[]).map(normalizeProduct);
  } catch {
    return DEFAULT_CATALOG;
  }
}

export function saveCatalog(products: Product[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(products));
  } catch {
    // Ignore storage quota errors
  }
}

export function getProductById(catalog: Product[], id?: string): Product {
  if (id) {
    const found = catalog.find((p) => p.id === id);
    if (found) return found;
  }
  return catalog[1] ?? catalog[0] ?? DEFAULT_CATALOG[1];
}

export function exportCatalogToJson(products: Product[]): string {
  return JSON.stringify(products, null, 2);
}

export function importCatalogFromJson(jsonStr: string): Product[] {
  const parsed: unknown = JSON.parse(jsonStr);
  if (!Array.isArray(parsed)) {
    throw new Error("Catalog JSON must be an array of products.");
  }
  return parsed.map((item) => {
    const p = item as Product;
    if (
      !p.id ||
      !p.name ||
      !p.cabinetMm ||
      !p.cabinetPx ||
      p.cabinetMm.w <= 0 ||
      p.cabinetMm.h <= 0 ||
      p.cabinetPx.w <= 0 ||
      p.cabinetPx.h <= 0
    ) {
      throw new Error(`Invalid product entry: ${String(p?.name ?? "unknown")}`);
    }
    return normalizeProduct({ ...p, isTypical: false });
  });
}

const CSV_HEADERS = [
  "id",
  "name",
  "brand",
  "environment",
  "cabW_mm",
  "cabH_mm",
  "cabW_px",
  "cabH_px",
  "nits",
  "kgPerCabinet",
  "maxWattsPerCabinet",
  "avgPowerFactor",
  "ip",
  "minCurveRadiusM",
  "pricePerCabinet",
  "currency",
] as const;

export function exportCatalogToCsv(products: Product[]): string {
  const rows = [CSV_HEADERS.join(",")];
  for (const p of products) {
    const vals = [
      p.id,
      `"${p.name.replace(/"/g, '""')}"`,
      `"${p.brand.replace(/"/g, '""')}"`,
      p.environment,
      p.cabinetMm.w,
      p.cabinetMm.h,
      p.cabinetPx.w,
      p.cabinetPx.h,
      p.nits,
      p.kgPerCabinet,
      p.maxWattsPerCabinet,
      p.avgPowerFactor,
      p.ip,
      p.minCurveRadiusM ?? "",
      p.pricePerCabinet ?? "",
      p.currency,
    ];
    rows.push(vals.join(","));
  }
  return rows.join("\n");
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function importCatalogFromCsv(csvStr: string): Product[] {
  const lines = csvStr
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    throw new Error("CSV must contain a header row and at least one product row.");
  }

  const products: Product[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 13) continue;
    const [
      id,
      name,
      brand,
      env,
      cabW,
      cabH,
      pxW,
      pxH,
      nits,
      kg,
      watts,
      avgFactor,
      ip,
      minCurve,
      price,
      currency,
    ] = cols;

    const validEnv: ProductEnvironment =
      env === "outdoor" || env === "transparent" || env === "flexible" ? env : "indoor";

    const cabinetMm = { w: parseFloat(cabW), h: parseFloat(cabH) };
    const cabinetPx = { w: parseInt(pxW, 10), h: parseInt(pxH, 10) };
    if (
      isNaN(cabinetMm.w) ||
      isNaN(cabinetMm.h) ||
      isNaN(cabinetPx.w) ||
      isNaN(cabinetPx.h) ||
      cabinetMm.w <= 0 ||
      cabinetPx.w <= 0
    ) {
      throw new Error(`Invalid dimensions on CSV row ${i + 1}`);
    }

    products.push(
      normalizeProduct({
        id: id || `imported-${Date.now()}-${i}`,
        name: name || "Imported LED Product",
        brand: brand || "Custom",
        environment: validEnv,
        cabinetMm,
        cabinetPx,
        pitchMm: derivePitchMm(cabinetMm, cabinetPx),
        nits: parseFloat(nits) || 1200,
        kgPerCabinet: parseFloat(kg) || 7.5,
        maxWattsPerCabinet: parseFloat(watts) || 170,
        avgPowerFactor: parseFloat(avgFactor) || 0.35,
        ip: ip || "IP30",
        minCurveRadiusM: minCurve ? parseFloat(minCurve) : undefined,
        pricePerCabinet: price ? parseFloat(price) : undefined,
        currency: currency || "USD",
        isTypical: false,
      })
    );
  }

  if (products.length === 0) {
    throw new Error("No valid product rows found in CSV.");
  }
  return products;
}
