import type { ScreenShapeType } from "@/types/geometry";
import { DEFAULT_CATALOG, type Product } from "./catalog";
import {
  allocateControllers,
  DEFAULT_CONTROLLERS,
  type Controller,
  type ControllerAllocation,
} from "./controllers";
import {
  buildCostSummary,
  buildDataRoutingMap,
  buildPowerDistributionMap,
  buildSparesAndBom,
  type DataRoutingMap,
  type DetailedCostSummary,
  type GridCell,
  type PowerDistributionMap,
  type PricingBasis,
  type SparesAndBomSummary,
} from "./distribution";
import { SQFT_PER_SQM } from "../../config/units";
import { computeColumnPhysicalModel } from "@/lib/geometry/columnMath";

export type LightingEnvironment =
  | "indoor_dark"
  | "indoor_windows"
  | "outdoor_shade"
  | "direct_sun";

export interface EnvironmentNitsRecommendation {
  id: LightingEnvironment;
  label: string;
  minNits: number;
  maxNits: number;
  ambientWashoutPct: number;
}

export const LIGHTING_ENVIRONMENTS: Record<LightingEnvironment, EnvironmentNitsRecommendation> = {
  indoor_dark: {
    id: "indoor_dark",
    label: "Indoor / Stage",
    minNits: 600,
    maxNits: 1500,
    ambientWashoutPct: 6,
  },
  indoor_windows: {
    id: "indoor_windows",
    label: "Indoor w/ Windows",
    minNits: 1500,
    maxNits: 2500,
    ambientWashoutPct: 18,
  },
  outdoor_shade: {
    id: "outdoor_shade",
    label: "Outdoor Shade",
    minNits: 4000,
    maxNits: 5000,
    ambientWashoutPct: 35,
  },
  direct_sun: {
    id: "direct_sun",
    label: "Direct Sun",
    minNits: 6000,
    maxNits: 8000,
    ambientWashoutPct: 58,
  },
};

export interface Point2DMm {
  x: number;
  y: number;
}

export interface BuildInput {
  product: Product;
  targetWidthMm: number;
  targetHeightMm: number;
  cols?: number;
  rows?: number;
  shape?: ScreenShapeType;
  polygonMm?: Point2DMm[];
  mainsVoltage?: number;
  circuitAmps?: number;
  designMargin?: number;
  structureAllowancePct?: number;
  portPixelCapacity?: number;
  controllers?: Controller[];
  viewingMultiplierMin?: number;
  viewingMultiplierMax?: number;
  contentAspect?: number;
  lightingEnv?: LightingEnvironment;
  statedViewingDistanceM?: number;
  drawnCurveRadiusM?: number;
  maxPowerLimitKw?: number;
  maxWeightLimitKg?: number;
  structureCostPct?: number;
  installCostPct?: number;
  operatingBrightnessPct?: number;
  brightnessPowerExponent?: number;
  sparePct?: number;
  threePhaseBalancing?: boolean;
  pricingBasis?: PricingBasis;
  unitPriceOverride?: number;
  taxRatePct?: number;
  currency?: string;
  maxCabinetsPerChain?: number;
}

export type WarningSeverity = "info" | "warning" | "error";

export interface BuildWarning {
  severity: WarningSeverity;
  code: string;
  message: string;
}

export interface StandardResolutionComparison {
  name: string;
  width: number;
  height: number;
  relation: "above" | "equal" | "below";
}

export interface BuildSheet {
  product: Product;
  size: {
    requestedWidthMm: number;
    requestedHeightMm: number;
    buildableWidthMm: number;
    buildableHeightMm: number;
    diffWidthMm: number;
    diffHeightMm: number;
    cols: number;
    rows: number;
    cabinetCount: number;
    areaM2: number;
    areaSqFt: number;
    aspectFraction: string;
    aspectDecimal: number;
  };
  pixels: {
    resolutionW: number;
    resolutionH: number;
    totalPixels: number;
    megapixels: number;
    nearestStandard: StandardResolutionComparison;
  };
  power: {
    maxWatts: number;
    maxKw: number;
    typicalWatts: number;
    typicalKw: number;
    operatingBrightnessPct: number;
    brightnessPowerExponent: number;
    brightnessFactor: number;
    typicalFormula: string;
    circuits: number;
    mainsVoltage: number;
    circuitAmps: number;
    designMargin: number;
    heatBtuPerHourMax: number;
    heatBtuPerHourTypical: number;
  };
  powerMap: PowerDistributionMap;
  weight: {
    netKg: number;
    totalKg: number;
    structureAllowancePct: number;
    kgPerM2Net: number;
    kgPerM2Total: number;
  };
  data: ControllerAllocation;
  dataMap: DataRoutingMap;
  bom: SparesAndBomSummary;
  viewingDistance: {
    minMeters: number;
    comfortableMinMeters: number;
    comfortableMaxMeters: number;
    multiplierMin: number;
    multiplierMax: number;
    ruleText: string;
    note: string;
  };
  cost?: DetailedCostSummary;
  nearest169Option?: {
    productName: string;
    cols: number;
    rows: number;
    buildableWidthMm: number;
    buildableHeightMm: number;
    resolutionW: number;
    resolutionH: number;
  };
  warnings: BuildWarning[];
}

export type BuildValidationField =
  | "targetWidthMm"
  | "targetHeightMm"
  | "cols"
  | "rows"
  | "mainsVoltage"
  | "circuitAmps"
  | "designMargin";

export class BuildValidationError extends Error {
  readonly field: BuildValidationField;
  constructor(field: BuildValidationField, message: string) {
    super(message);
    this.name = "BuildValidationError";
    this.field = field;
  }
}

export function validateBuildInput(input: BuildInput): BuildValidationError | null {
  if (!Number.isFinite(input.targetWidthMm) || input.targetWidthMm <= 0) {
    return new BuildValidationError(
      "targetWidthMm",
      "Width must be a finite number greater than 0 mm."
    );
  }
  if (!Number.isFinite(input.targetHeightMm) || input.targetHeightMm <= 0) {
    return new BuildValidationError(
      "targetHeightMm",
      "Height must be a finite number greater than 0 mm."
    );
  }
  if (input.cols !== undefined && (!Number.isFinite(input.cols) || input.cols <= 0)) {
    return new BuildValidationError("cols", "Columns must be greater than 0.");
  }
  if (input.rows !== undefined && (!Number.isFinite(input.rows) || input.rows <= 0)) {
    return new BuildValidationError("rows", "Rows must be greater than 0.");
  }
  if (
    input.mainsVoltage !== undefined &&
    (!Number.isFinite(input.mainsVoltage) || input.mainsVoltage <= 0)
  ) {
    return new BuildValidationError("mainsVoltage", "Mains voltage must be greater than 0 V.");
  }
  if (
    input.circuitAmps !== undefined &&
    (!Number.isFinite(input.circuitAmps) || input.circuitAmps <= 0)
  ) {
    return new BuildValidationError("circuitAmps", "Circuit amps must be greater than 0 A.");
  }
  if (
    input.designMargin !== undefined &&
    (!Number.isFinite(input.designMargin) || input.designMargin <= 0 || input.designMargin > 1)
  ) {
    return new BuildValidationError("designMargin", "Design margin must be between 0 and 1.");
  }
  return null;
}

function gcd(a: number, b: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 1;
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  let iter = 0;
  while (y !== 0 && iter < 64) {
    const t = y;
    y = x % y;
    x = t;
    iter++;
  }
  return x || 1;
}

function formatAspectFraction(w: number, h: number): string {
  // Scale by 10 to handle .5 mm cleanly
  const sw = Math.round(w * 10);
  const sh = Math.round(h * 10);
  const divisor = gcd(sw, sh);
  return `${sw / divisor}:${sh / divisor}`;
}

const STANDARD_RESOLUTIONS = [
  { name: "HD (720p)", width: 1280, height: 720 },
  { name: "FHD (1080p)", width: 1920, height: 1080 },
  { name: "QHD (1440p)", width: 2560, height: 1440 },
  { name: "4K UHD", width: 3840, height: 2160 },
  { name: "8K UHD", width: 7680, height: 4320 },
];

function findNearestStandardResolution(w: number, h: number): StandardResolutionComparison {
  const totalPx = w * h;
  let best = STANDARD_RESOLUTIONS[0];
  let bestDiff = Math.abs(totalPx - best.width * best.height);

  for (const std of STANDARD_RESOLUTIONS) {
    const diff = Math.abs(totalPx - std.width * std.height);
    if (diff < bestDiff) {
      best = std;
      bestDiff = diff;
    }
  }

  let relation: "above" | "equal" | "below" = "below";
  if (w === best.width && h === best.height) {
    relation = "equal";
  } else if (totalPx > best.width * best.height) {
    relation = "above";
  } else if (totalPx === best.width * best.height) {
    relation = "equal";
  }

  return {
    name: best.name,
    width: best.width,
    height: best.height,
    relation,
  };
}

// Point-in-polygon via ray casting
function isPointInPolygon(pt: Point2DMm, poly: Point2DMm[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function segmentsIntersect(
  a1: Point2DMm,
  a2: Point2DMm,
  b1: Point2DMm,
  b2: Point2DMm
): boolean {
  const ccw = (p1: Point2DMm, p2: Point2DMm, p3: Point2DMm) =>
    (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
  return (
    ccw(a1, b1, b2) !== ccw(a2, b1, b2) && ccw(a1, a2, b1) !== ccw(a1, a2, b2)
  );
}

function rectIntersectsPolygon(
  rx1: number,
  ry1: number,
  rx2: number,
  ry2: number,
  poly: Point2DMm[]
): boolean {
  const rectCorners: Point2DMm[] = [
    { x: rx1, y: ry1 },
    { x: rx2, y: ry1 },
    { x: rx2, y: ry2 },
    { x: rx1, y: ry2 },
  ];

  // 1. Any polygon vertex inside rect
  for (const p of poly) {
    if (p.x >= rx1 && p.x <= rx2 && p.y >= ry1 && p.y <= ry2) {
      return true;
    }
  }

  // 2. Any rect corner inside polygon
  for (const c of rectCorners) {
    if (isPointInPolygon(c, poly)) {
      return true;
    }
  }

  // 3. Any polygon edge intersects any rect edge
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    for (let j = 0; j < 4; j++) {
      const r1 = rectCorners[j];
      const r2 = rectCorners[(j + 1) % 4];
      if (segmentsIntersect(p1, p2, r1, r2)) {
        return true;
      }
    }
  }

  return false;
}

function getPolygonActiveCells(
  cols: number,
  rows: number,
  cabW: number,
  cabH: number,
  poly: Point2DMm[]
): GridCell[] {
  if (poly.length < 3) {
    const out: GridCell[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        out.push({ row: r, col: c, index: out.length });
      }
    }
    return out;
  }

  let minX = Infinity;
  let minY = Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
  }
  const normalized = poly.map((p) => ({ x: p.x - minX, y: p.y - minY }));

  const cells: GridCell[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const rx1 = c * cabW;
      const ry1 = r * cabH;
      const rx2 = rx1 + cabW;
      const ry2 = ry1 + cabH;
      if (rectIntersectsPolygon(rx1, ry1, rx2, ry2, normalized)) {
        cells.push({ row: r, col: c, index: cells.length });
      }
    }
  }
  if (cells.length === 0) {
    cells.push({ row: 0, col: 0, index: 0 });
  }
  return cells;
}

export function computeBuild(input: BuildInput): BuildSheet {
  const {
    product,
    targetWidthMm,
    targetHeightMm,
    shape = "flat",
    polygonMm,
    mainsVoltage = 230,
    circuitAmps = 16,
    designMargin = 0.8,
    structureAllowancePct = 10,
    portPixelCapacity,
    controllers = DEFAULT_CONTROLLERS,
    viewingMultiplierMin = 2,
    viewingMultiplierMax = 3,
    contentAspect,
    lightingEnv,
    statedViewingDistanceM,
    drawnCurveRadiusM,
    maxPowerLimitKw,
    maxWeightLimitKg,
    structureCostPct = 12,
    installCostPct = 15,
    operatingBrightnessPct = 100,
    brightnessPowerExponent = 1.0,
    sparePct = 2,
    threePhaseBalancing = false,
    pricingBasis = "cabinet",
    unitPriceOverride,
    taxRatePct = 18,
    currency,
    maxCabinetsPerChain,
  } = input;

  const validationErr = validateBuildInput(input);
  if (validationErr) {
    throw validationErr;
  }

  const cabW = Math.max(1, product.cabinetMm.w);
  const cabH = Math.max(1, product.cabinetMm.h);

  const cols =
    input.cols !== undefined
      ? Math.max(1, Math.round(input.cols))
      : Math.max(1, Math.round(targetWidthMm / cabW));
  const rows =
    input.rows !== undefined
      ? Math.max(1, Math.round(input.rows))
      : Math.max(1, Math.round(targetHeightMm / cabH));

  const buildableWidthMm = Number((cols * cabW).toFixed(2));
  const buildableHeightMm = Number((rows * cabH).toFixed(2));
  const diffWidthMm = Number((buildableWidthMm - targetWidthMm).toFixed(2));
  const diffHeightMm = Number((buildableHeightMm - targetHeightMm).toFixed(2));

  const activeCells: GridCell[] =
    shape === "custom" && polygonMm && polygonMm.length >= 3
      ? getPolygonActiveCells(cols, rows, cabW, cabH, polygonMm)
      : (() => {
          const cells: GridCell[] = [];
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              cells.push({ row: r, col: c, index: cells.length });
            }
          }
          return cells;
        })();

  const cabinetCount = activeCells.length;
  const areaM2 = Number(((cabinetCount * cabW * cabH) / 1_000_000).toFixed(4));
  const areaSqFt = Number((areaM2 * SQFT_PER_SQM).toFixed(2));

  const resolutionW = cols * product.cabinetPx.w;
  const resolutionH = rows * product.cabinetPx.h;
  const totalPixels = cabinetCount * product.cabinetPx.w * product.cabinetPx.h;
  const megapixels = Number((totalPixels / 1_000_000).toFixed(2));

  const aspectDecimal = Number((buildableWidthMm / buildableHeightMm).toFixed(2));
  const aspectFraction = formatAspectFraction(buildableWidthMm, buildableHeightMm);
  const nearestStandard = findNearestStandardResolution(resolutionW, resolutionH);

  // Power & brightness scaling
  const safeBrightnessPct = Math.max(10, Math.min(160, operatingBrightnessPct));
  const safeExponent = Math.max(0.2, Math.min(2.5, brightnessPowerExponent));
  const brightnessFactor = Number(
    Math.max(0.1, Math.min(1.5, Math.pow(safeBrightnessPct / 100, safeExponent))).toFixed(4)
  );
  const maxWatts = Number((cabinetCount * product.maxWattsPerCabinet).toFixed(1));
  const maxKw = Number((maxWatts / 1000).toFixed(3));
  const typicalWatts = Number((maxWatts * product.avgPowerFactor * brightnessFactor).toFixed(1));
  const typicalKw = Number((typicalWatts / 1000).toFixed(3));
  const circuitCapacityWatts = Math.max(1, mainsVoltage * circuitAmps * designMargin);
  const circuits = Math.max(1, Math.ceil(maxWatts / circuitCapacityWatts));
  const heatBtuPerHourMax = Math.round(maxWatts * 3.412);
  const heatBtuPerHourTypical = Math.round(typicalWatts * 3.412);

  const powerMap = buildPowerDistributionMap({
    cells: activeCells,
    maxWattsPerCabinet: product.maxWattsPerCabinet,
    typicalWattsPerCabinet: product.maxWattsPerCabinet * product.avgPowerFactor * brightnessFactor,
    circuitCapacityWatts,
    threePhaseBalancing,
  });

  // Weight
  const netKg = Number((cabinetCount * product.kgPerCabinet).toFixed(2));
  const totalKg = Number((netKg * (1 + structureAllowancePct / 100)).toFixed(2));
  const kgPerM2Net = areaM2 > 0 ? Number((netKg / areaM2).toFixed(1)) : 0;
  const kgPerM2Total = areaM2 > 0 ? Number((totalKg / areaM2).toFixed(1)) : 0;

  // Data, Controllers & Physical Port Chain Routing
  const data = allocateControllers(totalPixels, cabinetCount, controllers, portPixelCapacity);
  const dataMap = buildDataRoutingMap({
    cells: activeCells,
    cabinetPxW: product.cabinetPx.w,
    cabinetPxH: product.cabinetPx.h,
    portPixelCapacity: data.portPixelCapacity,
    maxCabinetsPerChain: product.maxCabinetsPerChain ?? maxCabinetsPerChain,
  });

  // Spares & Assumed BOM
  const bom = buildSparesAndBom({
    product,
    cabinetCount,
    sparePct,
    data,
    dataMap,
    powerMap,
  });

  // Viewing distance (rule of thumb)
  const minMeters = Number(product.pitchMm.toFixed(2));
  const comfortableMinMeters = Number((minMeters * viewingMultiplierMin).toFixed(1));
  const comfortableMaxMeters = Number((minMeters * viewingMultiplierMax).toFixed(1));

  // Optional internal cost
  const cost = buildCostSummary({
    product,
    cabinetCount,
    spareCabinets: bom.spareCabinets,
    areaM2,
    data,
    pricingBasis,
    unitPriceOverride,
    structureCostPct,
    installCostPct,
    taxRatePct,
    currency,
  });

  // Warnings engine
  const warnings: BuildWarning[] = [];

  if (contentAspect && contentAspect > 0) {
    const wallAspect = buildableWidthMm / buildableHeightMm;
    const diffRatio = Math.abs(contentAspect - wallAspect) / wallAspect;
    if (diffRatio > 0.02) {
      if (contentAspect > wallAspect) {
        warnings.push({
          severity: "warning",
          code: "content_aspect_crop",
          message: `Content aspect (${contentAspect.toFixed(2)}) is wider than wall (${wallAspect.toFixed(2)}) by ${(diffRatio * 100).toFixed(0)}% — sides will be cropped or top/bottom letterboxed.`,
        });
      } else {
        warnings.push({
          severity: "warning",
          code: "content_aspect_letterbox",
          message: `Content aspect (${contentAspect.toFixed(2)}) is taller than wall (${wallAspect.toFixed(2)}) by ${(diffRatio * 100).toFixed(0)}% — top/bottom will be cropped or sides pillarboxed.`,
        });
      }
    }
  }

  if (statedViewingDistanceM !== undefined && statedViewingDistanceM > 0) {
    if (statedViewingDistanceM < minMeters) {
      warnings.push({
        severity: "warning",
        code: "pitch_too_coarse",
        message: `Viewing distance (${statedViewingDistanceM} m) is closer than rule-of-thumb minimum (${minMeters} m) for P${product.pitchMm.toFixed(2)} — individual pixels may be visible.`,
      });
    }
  }

  if (lightingEnv) {
    const rec = LIGHTING_ENVIRONMENTS[lightingEnv];
    if (product.nits < rec.minNits) {
      warnings.push({
        severity: "error",
        code: "insufficient_nits",
        message: `${product.name} (${product.nits.toLocaleString()} nits) is below the recommended ${rec.minNits.toLocaleString()}–${rec.maxNits.toLocaleString()} nits for ${rec.label}. Screen will wash out.`,
      });
    }

    const isOutdoorEnv = lightingEnv === "outdoor_shade" || lightingEnv === "direct_sun";
    const hasOutdoorIp =
      product.ip.toUpperCase().includes("IP65") ||
      product.ip.toUpperCase().includes("IP66") ||
      product.ip.toUpperCase().includes("IP67");
    if (isOutdoorEnv && !hasOutdoorIp) {
      warnings.push({
        severity: "error",
        code: "non_ip65_outdoor",
        message: `Outdoor environment selected with ${product.ip} rated product. Minimum IP65 weatherproofing is required outdoors.`,
      });
    }
  }

  if (
    shape === "curved" &&
    product.minCurveRadiusM !== undefined &&
    drawnCurveRadiusM !== undefined &&
    drawnCurveRadiusM < product.minCurveRadiusM
  ) {
    warnings.push({
      severity: "warning",
      code: "curve_radius_tight",
      message: `Drawn curve radius (${drawnCurveRadiusM.toFixed(2)} m) is tighter than product minimum (${product.minCurveRadiusM} m).`,
    });
  }

  if (shape === "cylindrical") {
    const colModel = computeColumnPhysicalModel(cols, product.cabinetMm.w, product);
    if (colModel.exceedsFacetAngleLimit && colModel.rigidLimitDeg !== null) {
      warnings.push({
        severity: "warning",
        code: "column_facet_angle_too_large",
        message: `Column facet angle ${colModel.anglePerCabinetDeg.toFixed(1)}° exceeds ${colModel.rigidLimitDeg}° limit for rigid cabinets (${colModel.cols} around, Ø ${Math.round(colModel.diameterMm)} mm).`,
      });
    }
  }

  if (maxPowerLimitKw !== undefined && maxPowerLimitKw > 0 && maxKw > maxPowerLimitKw) {
    warnings.push({
      severity: "warning",
      code: "power_over_limit",
      message: `Peak power (${maxKw.toFixed(2)} kW) exceeds set limit (${maxPowerLimitKw} kW).`,
    });
  }

  if (maxWeightLimitKg !== undefined && maxWeightLimitKg > 0 && totalKg > maxWeightLimitKg) {
    warnings.push({
      severity: "warning",
      code: "weight_over_limit",
      message: `Total weight (${totalKg.toFixed(1)} kg) exceeds set limit (${maxWeightLimitKg} kg).`,
    });
  }

  // Aspect-aware 16:9 snapping option (within 3% of 16:9 using 600 x 337.5 mm product)
  let nearest169Option: BuildSheet["nearest169Option"];
  const requestedAspect = targetWidthMm / targetHeightMm;
  const target169 = 16 / 9;
  if (Math.abs(requestedAspect - target169) / target169 <= 0.03) {
    const p169 = DEFAULT_CATALOG[0]; // 600 x 337.5 mm
    const c169 = Math.max(1, Math.round(targetWidthMm / p169.cabinetMm.w));
    const r169 = Math.max(1, Math.round(targetHeightMm / p169.cabinetMm.h));
    const side169 = Math.max(1, Math.round((c169 + r169) / 2));
    nearest169Option = {
      productName: p169.name,
      cols: side169,
      rows: side169,
      buildableWidthMm: Number((side169 * p169.cabinetMm.w).toFixed(2)),
      buildableHeightMm: Number((side169 * p169.cabinetMm.h).toFixed(2)),
      resolutionW: side169 * p169.cabinetPx.w,
      resolutionH: side169 * p169.cabinetPx.h,
    };
  }

  return {
    product,
    size: {
      requestedWidthMm: targetWidthMm,
      requestedHeightMm: targetHeightMm,
      buildableWidthMm,
      buildableHeightMm,
      diffWidthMm,
      diffHeightMm,
      cols,
      rows,
      cabinetCount,
      areaM2,
      areaSqFt,
      aspectFraction,
      aspectDecimal,
    },
    pixels: {
      resolutionW,
      resolutionH,
      totalPixels,
      megapixels,
      nearestStandard,
    },
    power: {
      maxWatts,
      maxKw,
      typicalWatts,
      typicalKw,
      operatingBrightnessPct: safeBrightnessPct,
      brightnessPowerExponent: safeExponent,
      brightnessFactor,
      typicalFormula: `maxWatts * avgPowerFactor (${product.avgPowerFactor}) * (${safeBrightnessPct}% / 100)^${safeExponent}`,
      circuits,
      mainsVoltage,
      circuitAmps,
      designMargin,
      heatBtuPerHourMax,
      heatBtuPerHourTypical,
    },
    powerMap,
    weight: {
      netKg,
      totalKg,
      structureAllowancePct,
      kgPerM2Net,
      kgPerM2Total,
    },
    data,
    dataMap,
    bom,
    viewingDistance: {
      minMeters,
      comfortableMinMeters,
      comfortableMaxMeters,
      multiplierMin: viewingMultiplierMin,
      multiplierMax: viewingMultiplierMax,
      ruleText: `Min = pitch (${minMeters} m); comfortable = ${viewingMultiplierMin}× to ${viewingMultiplierMax}× pitch`,
      note: "Rule of thumb",
    },
    cost,
    nearest169Option,
    warnings,
  };
}

export type ComputeBuildResult =
  | { ok: true; sheet: BuildSheet }
  | { ok: false; error: BuildValidationError };

export function computeBuildSafe(input: BuildInput): ComputeBuildResult {
  try {
    return { ok: true, sheet: computeBuild(input) };
  } catch (err) {
    if (err instanceof BuildValidationError) {
      return { ok: false, error: err };
    }
    return {
      ok: false,
      error: new BuildValidationError(
        "targetWidthMm",
        err instanceof Error ? err.message : "Invalid build input."
      ),
    };
  }
}
