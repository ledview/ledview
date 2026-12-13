import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import * as esbuild from "esbuild";
import { chromium } from "playwright";
import { PNG } from "pngjs";

const ROOT = process.cwd();
const REPORT_MODE = process.argv.includes("--report");
const PORT = Number(process.env.SHAPES_E2E_PORT || 3142);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ledview-shapes-e2e-"));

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

function makeSolidBackdropPng(outPath, w = 1600, h = 900) {
  const png = new PNG({ width: w, height: h });
  for (let i = 0; i < w * h; i++) {
    png.data[i * 4] = 180;
    png.data[i * 4 + 1] = 178;
    png.data[i * 4 + 2] = 174;
    png.data[i * 4 + 3] = 255;
  }
  fs.writeFileSync(outPath, PNG.sync.write(png));
}

async function runUnitSweep() {
  const outJs = path.join(TMP_DIR, "shapes-unit.cjs");
  await esbuild.build({
    entryPoints: [path.join(ROOT, "scripts", "shapes-unit-runner.ts")],
    outfile: outJs,
    bundle: true,
    platform: "node",
    format: "cjs",
    tsconfig: path.join(ROOT, "tsconfig.json"),
    define: { "process.env.NODE_ENV": '"test"' },
  });
  const mod = await import("node:module");
  const require = mod.createRequire(import.meta.url);
  const { runUnitAndSeededShapeSweep } = require(outJs);
  return runUnitAndSeededShapeSweep();
}

async function inspectLiveDebugState(page) {
  return await page.evaluate(() => {
    const konvaContainer = document.querySelector(".konvajs-content");
    const rect = konvaContainer ? konvaContainer.getBoundingClientRect() : null;
    const konva = window.__ledviewKonvaDebug || null;
    const webgl = window.__ledviewWebglDebug || null;
    return {
      rect: rect
        ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
        : null,
      konva,
      webgl,
      devicePixelRatio: window.devicePixelRatio,
    };
  });
}

async function runPlaywrightShapeSweep(findings) {
  const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  const serverProc = spawn(
    process.execPath,
    [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"],
    { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] }
  );

  const backdropPng = path.join(TMP_DIR, "backdrop-1600x900.png");
  makeSolidBackdropPng(backdropPng, 1600, 900);

  let browser;
  try {
    await waitForServer(`${BASE_URL}/editor`);
    const exe = findChromePath();
    browser = await chromium.launch({
      headless: true,
      ...(exe ? { executablePath: exe } : {}),
      args: ["--use-gl=angle", "--use-angle=d3d11", "--enable-webgl"],
    });

    const shapes = ["flat", "curved", "cylindrical", "l-shape", "custom"];

    for (const dpr of [1, 2]) {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: dpr,
        acceptDownloads: true,
      });
      const page = await context.newPage();
      const seq = [];

      const verifyInvariants = async (shape, eventName, opts = { checkHandlesInCanvas: true }) => {
        seq.push(eventName);
        await page.waitForTimeout(100);
        const st = await inspectLiveDebugState(page);
        if (!st.rect || !st.konva || !st.webgl) {
          findings.push({
            shape,
            seedOrCase: `playwright-dpr${dpr}`,
            eventSequence: [...seq],
            invariant: 3,
            detail: "Missing Konva or WebGL debug state after event",
            numbers: { hasKonva: Boolean(st.konva), hasWebgl: Boolean(st.webgl) },
          });
          return st;
        }

        const k = st.konva;
        const g = st.webgl;
        const s0 = g.screens[0];
        if (!s0) {
          findings.push({
            shape,
            seedOrCase: `playwright-dpr${dpr}`,
            eventSequence: [...seq],
            invariant: 3,
            detail: "No screen present in WebGL render telemetry",
            numbers: {},
          });
          return st;
        }

        // Invariant 1: positive camera depth
        if (!(s0.minCameraDepthMm > 10)) {
          findings.push({
            shape,
            seedOrCase: `playwright-dpr${dpr}`,
            eventSequence: [...seq],
            invariant: 1,
            detail: `Camera depth minZc=${s0.minCameraDepthMm} <= 10 mm`,
            numbers: { minCameraDepthMm: s0.minCameraDepthMm },
          });
        }

        // Invariant 2: no NaN/Infinity
        if (s0.anyNonFinite || !Number.isFinite(k.viewScale) || !Number.isFinite(g.viewScale)) {
          findings.push({
            shape,
            seedOrCase: `playwright-dpr${dpr}`,
            eventSequence: [...seq],
            invariant: 2,
            detail: "Non-finite vertex or view transform",
            numbers: { anyNonFinite: s0.anyNonFinite, kScale: k.viewScale, gScale: g.viewScale },
          });
        }

        // Invariant 3: projected bbox intersects photo & center inside photo
        const b = s0.boundsPhoto;
        const cx = b.minX + b.width / 2;
        const cy = b.minY + b.height / 2;
        const intersects = b.maxX >= 0 && b.minX <= g.photoW && b.maxY >= 0 && b.minY <= g.photoH;
        const centerInside = cx >= 0 && cx <= g.photoW && cy >= 0 && cy <= g.photoH;
        if (!intersects || !centerInside) {
          findings.push({
            shape,
            seedOrCase: `playwright-dpr${dpr}`,
            eventSequence: [...seq],
            invariant: 3,
            detail: `Screen center (${cx.toFixed(1)}, ${cy.toFixed(1)}) escaped photo ${g.photoW}x${g.photoH}`,
            numbers: { minX: b.minX, maxX: b.maxX, minY: b.minY, maxY: b.maxY, cx, cy },
          });
        }

        // Invariant 5a: Shared photo-to-canvas matrix (zoom, pan, DPR)
        const scaleDiff = Math.abs(k.viewScale - g.viewScale);
        const panDiff = Math.hypot(k.panOffset.x - g.panOffset.x, k.panOffset.y - g.panOffset.y);
        const dprDiff = Math.abs(k.dpr - g.dpr);
        if (scaleDiff > 1e-4 || panDiff > 0.5 || dprDiff > 0.01) {
          findings.push({
            shape,
            seedOrCase: `playwright-dpr${dpr}`,
            eventSequence: [...seq],
            invariant: 5,
            detail: `Konva and WebGL transforms diverged (dScale=${scaleDiff.toFixed(4)}, dPan=${panDiff.toFixed(2)}, dDpr=${dprDiff.toFixed(2)} kDpr=${k.dpr} gDpr=${g.dpr.toFixed(3)} cw=${g.canvasW} kv=${k.viewportW})`,
            numbers: { kScale: k.viewScale, gScale: g.viewScale, panDiff, kDpr: k.dpr, gDpr: g.dpr },
          });
        }

        // Invariant 5b: Every Konva handle within <= 1 px of corresponding WebGL vertex (for non-custom or matching polygons)
        if (k.handlesStagePx.length > 0 && s0.cornerStagePts.length > 0) {
          for (const h of k.handlesStagePx) {
            if (opts.checkHandlesInCanvas) {
              if (h.x < 0 || h.x > k.viewportW || h.y < 0 || h.y > k.viewportH) {
                findings.push({
                  shape,
                  seedOrCase: `playwright-dpr${dpr}`,
                  eventSequence: [...seq],
                  invariant: 4,
                  detail: `Handle (${h.x.toFixed(1)}, ${h.y.toFixed(1)}) outside visible canvas (${k.viewportW}x${k.viewportH})`,
                  numbers: { hx: h.x, hy: h.y, vw: k.viewportW, vh: k.viewportH },
                });
              }
            }
            // Only compare corner distance cleanly for shapes whose handles map directly to wing corner vertices
            if (shape !== "l-shape") {
              let bestDist = Infinity;
              for (const gp of s0.cornerStagePts) {
                const d = Math.hypot(gp.x - h.x, gp.y - h.y);
                if (d < bestDist) bestDist = d;
              }
              if (bestDist > 1.0) {
                findings.push({
                  shape,
                  seedOrCase: `playwright-dpr${dpr}`,
                  eventSequence: [...seq],
                  invariant: 5,
                  detail: `Handle (${h.x.toFixed(1)}, ${h.y.toFixed(1)}) > 1.0 px from nearest WebGL corner (dist=${bestDist.toFixed(2)} px)`,
                  numbers: { hx: h.x, hy: h.y, bestDist },
                });
              }
            }
          }
        }
        return st;
      };

      await page.goto(`${BASE_URL}/editor`, { waitUntil: "networkidle" });
      await page.locator("input[accept*='video/mp4']").first().setInputFiles(backdropPng);
      await page.locator(".konvajs-content canvas").first().waitFor({ state: "visible", timeout: 15000 });

      for (const shape of shapes) {
        await page.getByTestId(`shape-option-${shape}`).click();
        const stInit = await verifyInvariants(shape, `select-${shape}`);

        // Drag each corner handle slightly inward/outward & verify invariants + <= 1px alignment
        const handleCount = Math.min(4, stInit?.konva?.handlesStagePx?.length ?? 0);
        for (let hi = 0; hi < handleCount; hi++) {
          const curSt = await inspectLiveDebugState(page);
          const h = curSt?.konva?.handlesStagePx?.[hi];
          if (h && curSt?.rect) {
            const sx = curSt.rect.left + h.x;
            const sy = curSt.rect.top + h.y;
            const dx = hi === 0 || hi === 3 ? 14 : -14;
            const dy = hi < 2 ? 12 : -12;
            await page.mouse.move(sx, sy);
            await page.mouse.down();
            await page.mouse.move(sx + dx, sy + dy, { steps: 4 });
            await page.mouse.up();
            await verifyInvariants(shape, `${shape}:drag-handle-${hi}`);
          }
        }

        // Width & height change (10000 x 5000 mm -> triggers keep-in-view proportional fit)
        await page.getByTestId("tab-quote").click();
        const wInput = page.locator(shape === "cylindrical" ? "#column-circumference-mm" : "#quote-width-mm");
        await wInput.fill("10000");
        await wInput.press("Enter");
        await verifyInvariants(shape, `${shape}:width-10000`);

        // Change product
        await page.getByTestId("product-picker-btn").click();
        await page.getByTestId("product-option-typical-outdoor-p6").click();
        await verifyInvariants(shape, `${shape}:product-p6`);

        // Change lens focal length (18mm wide & back to 26mm)
        await page.getByTestId("tab-advanced").click();
        await page.getByTestId("lens-focal-select").selectOption("18");
        await verifyInvariants(shape, `${shape}:focal-18mm`);
        await page.getByTestId("lens-focal-select").selectOption("26");
        await page.getByTestId("tab-quote").click();

        // Tight radius for curved
        if (shape === "curved") {
          const radInput = page.locator('input[type="range"]').first();
          if (await radInput.count()) {
            await radInput.fill("2.5");
            await radInput.dispatchEvent("change");
            await verifyInvariants(shape, `${shape}:radius-2.5m`);
          }
        }

        // Whole screen drag + Undo + Redo
        const preDrag = await inspectLiveDebugState(page);
        if (preDrag?.rect) {
          const cx = preDrag.rect.left + preDrag.rect.width / 2;
          const cy = preDrag.rect.top + preDrag.rect.height / 2;
          await page.mouse.move(cx, cy);
          await page.mouse.down();
          await page.mouse.move(cx + 35, cy - 20, { steps: 5 });
          await page.mouse.up();
          await verifyInvariants(shape, `${shape}:move-whole`);
          await page.keyboard.press("Control+z");
          await verifyInvariants(shape, `${shape}:undo`);
          await page.keyboard.press("Control+y");
          await verifyInvariants(shape, `${shape}:redo`);
        }

        // Zoom in + pan + Fit shortcut ("f")
        await page.getByLabel("Zoom in").click();
        await verifyInvariants(shape, `${shape}:zoom-in`, { checkHandlesInCanvas: false });
        // Space + drag pan Stage
        const stPan = await inspectLiveDebugState(page);
        if (stPan?.rect) {
          await page.keyboard.down("Space");
          await page.mouse.move(stPan.rect.left + 80, stPan.rect.top + 80);
          await page.mouse.down();
          await page.mouse.move(stPan.rect.left + 120, stPan.rect.top + 100, { steps: 4 });
          await page.mouse.up();
          await page.keyboard.up("Space");
          await verifyInvariants(shape, `${shape}:zoom-pan`, { checkHandlesInCanvas: false });
        }
        await page.keyboard.press("f");
        await verifyInvariants(shape, `${shape}:fit-F`);

        // Reset screen button
        await page.getByTestId("reset-screen-btn").click();
        await verifyInvariants(shape, `${shape}:reset-screen`);
      }

      // Window resize check
      await page.setViewportSize({ width: 1024, height: 720 });
      await verifyInvariants("custom", "resize-1024x720");
      await page.setViewportSize({ width: 1440, height: 900 });
      await verifyInvariants("custom", "resize-1440x900");

      // Save .ledview -> reload & verify persisted scene
      const [dl] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: /^Save$/i }).click(),
      ]);
      const savedPath = path.join(TMP_DIR, `saved-dpr${dpr}.ledview`);
      await dl.saveAs(savedPath);
      await page.reload({ waitUntil: "networkidle" });
      await page.locator("input[type='file'][accept*='.ledview']").setInputFiles(savedPath);
      await page.locator(".konvajs-content canvas").first().waitFor({ state: "visible", timeout: 15000 });
      await verifyInvariants("custom", "save-and-reload");

      await context.close();
    }
  } finally {
    if (browser) await browser.close();
    serverProc.kill();
  }
}

function writeMarkdownReport(unitRes, browserFindings) {
  const all = [...unitRes.findings, ...browserFindings];
  const byShapeInv = new Map();
  for (const f of all) {
    const key = `${f.shape}|inv-${f.invariant}`;
    if (!byShapeInv.has(key)) byShapeInv.set(key, []);
    byShapeInv.get(key).push(f);
  }

  const lines = [
    "# Shape Invariant Bug Reproduction & Verification Log",
    "",
    `Updated on ${new Date().toISOString()} from \`npm run test:shapes\`.`,
    `- Unit + 300 seeded layouts/shape checks run: **${unitRes.totalChecks}**`,
    `- Remaining invariant violations: **${all.length}** (${byShapeInv.size} unique shape/invariant groups)`,
  ];

  if (all.length === 0) {
    lines.push("", "All Phase 1 shape invariants currently pass (**0 failures**).");
  }

  const docsDir = path.join(ROOT, "docs");
  fs.mkdirSync(docsDir, { recursive: true });
  fs.writeFileSync(path.join(docsDir, "shape-bugs.md"), lines.join("\n"), "utf8");
}

async function main() {
  try {
    const unitRes = await runUnitSweep();
    const browserFindings = [];
    await runPlaywrightShapeSweep(browserFindings);

    const totalFailures = unitRes.findings.length + browserFindings.length;
    console.log(
      `[test:shapes] Checks=${unitRes.totalChecks}, unitFailures=${unitRes.findings.length}, browserFailures=${browserFindings.length}`
    );

    if (REPORT_MODE) {
      writeMarkdownReport(unitRes, browserFindings);
      return;
    }

    if (totalFailures > 0) {
      for (const f of [...unitRes.findings.slice(0, 8), ...browserFindings.slice(0, 8)]) {
        console.error(`[FAIL ${f.shape} inv-${f.invariant}] ${f.detail} (${f.eventSequence.slice(-3).join(" -> ")})`);
      }
    }
    assert.equal(
      totalFailures,
      0,
      `Detected ${totalFailures} shape invariant violations`
    );
    console.log("ALL SHAPE INVARIANTS PASSED (0 failures across unit + 1500 seeded layouts + Playwright)!");
  } finally {
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("TEST:SHAPES FAILED:", err);
  process.exit(1);
});
