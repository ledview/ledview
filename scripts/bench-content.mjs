#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { PNG } from "pngjs";
import { chromium } from "playwright";

const ROOT = process.cwd();
const MEDIA_DIR = path.join(ROOT, ".test-media");
const PORT = 3155;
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
  return chromium.executablePath();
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

function createBackdropPng(filePath) {
  const w = 1280;
  const h = 720;
  const png = new PNG({ width: w, height: h });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = 190;
    png.data[i + 1] = 186;
    png.data[i + 2] = 180;
    png.data[i + 3] = 255;
  }
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

async function runSuite(browser, backdropPath, cpuRate) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);

  await page.addInitScript(() => {
    window.__longTasks = [];
    if (typeof PerformanceObserver !== "undefined") {
      try {
        const obs = new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            window.__longTasks.push({ start: e.startTime, dur: e.duration });
          }
        });
        obs.observe({ type: "longtask", buffered: true });
      } catch {
        // ignore
      }
    }
  });

  await page.goto(`${BASE_URL}/editor`, { waitUntil: "networkidle" });
  const gpuInfo = await page.evaluate(() => {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    if (!gl) return "no-webgl2";
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  });

  const bgInput = page.locator('input[type="file"][accept*="image"]').first();
  await bgInput.setInputFiles(backdropPath);
  await page.waitForTimeout(500);

  const placeBtn = page.getByTestId("place-screen-btn");
  if (await placeBtn.isVisible().catch(() => false)) {
    await placeBtn.click();
    await page.waitForTimeout(300);
  }

  const lookTab = page.getByRole("tab", { name: /^Look$/i }).or(page.getByRole("button", { name: /^Look$/i })).first();
  await lookTab.click();
  await page.waitForTimeout(200);

  if (cpuRate > 1) {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpuRate });
  }

  const files = [
    "image-24mp.jpg",
    "image-50mp.png",
    "banner-12000x3000.png",
    "animated-5mb.gif",
    "1080p-30fps-20mbps.mp4",
    "1080p-vertical-10s.mp4",
    "4k-60fps-50mbps.mp4",
  ];

  const rows = [];
  for (const name of files) {
    const fpath = path.join(MEDIA_DIR, name);
    if (!fs.existsSync(fpath)) continue;

    await page.evaluate(() => {
      window.__ledviewPerfLog = [];
      window.__longTasks = [];
      window.__ingestWallStart = performance.now();
    });

    console.error(`[bench cpu=${cpuRate}x] testing ${name}...`);
    const contentInput = page.locator('input[type="file"][accept*="video"]').last();
    await contentInput.setInputFiles(fpath);

    // Wait up to 8s for texture_upload / first_frame + autosave (1.6s)
    await page
      .waitForFunction(
        () => {
          const log = window.__ledviewPerfLog || [];
          return log.some((x) => x.stage === "texture_upload") && log.some((x) => x.stage === "first_frame");
        },
        null,
        { timeout: 10000 }
      )
      .catch(() => {});

    // Let autosave timer fire (if pending)
    await page.waitForTimeout(1700);

    const res = await page.evaluate(() => {
      const log = window.__ledviewPerfLog || [];
      const base = log.find((x) => x.stage === "file_chosen")?.ts ?? window.__ingestWallStart ?? 0;
      const stageMs = {};
      for (const e of log) {
        if (!(e.stage in stageMs)) {
          stageMs[e.stage] = +(e.ts - base).toFixed(1);
        }
      }
      const lts = window.__longTasks || [];
      const maxLongTask = lts.reduce((m, x) => Math.max(m, x.dur), 0);
      return {
        stageMs,
        maxLongTask: +maxLongTask.toFixed(1),
        longTaskCount: lts.length,
        fps: window.__ledviewPerf?.fps ?? 0,
      };
    });

    rows.push({ file: name, cpuRate, ...res });
  }

  // Drag & FPS during 4K60 playback
  let dragP95 = 0;
  let playbackFps = 0;
  let dragMaxLt = 0;
  await page.evaluate(() => {
    window.__longTasks = [];
  });
  await page.waitForTimeout(1100);
  playbackFps = await page.evaluate(() => window.__ledviewPerf?.fps ?? 0);

  const canvasBox = await page.locator("canvas").first().boundingBox();
  if (canvasBox) {
    const cx = canvasBox.x + canvasBox.width * 0.5;
    const cy = canvasBox.y + canvasBox.height * 0.5;
    const stepDurs = [];
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    for (let i = 1; i <= 25; i++) {
      const t0 = performance.now();
      await page.mouse.move(cx + i * 2, cy + (i % 3));
      stepDurs.push(+(performance.now() - t0).toFixed(2));
    }
    await page.mouse.up();
    stepDurs.sort((a, b) => a - b);
    dragP95 = stepDurs[Math.floor(stepDurs.length * 0.95)] ?? 0;
    dragMaxLt = await page.evaluate(() =>
      +(window.__longTasks || []).reduce((m, x) => Math.max(m, x.dur), 0).toFixed(1)
    );
  }

  // 10x replace/remove heap delta
  const memBefore = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? 0);
  const jpgPath = path.join(MEDIA_DIR, "image-24mp.jpg");
  const contentInput = page.locator('input[type="file"][accept*="video"]').last();
  for (let i = 0; i < 10; i++) {
    await contentInput.setInputFiles(jpgPath);
    await page.waitForTimeout(180);
    const clearBtn = page.getByRole("button", { name: /Remove|Clear content/i }).first();
    if (await clearBtn.isVisible().catch(() => false)) {
      await clearBtn.click();
      await page.waitForTimeout(80);
    }
  }
  const memAfter = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? 0);
  const memDeltaMb = +((memAfter - memBefore) / (1024 * 1024)).toFixed(2);

  await ctx.close();
  return { gpuInfo, cpuRate, rows, playbackFps, dragP95, dragMaxLt, memDeltaMb };
}

async function main() {
  const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  const serverProc = spawn(
    process.execPath,
    [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"],
    { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] }
  );
  const tmpBackdrop = path.join(os.tmpdir(), `ledview-bench-backdrop-${Date.now()}.png`);
  createBackdropPng(tmpBackdrop);

  const browser = await chromium.launch({
    headless: true,
    executablePath: findChromePath(),
    args: ["--no-sandbox", "--enable-webgl", "--use-gl=angle", "--use-angle=d3d11"],
  });

  try {
    await waitForServer(`${BASE_URL}/`);
    const r1 = await runSuite(browser, tmpBackdrop, 1);
    const r4 = await runSuite(browser, tmpBackdrop, 4);
    console.log(JSON.stringify({ r1, r4 }, null, 2));
  } finally {
    await browser.close().catch(() => {});
    serverProc.kill();
    fs.rmSync(tmpBackdrop, { force: true });
  }
}

main().catch((err) => {
  console.error("bench-content failed:", err);
  process.exit(1);
});
