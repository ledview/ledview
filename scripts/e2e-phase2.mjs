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
    "src/components/home/HeroBeforeAfter.tsx",
    "src/components/home/WaitlistForm.tsx",
    "src/components/home/SharePreviewTabs.tsx",
    "src/config/plans.ts",
    "src/config/showcaseManifest.ts",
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
  for (const k of ["render-blocking-resources", "unused-javascript", "server-response-time", "bootup-time", "mainthread-work-breakdown", "lcp-lazy-loaded", "prioritize-lcp-image"]) {
    const au = report.audits[k];
    if (au && au.score !== null && au.score < 0.9) {
      console.log(`  [audit ${k}] score=${au.score} ${au.displayValue ?? ""}`);
    }
  }

  if (perf < 90) throw new Error(`Landing Performance ${perf} < 90`);
  if (a11y < 95) throw new Error(`Landing Accessibility ${a11y} < 95`);
  if (lcpMs >= 2500) throw new Error(`Landing LCP ${lcpMs} ms >= 2500 ms`);
  if (cls >= 0.05) throw new Error(`Landing CLS ${cls} >= 0.05`);
}

async function main() {
  scanSourceForBannedTerms();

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
      "What your customer receives",
      "What is on every quote sheet",
      "Your numbers, not ours",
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

    // Check every image has explicit width & height and loads cleanly after scroll
    const imgsCount = await page.locator("img").count();
    if (imgsCount < 8) {
      throw new Error(`Expected >= 8 real images on /, got ${imgsCount}`);
    }
    for (let i = 0; i < imgsCount; i++) {
      const img = page.locator("img").nth(i);
      await img.scrollIntoViewIfNeeded();
      await page.waitForTimeout(80);
      const ok = await img.evaluate((el) => {
        const w = el.getAttribute("width");
        const h = el.getAttribute("height");
        return Boolean(w && h && Number(w) > 0 && Number(h) > 0 && el.complete && el.naturalWidth > 0);
      });
      if (!ok) {
        const src = await img.getAttribute("src");
        throw new Error(`Image failed dimension or load check: ${src}`);
      }
    }

    // Test Waitlist API + form submission
    const badWaitlist = await page.request.post(`${BASE_URL}/api/waitlist`, {
      data: { email: "not-an-email" },
    });
    if (badWaitlist.status() !== 400) {
      throw new Error(`Expected 400 on invalid waitlist email, got ${badWaitlist.status()}`);
    }
    await page.fill("#waitlist-email", "dealer-test@ledview.example");
    await page.getByRole("button", { name: /^Notify me$/i }).click();
    await page.getByText(/You are on the launch list/i).waitFor({ timeout: 5000 });

    // Desktop no horizontal overflow
    const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    if (desktopOverflow) throw new Error("Horizontal overflow detected at 1440px desktop");

    // Mobile responsive check (390px)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    if (mobileOverflow) throw new Error("Horizontal overflow detected at 390px mobile");

    // Axe WCAG 2.1 AA audit
    await page.setViewportSize({ width: 1440, height: 900 });
    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    if (axe.violations.length > 0) {
      const desc = axe.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`).join("\n");
      throw new Error(`Axe AA violations on /:\n${desc}`);
    }

    if (errors.length > 0) {
      throw new Error(`Runtime errors on /: ${errors.join("; ")}`);
    }

    await browser.close();
    await runLighthouse(`${BASE_URL}/`);

    console.log("\nALL PHASE 2 LANDING, SHOWCASE & LIGHTHOUSE CHECKS PASSED!");
  } finally {
    await browser.close().catch(() => {});
    serverProc.kill();
  }
}

main().catch((err) => {
  console.error("PHASE 2 E2E FAILED:", err);
  process.exit(1);
});
