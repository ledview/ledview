import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import { jsPDF } from "jspdf";

const ROOT = process.cwd();
const SCENES_DIR = path.join(ROOT, "fixtures", "scenes");
const GOLDEN_DIR = path.join(ROOT, "fixtures", "golden");
const EXPORTS_DIR = path.join(ROOT, "exports");
const PORT = Number(process.env.GOLDEN_PORT || 3112);
const BASE_URL = process.env.LEDVIEW_URL || `http://127.0.0.1:${PORT}`;
const UPDATE_MODE = process.argv.includes("--update");
const ONLY_ARG = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
const MAX_DIFF_PCT = 0.5;

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for server at ${url}`);
}

async function launchBrowser() {
  const args = ["--use-gl=angle", "--use-angle=d3d11", "--enable-webgl"];
  for (const channel of ["chrome", "msedge", undefined]) {
    try {
      return await chromium.launch({
        headless: true,
        ...(channel ? { channel } : {}),
        args,
      });
    } catch {
      // try next browser channel
    }
  }
  throw new Error("Could not launch Chromium, Edge, or Chrome via Playwright.");
}

function comparePngBuffers(bufA, bufB) {
  const imgA = PNG.sync.read(bufA);
  const imgB = PNG.sync.read(bufB);
  if (imgA.width !== imgB.width || imgA.height !== imgB.height) {
    return {
      ok: false,
      diffPct: 100,
      reason: `Dimension mismatch: ${imgA.width}x${imgA.height} vs ${imgB.width}x${imgB.height}`,
    };
  }
  const totalPixels = imgA.width * imgA.height;
  let diffPixels = 0;
  for (let i = 0; i < imgA.data.length; i += 4) {
    const dr = Math.abs(imgA.data[i] - imgB.data[i]);
    const dg = Math.abs(imgA.data[i + 1] - imgB.data[i + 1]);
    const db = Math.abs(imgA.data[i + 2] - imgB.data[i + 2]);
    const da = Math.abs(imgA.data[i + 3] - imgB.data[i + 3]);
    if (dr > 2 || dg > 2 || db > 2 || da > 2) {
      diffPixels++;
    }
  }
  const diffPct = (diffPixels / Math.max(1, totalPixels)) * 100;
  return {
    ok: diffPct <= MAX_DIFF_PCT,
    diffPct,
    diffPixels,
    totalPixels,
  };
}

function writeBuildSheetPdf(outPath, sceneName, report, pngBuf) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(`LedView Build Sheet — ${sceneName}`, 14, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Product: ${report.productName} (${report.shape})`, 14, 26);
  doc.text(
    `Scale: ${report.scaleLabel}  |  Lens: ${report.lensLabel}  |  Camera: ${report.cameraConfidence.toUpperCase()} (${report.formattedError})`,
    14,
    32
  );
  doc.text(
    `Aspect: recovered ${report.recoveredAspect.toFixed(2)}:1 / buildable ${report.buildableAspect.toFixed(2)}:1  |  Worst: ${report.worstCorner}`,
    14,
    37
  );

  if (report.showIndicativeBanner) {
    doc.setTextColor(180, 95, 0);
    doc.setFont("helvetica", "bold");
    doc.text("Indicative: size not verified", 14, 42);
    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "normal");
  }

  // Embed preview PNG
  const imgDataUrl = `data:image/png;base64,${pngBuf.toString("base64")}`;
  doc.addImage(imgDataUrl, "PNG", 14, 47, 182, 102);

  let y = 156;
  const rows = [
    ["Buildable Size", `${report.buildableWidthMm} × ${report.buildableHeightMm} mm`],
    ["Resolution", `${report.resolutionW} × ${report.resolutionH} px`],
    ["Cabinets", `${report.cabinets} (${report.cols} × ${report.rows})`],
    ["Power (Max / Typ)", `${report.maxKw.toFixed(2)} kW / ${report.typicalKw.toFixed(2)} kW`],
    ["Total Weight", `${report.weightKg.toFixed(1)} kg`],
    ["Data Ports", `${report.ports}`],
  ];
  if (report.arcInfo) {
    rows.push([
      "Curved Arc",
      `R=${report.arcInfo.radiusMm} mm, Chord=${report.arcInfo.chordWidthMm} mm, Sagitta=${report.arcInfo.sagittaMm} mm, ${report.arcInfo.anglePerCabinetDeg}°/cab`,
    ]);
  }

  for (const [k, v] of rows) {
    doc.setFont("helvetica", "bold");
    doc.text(`${k}:`, 14, y);
    doc.setFont("helvetica", "normal");
    doc.text(v, 65, y);
    y += 7;
  }

  if (report.warnings.length > 0) {
    y += 4;
    doc.setFont("helvetica", "bold");
    doc.text("Warnings:", 14, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    for (const w of report.warnings) {
      doc.text(`- ${w}`, 14, y, { maxWidth: 180 });
      y += 6;
    }
  }

  const pdfArrayBuffer = doc.output("arraybuffer");
  fs.writeFileSync(outPath, Buffer.from(pdfArrayBuffer));
}

async function main() {
  fs.mkdirSync(GOLDEN_DIR, { recursive: true });
  fs.mkdirSync(EXPORTS_DIR, { recursive: true });

  const sceneFiles = fs
    .readdirSync(SCENES_DIR)
    .filter((f) => f.endsWith(".ledview") && (!ONLY_ARG || f.replace(/\.ledview$/, "") === ONLY_ARG))
    .sort();

  if (sceneFiles.length === 0) {
    throw new Error(`No .ledview files found in ${SCENES_DIR}`);
  }

  let serverProc = null;
  if (!process.env.LEDVIEW_URL) {
    const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
    serverProc = spawn(process.execPath, [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"], {
      cwd: ROOT,
      stdio: ["ignore", "pipe", "pipe"],
    });
    await waitForServer(`${BASE_URL}/fixture-render`);
  }

  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  try {
    await page.goto(`${BASE_URL}/fixture-render`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => typeof window.__renderFixture === "function", {
      timeout: 15000,
    });

    const reportRows = [];
    let failures = 0;

    for (const file of sceneFiles) {
      const name = file.replace(/\.ledview$/, "");
      const doc = JSON.parse(fs.readFileSync(path.join(SCENES_DIR, file), "utf8"));
      if (doc.background?.dataUrl?.startsWith("/api/fixture-photo?name=")) {
        const photoName = path.basename(decodeURIComponent(doc.background.dataUrl.split("name=")[1] || ""));
        const photoPath = path.join(ROOT, "fixtures", "photos", photoName);
        if (fs.existsSync(photoPath)) {
          doc.background.dataUrl = `data:image/jpeg;base64,${fs.readFileSync(photoPath).toString("base64")}`;
        }
      }

      // 1. Golden 1600px DPR 1 render
      const goldenRes = await page.evaluate(
        ({ doc }) => window.__renderFixture(doc, { targetWidth: 1600 }),
        { doc }
      );
      const actualBuf = Buffer.from(goldenRes.pngBase64, "base64");
      const goldenPath = path.join(GOLDEN_DIR, `${name}.png`);

      if (UPDATE_MODE) {
        fs.writeFileSync(goldenPath, actualBuf);
        console.log(
          `[UPDATED] ${name} -> golden (${goldenRes.width}x${goldenRes.height}, renderer=${goldenRes.rendererUsed})`
        );
      } else {
        if (!fs.existsSync(goldenPath)) {
          console.error(`[FAIL] ${name}: missing golden file ${goldenPath}`);
          failures++;
          continue;
        }
        const expectedBuf = fs.readFileSync(goldenPath);
        const cmp = comparePngBuffers(actualBuf, expectedBuf);
        if (!cmp.ok) {
          console.error(
            `[FAIL] ${name} (${goldenRes.rendererUsed}): pixel diff ${cmp.diffPct.toFixed(3)}% > ${MAX_DIFF_PCT}% (${cmp.reason || `${cmp.diffPixels}/${cmp.totalPixels} px`})`
          );
          failures++;
        } else {
          console.log(
            `[PASS] ${name} (${goldenRes.rendererUsed}): diff ${cmp.diffPct.toFixed(4)}% (${cmp.diffPixels}/${cmp.totalPixels} px <= ${MAX_DIFF_PCT}%)`
          );
        }
      }
    }

    if (UPDATE_MODE) {
      for (const file of sceneFiles) {
        const name = file.replace(/\.ledview$/, "");
        const doc = JSON.parse(fs.readFileSync(path.join(SCENES_DIR, file), "utf8"));
        if (doc.background?.dataUrl?.startsWith("/api/fixture-photo?name=")) {
          const photoName = path.basename(decodeURIComponent(doc.background.dataUrl.split("name=")[1] || ""));
          const photoPath = path.join(ROOT, "fixtures", "photos", photoName);
          if (fs.existsSync(photoPath)) {
            doc.background.dataUrl = `data:image/jpeg;base64,${fs.readFileSync(photoPath).toString("base64")}`;
          }
        }
        const goldenBuf = fs.readFileSync(path.join(GOLDEN_DIR, `${name}.png`));

        // Native export twice -> assert byte-identical
        const nativeA = await page.evaluate(({ doc }) => window.__renderFixture(doc), { doc });
        const nativeB = await page.evaluate(({ doc }) => window.__renderFixture(doc), { doc });
        const bufA = Buffer.from(nativeA.pngBase64, "base64");
        const bufB = Buffer.from(nativeB.pngBase64, "base64");
        if (!bufA.equals(bufB)) {
          throw new Error(`Non-deterministic native export for ${name}!`);
        }

        fs.writeFileSync(path.join(EXPORTS_DIR, `${name}.png`), bufA);
        writeBuildSheetPdf(
          path.join(EXPORTS_DIR, `${name}-buildsheet.pdf`),
          name,
          nativeA.report,
          goldenBuf
        );

        console.log(`[EXPORTED] ${name} -> native (${nativeA.width}x${nativeA.height}), byte-identical=true`);
        reportRows.push({ name, ...nativeA.report });
      }
    }

    if (UPDATE_MODE && reportRows.length > 0) {
      const lines = [
        "# LedView v1.7 Scene Export Report (Camera Solver v2)",
        "",
        "| Scene | Camera Confidence | Reprojection Error | Worst-Corner Residual | Recovered Aspect | Buildable Aspect | Focal (35 mm eq.) | Lens Source | Scale Source | Buildable Size | Resolution | Cabinets | Power (Max) | Weight | Ports | Warnings |",
        "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|",
      ];
      for (const r of reportRows) {
        const scaleText = r.scaleSource === "none" ? "Scale: not set" : r.scaleLabel;
        const lensText = r.lensSource === "vanishing_lines" ? "from vanishing lines" : r.lensSource;
        const warnText = r.warnings.length > 0 ? r.warnings.join("; ") : "None";
        const errText =
          r.spineResidualPx !== undefined
            ? `${r.formattedError} (spine ${r.spineResidualPx.toFixed(2)} px, ${r.cornerAngleDeg?.toFixed(1)}°)`
            : r.formattedError;
        lines.push(
          `| \`${r.name}\` | ${r.cameraConfidence} | ${errText} | ${r.worstCorner} | ${r.recoveredAspect.toFixed(2)}:1 | ${r.buildableAspect.toFixed(2)}:1 | ${r.focal35mm.toFixed(1)} mm | ${lensText} | ${scaleText} | ${r.buildableWidthMm} × ${r.buildableHeightMm} mm | ${r.resolutionW} × ${r.resolutionH} px | ${r.cabinets} (${r.cols}×${r.rows}) | ${r.maxKw.toFixed(2)} kW | ${r.weightKg.toFixed(1)} kg | ${r.ports} | ${warnText} |`
        );
      }
      lines.push(
        "",
        "## Notes",
        "- `ksfe-corner` (`medium` confidence, 2.55 px RMS / 1.91 px shared spine): Adding an explicit measurement from `measurements.json` + slightly tighter mullion clicks reaches `high`; camera angle solves cleanly at 90.6° using `vanishing_lines` (32.6 mm eq.).",
        "- `window-opening`: Intentional daylight-honesty warning (`Transparent P3.91`, 4,500 nits / IP40 in `direct_sun` backlit opening).",
        "- `feroze-storefront`: Intentional washout warning preserved (`Outdoor High-Brite P4`, 5,500 nits in `direct_sun` exposure).",
        "- `bench-interior` and `monarch-glass` remain deferred per spec."
      );
      fs.writeFileSync(path.join(EXPORTS_DIR, "report.md"), lines.join("\n"), "utf8");
      console.log(`[UPDATED] exports/report.md`);
    }

    if (failures > 0) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    if (serverProc) {
      serverProc.kill();
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
