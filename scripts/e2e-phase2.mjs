import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const ROOT = process.cwd();
const PORT = 3124;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const BANNED_WORDS = [
  "revolutionary",
  "seamless",
  "next-gen",
  "cutting-edge",
  "powerful",
  "unlock",
  "elevate",
  "ai-powered",
  "game-changing",
];

const COMPETITORS = [
  "photoshop",
  "canva",
  "figma",
  "illustrator",
  "autocad",
  "sketchup",
  "coreldraw",
];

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

function scanSourceForBannedTerms() {
  const filesToCheck = [
    "src/app/page.tsx",
    "src/app/share/page.tsx",
    "src/app/terms/page.tsx",
    "src/app/privacy/page.tsx",
    "src/app/contact/page.tsx",
    "src/components/home/HeroElevationShowcase.tsx",
    "src/components/home/InteractiveWallShowcase.tsx",
    "src/components/home/LazyBelowFoldShowcases.tsx",
    "src/components/home/WaitlistForm.tsx",
    "src/components/drawings/WallElevationSvg.tsx",
    "src/components/drawings/ShapeDiagramSvg.tsx",
    "src/components/drawings/HowItWorksDiagrams.tsx",
    "src/components/drawings/DocumentPreviewTabs.tsx",
    "src/components/share/SharePortalClient.tsx",
    "src/config/plans.ts",
  ];
  const violations = [];
  for (const rel of filesToCheck) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const text = fs.readFileSync(abs, "utf8").toLowerCase();
    for (const term of [...BANNED_WORDS, ...COMPETITORS]) {
      const rx = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (rx.test(text)) {
        violations.push(`${rel}: contains forbidden term "${term}"`);
      }
    }
  }
  if (violations.length > 0) {
    throw new Error(`Copy/competitor check failed:\n${violations.join("\n")}`);
  }
}

function scanBuildForPhotoLeaks() {
  const fixturePhotosDir = path.join(ROOT, "fixtures", "photos");
  const photoFiles = fs.existsSync(fixturePhotosDir)
    ? fs.readdirSync(fixturePhotosDir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
    : [];
  const nextDir = path.join(ROOT, ".next");
  if (!fs.existsSync(nextDir)) {
    throw new Error("Expected .next build directory to exist before scanning bundle.");
  }

  const leaks = [];
  const forbiddenDirs = [
    path.join(ROOT, "public", "samples"),
    path.join(ROOT, "public", "showcase"),
    path.join(ROOT, "src", "app", "api", "fixture-photo"),
  ];
  for (const d of forbiddenDirs) {
    if (fs.existsSync(d)) {
      leaks.push(`Forbidden path still exists: ${path.relative(ROOT, d)}`);
    }
  }

  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full);
      } else {
        for (const p of photoFiles) {
          if (ent.name.toLowerCase().includes(p.toLowerCase())) {
            leaks.push(`Fixture photo found in build tree: ${path.relative(ROOT, full)}`);
          }
        }
        if (/\.(js|mjs|html|json)$/.test(ent.name) && full.includes(`${path.sep}server${path.sep}`)) {
          const content = fs.readFileSync(full, "utf8");
          if (content.includes("api/fixture-photo") || content.includes("/samples/") || content.includes("/showcase/")) {
            leaks.push(`Legacy photo reference in built file: ${path.relative(ROOT, full)}`);
          }
        }
      }
    }
  };
  walk(nextDir);

  if (leaks.length > 0) {
    throw new Error(`Build photo-leak check failed:\n${leaks.join("\n")}`);
  }
}

async function runLighthouse(url) {
  const outJson = path.join(ROOT, ".lh-phase2.json");
  const chromePath = findChromePath();
  const lhBin = path.join(ROOT, "node_modules", "lighthouse", "cli", "index.js");

  await new Promise((resolve, reject) => {
    const proc = spawn(
      process.execPath,
      [
        lhBin,
        url,
        "--output=json",
        `--output-path=${outJson}`,
        "--only-categories=performance,accessibility",
        "--quiet",
        `--chrome-path=${chromePath}`,
        "--chrome-flags=--headless=new --no-sandbox --disable-gpu",
      ],
      { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] }
    );
    let errBuf = "";
    proc.stderr.on("data", (d) => {
      errBuf += d.toString();
    });
    proc.on("exit", (code) => {
      if (code === 0 && fs.existsSync(outJson)) {
        resolve();
      } else {
        reject(new Error(`Lighthouse exited with code ${code}: ${errBuf.slice(-500)}`));
      }
    });
  });

  const report = JSON.parse(fs.readFileSync(outJson, "utf8"));
  fs.unlinkSync(outJson);

  const perf = Math.round((report.categories.performance?.score ?? 0) * 100);
  const a11y = Math.round((report.categories.accessibility?.score ?? 0) * 100);
  const lcpMs = Math.round(report.audits["largest-contentful-paint"]?.numericValue ?? 99999);
  const cls = Number((report.audits["cumulative-layout-shift"]?.numericValue ?? 1).toFixed(4));

  const fcpMs = Math.round(report.audits["first-contentful-paint"]?.numericValue ?? 0);
  const siMs = Math.round(report.audits["speed-index"]?.numericValue ?? 0);
  const tbtMs = Math.round(report.audits["total-blocking-time"]?.numericValue ?? 0);

  console.log(
    `Lighthouse (/) -> Performance: ${perf}, Accessibility: ${a11y}, FCP: ${fcpMs} ms, SI: ${siMs} ms, LCP: ${lcpMs} ms, TBT: ${tbtMs} ms, CLS: ${cls}`
  );
  for (const k of ["render-blocking-resources", "unused-javascript", "server-response-time", "bootup-time", "mainthread-work-breakdown", "long-tasks", "dom-size", "lcp-lazy-loaded", "prioritize-lcp-image"]) {
    const au = report.audits[k];
    if (au && (au.score === null || au.score < 0.9)) {
      console.log(`  [audit ${k}] score=${au.score} ${au.displayValue ?? ""}`);
      if ((k === "mainthread-work-breakdown" || k === "bootup-time" || k === "long-tasks") && Array.isArray(au.details?.items)) {
        for (const item of au.details.items.slice(0, 6)) {
          console.log(`    -> ${JSON.stringify(item)}`);
        }
      }
    }
  }

  if (perf < 90) throw new Error(`Landing Performance ${perf} < 90`);
  if (a11y < 95) throw new Error(`Landing Accessibility ${a11y} < 95`);
  if (lcpMs >= 2500) throw new Error(`Landing LCP ${lcpMs} ms >= 2500 ms`);
  if (cls >= 0.05) throw new Error(`Landing CLS ${cls} >= 0.05`);
}

async function main() {
  scanSourceForBannedTerms();
  scanBuildForPhotoLeaks();

  const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  const serverProc = spawn(
    process.execPath,
    [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"],
    { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] }
  );

  await waitForServer(`${BASE_URL}/`);

  const browser = await chromium.launch({
    headless: true,
    executablePath: findChromePath(),
  });

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });

    // Check required headings & copy
    const bodyText = await page.locator("body").innerText();
    const bodyLower = bodyText.toLowerCase();
    const requiredStrings = [
      "LEDVIEW",
      "LED screen mockups for dealers",
      "Show the wall they’ll approve. Quote the wall you can build.",
      "Three things that cost you the order",
      "How it works",
      "What you can model",
      "Try the numbers",
      "What your customer receives",
      "What is on every quote sheet",
      "Your numbers, not ours",
      "Your product data",
      "Pricing",
      "Free while in beta",
      "Tell me when plans launch",
      "Make your next mockup one you can build.",
      "Build on a laptop. Customers can open shared links on any phone.",
      "Indicative",
    ];
    for (const s of requiredStrings) {
      if (!bodyLower.includes(s.toLowerCase())) {
        throw new Error(`Landing page missing required text: ${s}`);
      }
    }

    for (const term of [...BANNED_WORDS, ...COMPETITORS]) {
      const rx = new RegExp(`\\b${term}\\b`, "i");
      if (rx.test(bodyText)) {
        throw new Error(`Landing page body contains forbidden term: ${term}`);
      }
    }

    // 1. Assert ZERO raster photos across /, /share/demo, and empty /editor
    for (const route of ["/", "/share/demo", "/editor"]) {
      await page.goto(`${BASE_URL}${route}`, { waitUntil: "networkidle" });
      const imgCount = await page.evaluate(() => document.images.length);
      if (imgCount !== 0) {
        throw new Error(`Expected 0 raster <img> elements on ${route}, found ${imgCount}`);
      }
    }
    console.log("[PASS] Zero raster images on /, /share/demo, and empty /editor");

    // 2. Return to / and verify Hero layout non-overlap & zero horizontal overflow across 6 widths
    await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
    for (const width of [390, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(100);
      const layout = await page.evaluate(() => {
        const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
        const h1 = document.querySelector("h1");
        const heroBtn = document.querySelector('[data-testid="hero-open-editor"]');
        const heroSvg = document.querySelector('[data-testid="hero-wall-elevation"]');
        const h1R = h1 ? h1.getBoundingClientRect() : null;
        const leftCol = heroBtn?.closest(".min-w-0")?.getBoundingClientRect() ?? null;
        const rightCol = heroSvg?.closest(".min-w-0")?.getBoundingClientRect() ?? null;
        return { overflow, h1R, leftCol, rightCol };
      });
      if (layout.overflow) {
        throw new Error(`Horizontal overflow detected at ${width}px`);
      }
      if (width >= 1024) {
        if (!layout.leftCol || !layout.rightCol || !layout.h1R) {
          throw new Error(`Missing hero columns at ${width}px`);
        }
        if (layout.leftCol.right > layout.rightCol.left + 1) {
          throw new Error(
            `Hero column overlap at ${width}px: left.right=${layout.leftCol.right} > right.left=${layout.rightCol.left}`
          );
        }
        if (layout.h1R.right > layout.leftCol.right + 1) {
          throw new Error(
            `H1 spills beyond left column at ${width}px: h1.right=${layout.h1R.right} > col.right=${layout.leftCol.right}`
          );
        }
      }
    }
    console.log("[PASS] Hero two-column non-overlap & 0 overflow verified across 390, 768, 1024, 1280, 1440, 1920 px");

    await page.setViewportSize({ width: 1440, height: 900 });

    // 3. Scroll down to mount & test Interactive Wall Calculator ("Try the numbers") + SVG layers
    await page.locator("#calculator").scrollIntoViewIfNeeded();
    await page.getByTestId("calc-width-input").waitFor({ state: "visible", timeout: 8000 });
    await page.getByTestId("calc-width-input").fill("8");
    await page.getByTestId("calc-layer-power").click();
    const powerLayer = await page.getByTestId("calc-wall-elevation").getAttribute("data-layer");
    if (powerLayer !== "power") {
      throw new Error(`Expected power layer on calculator SVG, got ${powerLayer}`);
    }
    await page.getByTestId("calc-layer-data").click();
    const summary = await page.getByTestId("calc-plain-summary").innerText();
    if (!summary.includes("8,000")) {
      throw new Error(`Calculator summary did not reflect 8m width: ${summary}`);
    }
    await page.getByTestId("calc-formulas-toggle").click();
    await page.getByTestId("calc-formulas-panel").waitFor({ state: "visible" });
    console.log("[PASS] Interactive calculator updates SVG, Size/Power/Data layers, and live formulas");

    // 4. Test Document Previews tabs ("What your customer receives")
    await page.locator("#what-you-get").scrollIntoViewIfNeeded();
    await page.getByTestId("doc-preview-tab-phone").waitFor({ state: "visible", timeout: 8000 });
    await page.getByTestId("doc-preview-tab-phone").click();
    await page.getByTestId("doc-preview-tab-pdf").click();
    await page.getByTestId("doc-preview-tab-desktop").click();

    // 5. Test Waitlist API + form submission
    const badWaitlist = await page.request.post(`${BASE_URL}/api/waitlist`, {
      data: { email: "not-an-email" },
    });
    if (badWaitlist.status() !== 400) {
      throw new Error(`Expected 400 on invalid waitlist email, got ${badWaitlist.status()}`);
    }
    await page.fill("#waitlist-email", "dealer-test@ledview.example");
    await page.getByRole("button", { name: /^Notify me$/i }).click();
    await page.getByText(/You are on the launch list/i).waitFor({ timeout: 5000 });

    // 6. Axe WCAG 2.1 AA audit on / and /share/demo
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    if (axe.violations.length > 0) {
      const desc = axe.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`).join("\n");
      throw new Error(`Axe AA violations on /:\n${desc}`);
    }

    await page.goto(`${BASE_URL}/share/demo`, { waitUntil: "networkidle" });
    const axeDemo = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    if (axeDemo.violations.length > 0) {
      const desc = axeDemo.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`).join("\n");
      throw new Error(`Axe AA violations on /share/demo:\n${desc}`);
    }

    if (errors.length > 0) {
      throw new Error(`Runtime errors: ${errors.join("; ")}`);
    }

    await browser.close();
    await new Promise((r) => setTimeout(r, 800));
    await runLighthouse(`${BASE_URL}/`);

    console.log("\nALL PHASE 2/3 LANDING SVG, HERO LAYOUT, NO-PHOTO & LIGHTHOUSE CHECKS PASSED!");
  } finally {
    await browser.close().catch(() => {});
    serverProc.kill();
  }
}

main().catch((err) => {
  console.error("PHASE 2 E2E FAILED:", err);
  process.exit(1);
});
