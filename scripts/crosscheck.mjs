import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const OUT_CJS = path.join(ROOT, ".crosscheck-build.cjs");

async function main() {
  const { build } = await import("esbuild");
  await build({
    entryPoints: [
      path.join(ROOT, "src/lib/hardware/build.ts"),
      path.join(ROOT, "src/lib/hardware/catalog.ts"),
    ],
    outdir: path.join(ROOT, ".crosscheck-tmp"),
    bundle: true,
    platform: "node",
    format: "cjs",
    logLevel: "silent",
  });

  const { computeBuild } = await import(
    pathToFileURL(path.join(ROOT, ".crosscheck-tmp/build.js")).href
  );
  const { DEFAULT_CATALOG } = await import(
    pathToFileURL(path.join(ROOT, ".crosscheck-tmp/catalog.js")).href
  );

  // Deterministic PRNG (Mulberry32) so failures are 100% reproducible
  let seed = 20261128;
  const rand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const randInt = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));

  const bases = ["cabinet", "sqft", "m2"];
  const cases = [];

  for (let i = 0; i < 25; i++) {
    const product = DEFAULT_CATALOG[i % DEFAULT_CATALOG.length];
    const targetWidthMm = randInt(1200, 18000);
    const targetHeightMm = randInt(900, 10000);
    const mainsVoltage = [120, 220, 230, 240][randInt(0, 3)];
    const circuitAmps = [15, 16, 20, 32][randInt(0, 3)];
    const designMargin = Number((0.75 + rand() * 0.15).toFixed(2));
    const operatingBrightnessPct = [35, 65, 100, 130][randInt(0, 3)];
    const brightnessPowerExponent = Number((0.8 + rand() * 0.5).toFixed(2));
    const sparePct = randInt(2, 6);
    const threePhaseBalancing = i % 2 === 0;
    const portPixelCapacity = [400_000, 650_000, 900_000][randInt(0, 2)];
    const maxCabinetsPerChain = i % 3 === 0 ? randInt(3, 8) : undefined;
    const pricingBasis = bases[i % bases.length];
    const unitPriceOverride = randInt(12000, 85000);
    const taxRatePct = [0, 5, 12, 18][randInt(0, 3)];

    const input = {
      product,
      targetWidthMm,
      targetHeightMm,
      mainsVoltage,
      circuitAmps,
      designMargin,
      operatingBrightnessPct,
      brightnessPowerExponent,
      sparePct,
      threePhaseBalancing,
      portPixelCapacity,
      maxCabinetsPerChain,
      pricingBasis,
      unitPriceOverride,
      taxRatePct,
      controllers: [{ id: "c", name: "Sender", portPixelCapacity, ports: 40, maxPixels: 50_000_000, price: 0 }],
    };

    const s = computeBuild(input);
    cases.push({
      input,
      ts: {
        cols: s.size.cols,
        rows: s.size.rows,
        cabinetCount: s.size.cabinetCount,
        buildableWidthMm: s.size.buildableWidthMm,
        buildableHeightMm: s.size.buildableHeightMm,
        areaM2: s.size.areaM2,
        resolutionW: s.pixels.resolutionW,
        resolutionH: s.pixels.resolutionH,
        maxKw: s.power.maxKw,
        typicalKw: s.power.typicalKw,
        circuits: s.power.circuits,
        heatBtuPerHourMax: s.power.heatBtuPerHourMax,
        physicalCircuitsCount: s.powerMap.physicalCircuitsCount,
        phaseR: s.powerMap.threePhase.phaseLoadsWatts.R,
        phaseY: s.powerMap.threePhase.phaseLoadsWatts.Y,
        phaseB: s.powerMap.threePhase.phaseLoadsWatts.B,
        imbalancePct: s.powerMap.threePhase.imbalancePct,
        portsNeeded: s.data.portsNeeded,
        physicalPortCount: s.dataMap.physicalPortCount,
        netKg: s.weight.netKg,
        totalKg: s.weight.totalKg,
        spareCabinets: s.bom.spareCabinets,
        receivingCardsCount: s.bom.receivingCardsCount,
        dataMainCablesCount: s.bom.dataMainCablesCount,
        dataJumperCablesCount: s.bom.dataJumperCablesCount,
        totalWithTax: s.cost?.totalWithTax ?? null,
      },
    });
  }

  const jsonPayload = JSON.stringify(cases);
  const pyBin = process.platform === "win32" ? "py" : "python3";
  let run = spawnSync(pyBin, [path.join(ROOT, "scripts/crosscheck.py")], {
    input: jsonPayload,
    encoding: "utf8",
  });
  if (run.error) {
    run = spawnSync("python", [path.join(ROOT, "scripts/crosscheck.py")], {
      input: jsonPayload,
      encoding: "utf8",
    });
  }
  fs.rmSync(path.join(ROOT, ".crosscheck-tmp"), { recursive: true, force: true });
  if (fs.existsSync(OUT_CJS)) fs.unlinkSync(OUT_CJS);

  if (run.stdout) process.stdout.write(run.stdout);
  if (run.stderr) process.stderr.write(run.stderr);
  if (run.status !== 0) {
    process.exit(run.status ?? 1);
  }
}

main().catch((err) => {
  fs.rmSync(path.join(ROOT, ".crosscheck-tmp"), { recursive: true, force: true });
  console.error("CROSSCHECK FAILED:", err);
  process.exit(1);
});
