import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { spawn, execFileSync } from "node:child_process";
import { chromium } from "playwright";
import * as esbuild from "esbuild";

const ROOT = process.cwd();
const PORT = Number(process.env.PERF_PORT || 3105);
const BASE_URL = process.env.LEDVIEW_URL || `http://127.0.0.1:${PORT}`;
const JSON_OUT = process.argv.find((a) => a.startsWith("--json="))?.slice(7);
const WITH_LIGHTHOUSE = process.argv.includes("--lighthouse");
const TEMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ledview-perf-"));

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
  throw new Error(`Timed out waiting for server at ${url}`);
}

function startProductionServer() {
  const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  return spawn(process.execPath, [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

async function launchPerfBrowser() {
  const args = [
    "--enable-precise-memory-info",
    "--use-gl=angle",
    "--use-angle=d3d11",
    "--enable-webgl",
  ];
  for (const channel of ["chrome", "msedge", undefined]) {
    try {
      return await chromium.launch({
        headless: true,
        ...(channel ? { channel } : {}),
        args,
      });
    } catch {
      // try next channel
    }
  }
  throw new Error("Could not launch Chrome/Edge/Chromium for perf suite.");
}

async function measureInitialRouteJs(browser, routePath) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  let gzipBytes = 0;
  let rawBytes = 0;
  const scripts = [];
  const seen = new Set();

  // Record script requests executed before/at load event (excludes lazy hover/idle Next.js Link prefetch)
  let pastLoad = false;
  page.on("load", () => {
    pastLoad = true;
  });

  page.on("response", async (res) => {
    try {
      if (pastLoad) return;
      const url = res.url();
      const rt = res.request().resourceType();
      if (rt === "script" && url.includes("/_next/static/")) {
        if (seen.has(url)) return;
        seen.add(url);
        const body = await res.body();
        const gz = zlib.gzipSync(body).byteLength;
        rawBytes += body.byteLength;
        gzipBytes += gz;
        scripts.push({ name: path.basename(url), gzipKB: Number((gz / 1024).toFixed(1)) });
      }
    } catch {
      // ignore
    }
  });

  await page.goto(`${BASE_URL}${routePath}`, { waitUntil: "load" });
  await page.waitForTimeout(300);
  await ctx.close();
  return {
    scripts: scripts.length,
    rawKB: Number((rawBytes / 1024).toFixed(1)),
    gzipKB: Number((gzipBytes / 1024).toFixed(1)),
    topChunks: scripts.sort((a, b) => b.gzipKB - a.gzipKB).slice(0, 6),
  };
}

async function runLighthouseAudit(url) {
  const { execFile } = await import("node:child_process");
  const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
  const outJson = path.join(TEMP_DIR, `lh-${Date.now()}.json`);
  try {
    await new Promise((resolve, reject) => {
      execFile(
        npxBin,
        [
          "--no-install",
          "lighthouse",
          url,
          "--output=json",
          `--output-path=${outJson}`,
          "--only-categories=performance,accessibility,best-practices",
          '--chrome-flags=--headless=new --no-sandbox',
          "--quiet",
        ],
        { cwd: ROOT, timeout: 120000, shell: true },
        (err) => (err ? reject(err) : resolve())
      );
    });
  } catch {
    return null;
  }
  if (!fs.existsSync(outJson)) return null;
  const report = JSON.parse(fs.readFileSync(outJson, "utf8"));
  const cats = report.categories || {};
  const audits = report.audits || {};
  return {
    performance: Math.round((cats.performance?.score ?? 0) * 100),
    accessibility: Math.round((cats.accessibility?.score ?? 0) * 100),
    bestPractices: Math.round((cats["best-practices"]?.score ?? 0) * 100),
    fcpMs: Math.round(audits["first-contentful-paint"]?.numericValue ?? 0),
    lcpMs: Math.round(audits["largest-contentful-paint"]?.numericValue ?? 0),
    tbtMs: Math.round(audits["total-blocking-time"]?.numericValue ?? 0),
    cls: Number((audits["cumulative-layout-shift"]?.numericValue ?? 0).toFixed(3)),
  };
}

async function run() {
  let serverProc = null;
  if (!process.env.LEDVIEW_URL) {
    serverProc = startProductionServer();
    await waitForServer(`${BASE_URL}/`);
  }

  const browser = await launchPerfBrowser();
  try {
    const landingJs = await measureInitialRouteJs(browser, "/");
    const editorJs = await measureInitialRouteJs(browser, "/editor");

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Performance.enable");
    const browserCdp = await browser.newBrowserCDPSession().catch(() => null);

    await page.goto(`${BASE_URL}/editor`, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);

    const gpuInfo = await page.evaluate(() => {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl2");
      if (!gl) return { webgl2: false, renderer: "Canvas2D" };
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      return {
        webgl2: true,
        renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      };
    });

    // Build lightweight CJS helper of mp4Muxer for encoding real 4K 60fps H.264 MP4 fixture
    const muxRes = await esbuild.build({
      entryPoints: [path.join(ROOT, "src", "lib", "export", "mp4Muxer.ts")],
      bundle: true,
      format: "iife",
      globalName: "LedViewMp4Muxer",
      write: false,
      platform: "browser",
    });
    const muxCode = muxRes.outputFiles[0].text;
    await page.addScriptTag({ content: muxCode });

    // Generate 4K PNG & animated 4K 60fps MP4 cleanly in temp dir
    const png4kPath = path.join(TEMP_DIR, "bench-4k.png");
    const mp44kPath = path.join(TEMP_DIR, "bench-4k.mp4");
    const mediaGen = await page.evaluate(async () => {
      // 4K PNG
      const c = document.createElement("canvas");
      c.width = 3840;
      c.height = 2160;
      const ctx = c.getContext("2d");
      const g = ctx.createLinearGradient(0, 0, 3840, 2160);
      g.addColorStop(0, "#10141a");
      g.addColorStop(0.5, "#1f2937");
      g.addColorStop(1, "#0b7285");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 3840, 2160);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      for (let x = 0; x < 3840; x += 240) ctx.fillRect(x, 0, 4, 2160);
      const pngDataUrl = c.toDataURL("image/png");

      // 4K 60fps H.264 MP4 via WebCodecs VideoEncoder + muxH264ToMp4
      const vc = document.createElement("canvas");
      vc.width = 3840;
      vc.height = 2160;
      const vctx = vc.getContext("2d");
      const fps = 60;
      const totalFrames = 60; // 1s loop @ 60fps
      const samples = [];
      let avcC = null;

      let chosenCodec = null;
      for (const codec of ["avc1.4d0033", "avc1.640033", "avc1.42E033"]) {
        const sup = await VideoEncoder.isConfigSupported({
          codec,
          width: 3840,
          height: 2160,
          bitrate: 8_000_000,
          framerate: fps,
          latencyMode: "realtime",
        });
        if (sup.supported) {
          chosenCodec = codec;
          break;
        }
      }
      if (!chosenCodec) {
        throw new Error("No 4K H.264 VideoEncoder codec supported for benchmark fixture.");
      }

      const encoder = new VideoEncoder({
        output: (chunk, meta) => {
          if (meta?.decoderConfig?.description && !avcC) {
            avcC = new Uint8Array(meta.decoderConfig.description);
          }
          const data = new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          samples.push({
            data,
            durationUs: chunk.duration || Math.round(1_000_000 / fps),
            isKey: chunk.type === "key",
          });
        },
        error: (e) => {
          throw e;
        },
      });
      encoder.configure({
        codec: chosenCodec,
        width: 3840,
        height: 2160,
        bitrate: 8_000_000,
        framerate: fps,
        latencyMode: "realtime",
      });

      const durUs = Math.round(1_000_000 / fps);
      for (let i = 0; i < totalFrames; i++) {
        const hue = (i * 6) % 360;
        vctx.fillStyle = `hsl(${hue}, 82%, 52%)`;
        vctx.fillRect(0, 0, 3840, 2160);
        vctx.fillStyle = "#ffffff";
        vctx.font = "bold 180px monospace";
        vctx.fillText(`4K 60FPS FRAME ${i}`, 400 + (i % 15) * 40, 1100);
        const vf = new VideoFrame(vc, { timestamp: i * durUs, duration: durUs });
        encoder.encode(vf, { keyFrame: i % 30 === 0 });
        vf.close();
      }
      await encoder.flush();
      encoder.close();

      const mp4Bytes = window.LedViewMp4Muxer.muxH264ToMp4({
        width: 3840,
        height: 2160,
        fps,
        avcC: avcC || new Uint8Array(0),
        samples,
      });

      let bin = "";
      const chunk = 0x8000;
      for (let i = 0; i < mp4Bytes.length; i += chunk) {
        bin += String.fromCharCode(...mp4Bytes.subarray(i, i + chunk));
      }
      return {
        pngBase64: pngDataUrl.split(",")[1],
        mp4Base64: btoa(bin),
        mp4Bytes: mp4Bytes.byteLength,
      };
    });

    fs.writeFileSync(png4kPath, Buffer.from(mediaGen.pngBase64, "base64"));
    fs.writeFileSync(mp44kPath, Buffer.from(mediaGen.mp4Base64, "base64"));

    // Upload 4K backdrop photo via Playwright setInputFiles (triggers real React onChange)
    console.log("[perf] Uploading 4K PNG photo (3840x2160)...");
    await page.locator("input[accept*='video/mp4']").first().setInputFiles(png4kPath);
    await page.waitForSelector(".konvajs-content canvas", { timeout: 15000 });
    await page.waitForTimeout(400);

    // Add a Curved wall screen now that the 4K backdrop is active so it spans 35% of 3840x2160
    await page.getByRole("button", { name: /Curved wall/i }).click();
    await page.getByTestId("tab-look").click();
    await page.waitForSelector("text=Screen content", { timeout: 10000 });

    const stageRect = await page.evaluate(() => {
      const el = document.querySelector(".konvajs-content");
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    });

    // Upload 4K animated MP4 to LED Screen Content input
    console.log(`[perf] Uploading 4K 60fps MP4 (${Math.round(mediaGen.mp4Bytes / 1024)} KB)...`);
    await page.locator("input[accept*='video/mp4']").last().setInputFiles(mp44kPath);
    await page.waitForFunction(
      () => {
        const p = window.__ledviewPerf;
        return Boolean(p && p.activeVideoCount > 0 && p.videoW >= 1920);
      },
      { timeout: 15000 }
    );
    console.log("[perf] 4K Video content active! Measuring FPS...");
    await page.waitForTimeout(400);

    // Instrument PerformanceObserver + drag timing right after 4K media loaded
    await page.evaluate(() => {
      window.__perfData = {
        longTasks: [],
        dragLatenciesMs: [],
        videoTimeProgressed: false,
      };
      if (typeof PerformanceObserver !== "undefined") {
        try {
          const obs = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              window.__perfData.longTasks.push({
                name: entry.name,
                duration: entry.duration,
                startTime: entry.startTime,
              });
            }
          });
          obs.observe({ entryTypes: ["longtask"] });
        } catch {
          // ignore
        }
      }
      window.addEventListener(
        "pointermove",
        () => {
          const t0 = performance.now();
          requestAnimationFrame(() => {
            window.__perfData.dragLatenciesMs.push(performance.now() - t0);
          });
        },
        { passive: true }
      );
    });

    // Verify 4K video is actively decoding & playing + measure FPS for 2.5s
    const fpsStats = await page.evaluate(async () => {
      const vid = document.querySelector("video");
      if (vid && vid.paused) {
        await vid.play().catch(() => {});
      }
      const vidStartTime = vid ? vid.currentTime : (window.__ledviewPerf?.videoTime ?? 0);
      const startWebglFrames = window.__ledviewPerf?.webglDraws ?? null;
      let rafCount = 0;
      const start = performance.now();
      await new Promise((resolve) => {
        function step() {
          rafCount++;
          if (performance.now() - start >= 2500) {
            resolve();
          } else {
            requestAnimationFrame(step);
          }
        }
        requestAnimationFrame(step);
      });
      const elapsedSec = (performance.now() - start) / 1000;
      const endWebglFrames = window.__ledviewPerf?.webglDraws ?? null;
      const endPerf = window.__ledviewPerf;
      return {
        hasVideoEl: Boolean(vid) || (endPerf?.activeVideoCount ?? 0) > 0,
        videoW: vid?.videoWidth || endPerf?.videoW || 0,
        videoH: vid?.videoHeight || endPerf?.videoH || 0,
        videoPaused: vid?.paused ?? false,
        videoTimeDelta: Number(
          Math.abs((vid ? vid.currentTime : (endPerf?.videoTime ?? 0)) - vidStartTime).toFixed(2)
        ),
        rafFps: Number((rafCount / elapsedSec).toFixed(1)),
        webglDrawFps:
          startWebglFrames !== null && endWebglFrames !== null
            ? Number(((endWebglFrames - startWebglFrames) / elapsedSec).toFixed(1))
            : null,
        elapsedSec: Number(elapsedSec.toFixed(2)),
      };
    });

    console.log(
      `[perf] FPS measured: ${fpsStats.rafFps} FPS (GL ${fpsStats.webglDrawFps ?? "-"} draws/s, video=${fpsStats.videoW}x${fpsStats.videoH}). Measuring handle drag...`
    );

    // Simulate realistic handle drag across top-left corner of selected screen
    if (stageRect) {
      await page.evaluate(() => {
        window.__perfData.longTasks = [];
        window.__perfData.dragLatenciesMs = [];
      });

      const handleX = stageRect.left + stageRect.width * 0.3146;
      const handleY = stageRect.top + stageRect.height * 0.3111;
      const dragSteps = fpsStats.rafFps < 10 ? 4 : 25;
      const deltaStep = Math.round(45 / dragSteps);
      await page.mouse.move(handleX, handleY);
      await page.mouse.down();
      for (let step = 1; step <= dragSteps; step++) {
        await page.mouse.move(handleX - step * deltaStep, handleY - Math.round(step * deltaStep * 0.6));
        await page.waitForTimeout(16);
      }
      await page.mouse.up();
      await page.waitForTimeout(150);
    }

    const dragStats = await page.evaluate(() => {
      const lats = [...window.__perfData.dragLatenciesMs].sort((a, b) => a - b);
      const sum = lats.reduce((a, b) => a + b, 0);
      const mean = lats.length ? sum / lats.length : 0;
      const p95 = lats.length ? lats[Math.min(lats.length - 1, Math.floor(lats.length * 0.95))] : 0;
      const maxLat = lats.length ? lats[lats.length - 1] : 0;
      const tasks = window.__perfData.longTasks;
      const maxLongTask = tasks.length ? Math.max(...tasks.map((t) => t.duration)) : 0;
      return {
        samples: lats.length,
        avgDragMs: Number(mean.toFixed(2)),
        p95DragMs: Number(p95.toFixed(2)),
        maxDragMs: Number(maxLat.toFixed(2)),
        longTaskCount: tasks.length,
        maxLongTaskMs: Number(maxLongTask.toFixed(1)),
      };
    });

    const cdpMetricsRaw = await cdp.send("Performance.getMetrics");
    const cdpMap = Object.fromEntries(cdpMetricsRaw.metrics.map((m) => [m.name, m.value]));
    const jsHeapUsedMB = Number(((cdpMap.JSHeapUsedSize || 0) / 1048576).toFixed(1));
    const jsHeapTotalMB = Number(((cdpMap.JSHeapTotalSize || 0) / 1048576).toFixed(1));

    let processCount = null;
    if (browserCdp) {
      try {
        const sysInfo = await browserCdp.send("SystemInfo.getProcessInfo");
        if (Array.isArray(sysInfo.processInfo)) {
          processCount = sysInfo.processInfo.length;
        }
      } catch {
        // ignore if unsupported
      }
    }

    let browserRssMB = null;
    try {
      const browserPid = browser.process()?.pid;
      if (browserPid && process.platform === "win32") {
        const psCmd = `Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -eq ${browserPid} -or $_.ParentProcessId -eq ${browserPid} } | Measure-Object -Property WorkingSetSize -Sum | Select-Object -ExpandProperty Sum`;
        const out = execFileSync("powershell", ["-NoProfile", "-Command", psCmd], { timeout: 5000 })
          .toString()
          .trim();
        const bytes = Number(out);
        if (Number.isFinite(bytes) && bytes > 0) {
          browserRssMB = Number((bytes / 1048576).toFixed(1));
        }
      }
    } catch {
      // ignore if process metric blocked
    }

    const hasWebGLCanvas = await page.evaluate(
      () => Boolean(document.querySelector("canvas[data-ledview-webgl='true']"))
    );

    let lighthouse = null;
    if (WITH_LIGHTHOUSE) {
      const lhLanding = await runLighthouseAudit(`${BASE_URL}/`);
      const lhEditor = await runLighthouseAudit(`${BASE_URL}/editor`);
      lighthouse = { landing: lhLanding, editor: lhEditor };
    }

    const summary = {
      timestamp: new Date().toISOString(),
      rendererMode: hasWebGLCanvas ? "WebGL2" : "Canvas2D",
      gpuRenderer: gpuInfo.renderer,
      videoVerified: `${fpsStats.videoW}x${fpsStats.videoH}, active=${fpsStats.hasVideoEl}, dt=${fpsStats.videoTimeDelta}s`,
      fps4k: fpsStats.rafFps,
      webglDrawFps: fpsStats.webglDrawFps,
      avgDragLatencyMs: dragStats.avgDragMs,
      p95DragLatencyMs: dragStats.p95DragMs,
      maxDragLatencyMs: dragStats.maxDragMs,
      longTasksOver50ms: dragStats.longTaskCount,
      maxLongTaskMs: dragStats.maxLongTaskMs,
      jsHeapUsedMB,
      jsHeapTotalMB,
      browserRssMB,
      processCount,
      landingJsGzipKB: landingJs.gzipKB,
      editorJsGzipKB: editorJs.gzipKB,
      editorTopChunks: editorJs.topChunks,
      lighthouse,
    };

    console.log("\n=== LedView Performance Benchmark ===");
    console.log("| Metric | Value | Target |");
    console.log("|---|---|---|");
    console.log(`| Renderer | ${summary.rendererMode} (${summary.gpuRenderer}) | WebGL2 |`);
    console.log(`| Active 4K Video | ${summary.videoVerified} | 3840x2160 active |`);
    console.log(`| 4K Photo + 4K Video FPS | ${summary.fps4k} FPS${summary.webglDrawFps !== null ? ` (GL ${summary.webglDrawFps} draws/s)` : ""} | >= 55 FPS |`);
    console.log(`| Handle Drag Latency (avg / p95) | ${summary.avgDragLatencyMs} ms / ${summary.p95DragLatencyMs} ms | < 16 ms |`);
    console.log(`| Long Tasks (>50ms during drag) | ${summary.longTasksOver50ms} (max ${summary.maxLongTaskMs} ms) | 0 |`);
    console.log(`| JS Heap / Browser Total RSS | ${summary.jsHeapUsedMB} MB heap${summary.browserRssMB !== null ? ` / ${summary.browserRssMB} MB total Chrome RSS` : ""} | < 600 MB |`);
    console.log(`| Landing Initial JS (gzip) | ${summary.landingJsGzipKB} KB (${landingJs.scripts} files) | Code-split |`);
    console.log(`| Editor Initial JS (gzip) | ${summary.editorJsGzipKB} KB (${editorJs.scripts} files) | < 300 KB |`);
    if (lighthouse) {
      console.log(`| Lighthouse Landing | Perf ${lighthouse.landing?.performance}, FCP ${lighthouse.landing?.fcpMs}ms, LCP ${lighthouse.landing?.lcpMs}ms, TBT ${lighthouse.landing?.tbtMs}ms | - |`);
      console.log(`| Lighthouse Editor | Perf ${lighthouse.editor?.performance}, FCP ${lighthouse.editor?.fcpMs}ms, LCP ${lighthouse.editor?.lcpMs}ms, TBT ${lighthouse.editor?.tbtMs}ms | - |`);
    }

    if (JSON_OUT) {
      fs.mkdirSync(path.dirname(path.resolve(ROOT, JSON_OUT)), { recursive: true });
      fs.writeFileSync(path.resolve(ROOT, JSON_OUT), JSON.stringify(summary, null, 2), "utf8");
    }

    await context.close();
  } finally {
    fs.rmSync(TEMP_DIR, { recursive: true, force: true });
    await browser.close();
    if (serverProc) {
      serverProc.kill();
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
