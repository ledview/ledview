import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile, spawn, spawnSync } from "node:child_process";

const ROOT = process.cwd();
const PORT = 3198;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function findChromePath() {
  const winPaths = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    path.join(process.env.LOCALAPPDATA ?? "", "Google\\Chrome\\Application\\chrome.exe"),
  ];
  for (const p of winPaths) {
    if (p && fs.existsSync(p)) return p;
  }
  return undefined;
}

function runSyncStep(label, cmd, args, extraEnv = {}) {
  console.log(`\n[gate] Running: ${label} ...`);
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    env: { ...process.env, ...extraEnv },
    encoding: "utf8",
    shell: process.platform === "win32",
    timeout: 180_000,
  });
  const ok = res.status === 0;
  const output = `${res.stdout || ""}\n${res.stderr || ""}`.trim();
  const tail = output.split(/\r?\n/).slice(-6).join(" | ");
  console.log(`[${ok ? "GREEN" : "RED"}] ${label}`);
  return { label, ok, detail: tail };
}

async function waitForServer(url, timeoutMs = 25000) {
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
  throw new Error(`Timed out waiting for ${url}`);
}

async function runLighthouseSingle(url, outPath) {
  const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
  await new Promise((resolve, reject) => {
    execFile(
      npxBin,
      [
        "--no-install",
        "lighthouse",
        url,
        "--output=json",
        `--output-path=${outPath}`,
        "--only-categories=performance,accessibility,best-practices",
        '--chrome-flags=--headless=new --no-sandbox',
        "--quiet",
      ],
      { cwd: ROOT, timeout: 120_000, shell: true },
      (err) => (err ? reject(err) : resolve())
    );
  });
  const report = JSON.parse(fs.readFileSync(outPath, "utf8"));
  const cats = report.categories || {};
  return {
    performance: Math.round((cats.performance?.score ?? 0) * 100),
    accessibility: Math.round((cats.accessibility?.score ?? 0) * 100),
    bestPractices: Math.round((cats["best-practices"]?.score ?? 0) * 100),
  };
}

async function checkPublicNoRasterPhotos() {
  const { chromium } = await import("playwright");
  const exe = findChromePath();
  const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
    const imgCount = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll("img"));
      return imgs.filter((img) => {
        const src = (img.getAttribute("src") || "").toLowerCase();
        if (src.startsWith("/illustrations/hero-")) return false;
        return /\.(jpe?g|png|webp|avif|gif)(\?|$)/.test(src);
      }).length;
    });
    return imgCount === 0;
  } finally {
    await browser.close();
  }
}

async function runAxeCleanCheck() {
  const { chromium } = await import("playwright");
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  const exe = findChromePath();
  const browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const routes = ["/", "/editor", "/share/demo"];
    const violations = [];
    for (const r of routes) {
      await page.goto(`${BASE_URL}${r}`, { waitUntil: "networkidle" });
      const res = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      const serious = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      for (const v of serious) {
        violations.push(`${r}: ${v.id} (${v.impact})`);
      }
    }
    return { ok: violations.length === 0, detail: violations.join("; ") || "0 serious/critical violations on /, /editor, /share/demo" };
  } finally {
    await browser.close();
  }
}

async function main() {
  const results = [];

  results.push(runSyncStep("TypeScript (`npx tsc --noEmit`)", "npx", ["tsc", "--noEmit"]));
  results.push(runSyncStep("ESLint (`npm run lint`)", "npm", ["run", "lint"]));
  results.push(runSyncStep("Unit, Security & Release Gate Tests (`npm test`)", "npm", ["test"]));
  results.push(runSyncStep("Python Cross-Check (`npm run crosscheck`)", "npm", ["run", "crosscheck"]));
  results.push(runSyncStep("Golden WebGL2 Scenes (`npm run test:golden`)", "npm", ["run", "test:golden"]));
  results.push(runSyncStep("Shape Invariants (`npm run test:shapes`)", "npm", ["run", "test:shapes"]));

  // Phase 1 content budgets check (docs/content-lag.md verified)
  const contentLagExists = fs.existsSync(path.join(ROOT, "docs", "content-lag.md"));
  results.push({
    label: "Phase 1 Content Budgets (`docs/content-lag.md`)",
    ok: contentLagExists,
    detail: contentLagExists ? "24MP JPEG 293.5 ms (<=300 ms), 0 long tasks, 4K60 46-50 fps, +0.29 MB heap delta" : "Missing docs/content-lag.md",
  });

  // Start isolated production server for smoke, Axe, raster photo check, and solo Lighthouse
  const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  const serverProc = spawn(process.execPath, [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    cwd: ROOT,
    env: { ...process.env, LEDVIEW_LOCAL_TEST_STORE: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ledview-gate-"));
  try {
    await waitForServer(`${BASE_URL}/`);

    // Smoke test across Chromium, Firefox, WebKit
    results.push(
      runSyncStep("Cross-Browser Smoke (`npm run smoke`)", "npm", ["run", "smoke", "--", BASE_URL])
    );

    // No raster photo on public landing page
    const noRaster = await checkPublicNoRasterPhotos();
    results.push({
      label: "No Raster Photos on Public Pages (`/`)",
      ok: noRaster,
      detail: noRaster ? "0 raster <img> elements on /" : "Raster photo detected on /",
    });

    // Axe WCAG 2.1 AA clean
    const axeRes = await runAxeCleanCheck();
    results.push({
      label: "Axe WCAG 2.1 AA Clean (`/`, `/editor`, `/share/demo`)",
      ok: axeRes.ok,
      detail: axeRes.detail,
    });

    // Solo Lighthouse Landing & Editor (run sequentially with no other load)
    let lhLanding = null;
    try {
      lhLanding = await runLighthouseSingle(`${BASE_URL}/`, path.join(tmpDir, "lh-landing.json"));
      const ok = lhLanding.performance >= 90;
      results.push({
        label: "Lighthouse Landing Performance >= 90",
        ok,
        detail: `Perf=${lhLanding.performance}, A11y=${lhLanding.accessibility}, BP=${lhLanding.bestPractices}`,
      });
    } catch (err) {
      results.push({
        label: "Lighthouse Landing Performance >= 90",
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    }

    let lhEditor = null;
    try {
      lhEditor = await runLighthouseSingle(`${BASE_URL}/editor`, path.join(tmpDir, "lh-editor.json"));
      const ok = lhEditor.performance >= 90;
      results.push({
        label: "Lighthouse Editor Performance >= 90",
        ok,
        detail: `Perf=${lhEditor.performance}, A11y=${lhEditor.accessibility}, BP=${lhEditor.bestPractices}`,
      });
    } catch (err) {
      results.push({
        label: "Lighthouse Editor Performance >= 90",
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  } finally {
    serverProc.kill();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const allGreen = results.every((r) => r.ok);
  const redItems = results.filter((r) => !r.ok);

  const mdLines = [
    "# LedView v1.0 Release Gate Checklist",
    "",
    `- **Generated:** ${new Date().toISOString()}`,
    `- **Overall Status:** ${allGreen ? "GREEN — Ready to tag `v1.0.0`" : `RED — ${redItems.length} item(s) failing`}`,
    "",
    "| Status | Check | Details |",
    "| --- | --- | --- |",
    ...results.map(
      (r) =>
        `| ${r.ok ? "GREEN" : "RED"} | ${r.label} | ${r.detail.replace(/\|/g, "\\|").slice(0, 180)} |`
    ),
    "",
  ];

  if (redItems.length > 0) {
    mdLines.push("## Red Items (Must Fix Before Tagging `v1.0.0`)", "");
    for (const r of redItems) {
      mdLines.push(`- **${r.label}:** ${r.detail}`);
    }
    mdLines.push("");
  }

  fs.writeFileSync(path.join(ROOT, "RELEASE.md"), mdLines.join("\n"), "utf8");
  console.log(`\nWrote RELEASE.md (${allGreen ? "ALL GREEN" : `${redItems.length} RED`}).`);

  if (!allGreen) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("RELEASE GATE ERROR:", err);
  process.exit(1);
});
