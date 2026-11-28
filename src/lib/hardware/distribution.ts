import type { Product } from "./catalog";
import type { ControllerAllocation } from "./controllers";
import { SQFT_PER_SQM } from "../../config/units";

export type PhaseLabel = "R" | "Y" | "B";
export type PricingBasis = "cabinet" | "sqft" | "m2";

export interface GridCell {
  row: number;
  col: number;
  index: number;
}

export interface CabinetPowerAssignment extends GridCell {
  circuitIndex: number;
  orderInCircuit: number;
  phase: PhaseLabel;
  maxWatts: number;
}

export interface CircuitSummary {
  circuitIndex: number;
  cabinetCount: number;
  maxWatts: number;
  typicalWatts: number;
  phase: PhaseLabel;
  utilizationPct: number;
}

export interface PowerDistributionMap {
  physicalCircuitsCount: number;
  circuitCapacityWatts: number;
  circuitsSummary: CircuitSummary[];
  cabinetPowerMap: CabinetPowerAssignment[];
  threePhase: {
    enabled: boolean;
    phaseLoadsWatts: Record<PhaseLabel, number>;
    imbalancePct: number;
  };
}

export interface CabinetDataAssignment extends GridCell {
  portIndex: number;
  chainOrder: number;
}

export interface PortChainSummary {
  portIndex: number;
  cabinetCount: number;
  totalPixels: number;
  utilizationPct: number;
}

export interface DataRoutingMap {
  physicalPortCount: number;
  portPixelCapacity: number;
  maxCabinetsPerChain: number | null;
  portChains: PortChainSummary[];
  cabinetDataMap: CabinetDataAssignment[];
}

export interface BomLineItem {
  key: string;
  label: string;
  quantity: number;
  unit: string;
  assumed: boolean;
  note: string;
}

export interface SparesAndBomSummary {
  sparePct: number;
  spareCabinets: number;
  totalCabinetsWithSpares: number;
  receivingCardsCount: number;
  powerSuppliesCount: number;
  dataMainCablesCount: number;
  dataJumperCablesCount: number;
  powerMainCablesCount: number;
  powerJumperCablesCount: number;
  items: BomLineItem[];
}

export interface DetailedCostSummary {
  pricingBasis: PricingBasis;
  unitRate: number;
  cabinetsCost: number;
  sparesCost: number;
  controllersCost: number;
  structureCost: number;
  installCost: number;
  subtotalCost: number;
  taxRatePct: number;
  taxAmount: number;
  totalCost: number;
  totalWithTax: number;
  currency: string;
  taxNote: string;
}

/**
 * Assigns active LED cabinets to electrical circuits along physical row-serpentine
 * runs such that each circuit remains within `circuitCapacityWatts` (when a single
 * cabinet does not exceed circuit capacity on its own), and computes optional R/Y/B
 * three-phase load balancing and imbalance percentage.
 */
export function buildPowerDistributionMap(params: {
  cells: GridCell[];
  maxWattsPerCabinet: number;
  typicalWattsPerCabinet: number;
  circuitCapacityWatts: number;
  threePhaseBalancing?: boolean;
}): PowerDistributionMap {
  const {
    cells,
    maxWattsPerCabinet,
    typicalWattsPerCabinet,
    circuitCapacityWatts,
    threePhaseBalancing = false,
  } = params;

  const safeCap = Math.max(1, circuitCapacityWatts);
  const cabWatts = Math.max(0.1, maxWattsPerCabinet);

  // Serpentine order row by row so physical daisy-chain jumper runs stay short
  const byRow = new Map<number, GridCell[]>();
  for (const c of cells) {
    const arr = byRow.get(c.row) ?? [];
    arr.push(c);
    byRow.set(c.row, arr);
  }
  const ordered: GridCell[] = [];
  const sortedRows = [...byRow.keys()].sort((a, b) => a - b);
  for (let i = 0; i < sortedRows.length; i++) {
    const rowCells = [...(byRow.get(sortedRows[i]) ?? [])].sort((a, b) => a.col - b.col);
    if (i % 2 === 1) rowCells.reverse();
    ordered.push(...rowCells);
  }

  const circuitRuns: { cells: GridCell[]; maxWatts: number; typicalWatts: number }[] = [];
  let current: { cells: GridCell[]; maxWatts: number; typicalWatts: number } = {
    cells: [],
    maxWatts: 0,
    typicalWatts: 0,
  };

  for (const cell of ordered) {
    if (current.cells.length > 0 && current.maxWatts + cabWatts > safeCap + 1e-6) {
      circuitRuns.push(current);
      current = { cells: [], maxWatts: 0, typicalWatts: 0 };
    }
    current.cells.push(cell);
    current.maxWatts += cabWatts;
    current.typicalWatts += typicalWattsPerCabinet;
  }
  if (current.cells.length > 0) {
    circuitRuns.push(current);
  }

  // Greedy heaviest-first 3-phase balancing (or uniform sequential assignment when 3-phase disabled)
  const phases: PhaseLabel[] = ["R", "Y", "B"];
  const phaseLoadsWatts: Record<PhaseLabel, number> = { R: 0, Y: 0, B: 0 };
  const circuitPhases: PhaseLabel[] = new Array(circuitRuns.length).fill("R");

  const indicesSorted = circuitRuns.map((_, i) => i);
  if (threePhaseBalancing) {
    indicesSorted.sort((a, b) => circuitRuns[b].maxWatts - circuitRuns[a].maxWatts);
    for (const idx of indicesSorted) {
      let minPhase: PhaseLabel = "R";
      for (const p of phases) {
        if (phaseLoadsWatts[p] < phaseLoadsWatts[minPhase]) minPhase = p;
      }
      circuitPhases[idx] = minPhase;
      phaseLoadsWatts[minPhase] += circuitRuns[idx].maxWatts;
    }
  } else {
    for (let i = 0; i < circuitRuns.length; i++) {
      const p = phases[i % 3];
      circuitPhases[i] = p;
      phaseLoadsWatts[p] += circuitRuns[i].maxWatts;
    }
  }

  const circuitsSummary: CircuitSummary[] = [];
  const cabinetPowerMap: CabinetPowerAssignment[] = [];

  for (let i = 0; i < circuitRuns.length; i++) {
    const run = circuitRuns[i];
    const phase = circuitPhases[i];
    const circuitIndex = i + 1;
    circuitsSummary.push({
      circuitIndex,
      cabinetCount: run.cells.length,
      maxWatts: Number(run.maxWatts.toFixed(1)),
      typicalWatts: Number(run.typicalWatts.toFixed(1)),
      phase,
      utilizationPct: Number(((run.maxWatts / safeCap) * 100).toFixed(1)),
    });
    run.cells.forEach((cell, j) => {
      cabinetPowerMap.push({
        ...cell,
        circuitIndex,
        orderInCircuit: j + 1,
        phase,
        maxWatts: Number(cabWatts.toFixed(1)),
      });
    });
  }

  const loads = [phaseLoadsWatts.R, phaseLoadsWatts.Y, phaseLoadsWatts.B].map((v) =>
    Number(v.toFixed(1))
  );
  const roundedLoads: Record<PhaseLabel, number> = {
    R: loads[0],
    Y: loads[1],
    B: loads[2],
  };
  const maxLoad = Math.max(...loads);
  const minLoad = Math.min(...loads);
  const meanLoad = (loads[0] + loads[1] + loads[2]) / 3;
  const imbalancePct =
    meanLoad > 0 ? Number((((maxLoad - minLoad) / meanLoad) * 100).toFixed(2)) : 0;

  return {
    physicalCircuitsCount: circuitRuns.length,
    circuitCapacityWatts: Number(safeCap.toFixed(1)),
    circuitsSummary,
    cabinetPowerMap,
    threePhase: {
      enabled: threePhaseBalancing,
      phaseLoadsWatts: roundedLoads,
      imbalancePct,
    },
  };
}

/**
 * Groups active cabinets into data port chains row by row, honoring both
 * the port's pixel capacity and an optional max-cabinets-per-chain limit.
 */
export function buildDataRoutingMap(params: {
  cells: GridCell[];
  cabinetPxW: number;
  cabinetPxH: number;
  portPixelCapacity: number;
  maxCabinetsPerChain?: number;
}): DataRoutingMap {
  const {
    cells,
    cabinetPxW,
    cabinetPxH,
    portPixelCapacity,
    maxCabinetsPerChain,
  } = params;

  const pixelsPerCab = Math.max(1, cabinetPxW * cabinetPxH);
  const safePortCap = Math.max(1, portPixelCapacity);
  const cabCapLimit =
    maxCabinetsPerChain && maxCabinetsPerChain > 0
      ? Math.floor(maxCabinetsPerChain)
      : Number.POSITIVE_INFINITY;

  const sortedRowCol = [...cells].sort((a, b) =>
    a.row !== b.row ? a.row - b.row : a.col - b.col
  );

  const runs: GridCell[][] = [];
  let current: GridCell[] = [];
  let currentPixels = 0;

  for (const cell of sortedRowCol) {
    const wouldExceedPx = current.length > 0 && currentPixels + pixelsPerCab > safePortCap;
    const wouldExceedCount = current.length > 0 && current.length + 1 > cabCapLimit;
    if (wouldExceedPx || wouldExceedCount) {
      runs.push(current);
      current = [];
      currentPixels = 0;
    }
    current.push(cell);
    currentPixels += pixelsPerCab;
  }
  if (current.length > 0) {
    runs.push(current);
  }

  const portChains: PortChainSummary[] = [];
  const cabinetDataMap: CabinetDataAssignment[] = [];

  for (let i = 0; i < runs.length; i++) {
    const run = runs[i];
    const portIndex = i + 1;
    const totalPixels = run.length * pixelsPerCab;
    portChains.push({
      portIndex,
      cabinetCount: run.length,
      totalPixels,
      utilizationPct: Number(((totalPixels / safePortCap) * 100).toFixed(1)),
    });
    run.forEach((cell, j) => {
      cabinetDataMap.push({
        ...cell,
        portIndex,
        chainOrder: j + 1,
      });
    });
  }

  return {
    physicalPortCount: runs.length,
    portPixelCapacity: safePortCap,
    maxCabinetsPerChain: Number.isFinite(cabCapLimit) ? cabCapLimit : null,
    portChains,
    cabinetDataMap,
  };
}

/**
 * Computes spares and cable / receiving card / power supply BOM quantities with
 * explicit "assumed" labels for rule-of-thumb items absent from a product datasheet.
 */
export function buildSparesAndBom(params: {
  product: Product;
  cabinetCount: number;
  sparePct: number;
  data: ControllerAllocation;
  dataMap: DataRoutingMap;
  powerMap: PowerDistributionMap;
}): SparesAndBomSummary {
  const { product, cabinetCount, sparePct, data, dataMap, powerMap } = params;
  const safeSparePct = Math.max(0, sparePct);
  const spareCabinets =
    cabinetCount > 0 ? Math.max(1, Math.ceil((cabinetCount * safeSparePct) / 100)) : 0;
  const totalCabinetsWithSpares = cabinetCount + spareCabinets;
  const psusPerCab = product.powerSuppliesPerCabinet ?? 1;
  const psuAssumed = product.powerSuppliesPerCabinet === undefined;

  const receivingCardsCount = totalCabinetsWithSpares;
  const powerSuppliesCount = totalCabinetsWithSpares * psusPerCab;
  const dataMainCablesCount = dataMap.physicalPortCount;
  const dataJumperCablesCount = Math.max(0, cabinetCount - dataMap.physicalPortCount);
  const powerMainCablesCount = powerMap.physicalCircuitsCount;
  const powerJumperCablesCount = Math.max(0, cabinetCount - powerMap.physicalCircuitsCount);

  const items: BomLineItem[] = [
    {
      key: "active_cabinets",
      label: `${product.name} (active cabinets)`,
      quantity: cabinetCount,
      unit: "pcs",
      assumed: Boolean(product.isTypical),
      note: product.isTypical ? "Typical cabinet spec" : "Supplier datasheet",
    },
    {
      key: "spare_cabinets",
      label: "Spare LED cabinets",
      quantity: spareCabinets,
      unit: "pcs",
      assumed: true,
      note: `Assumed ${safeSparePct}% spare rule (min 1)`,
    },
    {
      key: "receiving_cards",
      label: "Receiving cards (installed + spare)",
      quantity: receivingCardsCount,
      unit: "pcs",
      assumed: true,
      note: "Assumed 1 receiving card per cabinet",
    },
    {
      key: "power_supplies",
      label: "Cabinet power supplies",
      quantity: powerSuppliesCount,
      unit: "pcs",
      assumed: psuAssumed,
      note: psuAssumed
        ? "Assumed 1 PSU per cabinet (not set in catalog)"
        : `${psusPerCab} per cabinet from catalog`,
    },
    {
      key: "controllers",
      label: `${data.controller.name}`,
      quantity: data.controllersCount,
      unit: "pcs",
      assumed: false,
      note: `${dataMap.physicalPortCount} active data ports`,
    },
    {
      key: "data_main_cables",
      label: "Cat6 primary data cables (processor to wall)",
      quantity: dataMainCablesCount,
      unit: "pcs",
      assumed: true,
      note: "Assumed 1 home-run cable per active port",
    },
    {
      key: "data_jumper_cables",
      label: "Inter-cabinet data jumper cables",
      quantity: dataJumperCablesCount,
      unit: "pcs",
      assumed: true,
      note: "Assumed (cabinets - ports) daisy-chain links",
    },
    {
      key: "power_main_cables",
      label: "Mains breaker feeder trunks",
      quantity: powerMainCablesCount,
      unit: "pcs",
      assumed: true,
      note: "Assumed 1 trunk cable per circuit",
    },
    {
      key: "power_jumper_cables",
      label: "Inter-cabinet AC loop-through cables",
      quantity: powerJumperCablesCount,
      unit: "pcs",
      assumed: true,
      note: "Assumed (cabinets - circuits) AC links",
    },
  ];

  return {
    sparePct: safeSparePct,
    spareCabinets,
    totalCabinetsWithSpares,
    receivingCardsCount,
    powerSuppliesCount,
    dataMainCablesCount,
    dataJumperCablesCount,
    powerMainCablesCount,
    powerJumperCablesCount,
    items,
  };
}

/**
 * Computes internal dealer quote totals using cabinet, sq ft, or m² pricing basis,
 * adding spares, controllers, structure, installation, and editable tax.
 */
export function buildCostSummary(params: {
  product: Product;
  cabinetCount: number;
  spareCabinets: number;
  areaM2: number;
  data: ControllerAllocation;
  pricingBasis?: PricingBasis;
  unitPriceOverride?: number;
  structureCostPct: number;
  installCostPct: number;
  taxRatePct: number;
  currency?: string;
}): DetailedCostSummary | undefined {
  const {
    product,
    cabinetCount,
    spareCabinets,
    areaM2,
    data,
    pricingBasis = "cabinet",
    unitPriceOverride,
    structureCostPct,
    installCostPct,
    taxRatePct,
    currency,
  } = params;

  const areaSqFt = areaM2 * SQFT_PER_SQM;
  let activeBasis: PricingBasis = pricingBasis;
  let rate = unitPriceOverride ?? 0;

  if (rate <= 0) {
    if (pricingBasis === "sqft" && product.pricePerSqFt && product.pricePerSqFt > 0) {
      rate = product.pricePerSqFt;
    } else if (pricingBasis === "m2" && product.pricePerSqM && product.pricePerSqM > 0) {
      rate = product.pricePerSqM;
    } else if (product.pricePerCabinet && product.pricePerCabinet > 0) {
      activeBasis = "cabinet";
      rate = product.pricePerCabinet;
    } else if (product.pricePerSqFt && product.pricePerSqFt > 0) {
      activeBasis = "sqft";
      rate = product.pricePerSqFt;
    } else if (product.pricePerSqM && product.pricePerSqM > 0) {
      activeBasis = "m2";
      rate = product.pricePerSqM;
    }
  }

  if (rate <= 0) return undefined;

  let cabinetsCost = 0;
  let sparesCost = 0;
  if (activeBasis === "sqft") {
    const cabAreaSqFt = (product.cabinetMm.w * product.cabinetMm.h * SQFT_PER_SQM) / 1_000_000;
    cabinetsCost = areaSqFt * rate;
    sparesCost = spareCabinets * cabAreaSqFt * rate;
  } else if (activeBasis === "m2") {
    const cabAreaM2 = (product.cabinetMm.w * product.cabinetMm.h) / 1_000_000;
    cabinetsCost = areaM2 * rate;
    sparesCost = spareCabinets * cabAreaM2 * rate;
  } else {
    cabinetsCost = cabinetCount * rate;
    sparesCost = spareCabinets * rate;
  }

  cabinetsCost = Number(cabinetsCost.toFixed(2));
  sparesCost = Number(sparesCost.toFixed(2));
  const controllersCost = Number(((data.controller.price ?? 0) * data.controllersCount).toFixed(2));
  const baseEquipment = cabinetsCost + controllersCost;
  const structureCost = Number((baseEquipment * (structureCostPct / 100)).toFixed(2));
  const installCost = Number((baseEquipment * (installCostPct / 100)).toFixed(2));
  const subtotalCost = Number(
    (cabinetsCost + sparesCost + controllersCost + structureCost + installCost).toFixed(2)
  );
  const safeTaxPct = Math.max(0, taxRatePct);
  const taxAmount = Number((subtotalCost * (safeTaxPct / 100)).toFixed(2));
  const totalWithTax = Number((subtotalCost + taxAmount).toFixed(2));

  return {
    pricingBasis: activeBasis,
    unitRate: Number(rate.toFixed(2)),
    cabinetsCost,
    sparesCost,
    controllersCost,
    structureCost,
    installCost,
    subtotalCost,
    taxRatePct: safeTaxPct,
    taxAmount,
    totalCost: subtotalCost,
    totalWithTax,
    currency: currency || product.currency || "INR",
    taxNote: `Default ${safeTaxPct}% tax — confirm with your accountant`,
  };
}

const PRICING_KEYS = new Set([
  "cost",
  "pricePerCabinet",
  "pricePerSqFt",
  "pricePerSqM",
  "unitRate",
  "unitPrice",
  "pricePerUnit",
  "pricing",
  "cabinetsCost",
  "sparesCost",
  "controllersCost",
  "structureCost",
  "installCost",
  "subtotalCost",
  "taxAmount",
  "taxRatePct",
  "totalCost",
  "totalWithTax",
  "pricingBasis",
  "taxNote",
  "price",
  "currency",
  "marginPct",
  "discountAmount",
]);

/**
 * Recursively strips all dealer internal pricing and tax keys from a payload
 * before storing or serving public customer share links.
 */
export function stripCostFields<T>(input: T): T {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input.map((item) => stripCostFields(item)) as unknown as T;
  }
  if (typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (PRICING_KEYS.has(key)) continue;
      out[key] = stripCostFields(val);
    }
    return out as T;
  }
  return input;
}
