import fs from "node:fs";
import os from "node:os";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { chromium, firefox, webkit } from "playwright";
import { PNG } from "pngjs";

const ROOT = process.cwd();
const PORT = 3135;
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

async function runJourneyOnEngine(name, engine) {
  const launchOpts = { headless: true };
  if (name === "Chromium") {
    const exe = findChromePath();
    if (exe) launchOpts.executablePath = exe;
  }
  const browser = await engine.launch(launchOpts);
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));

    // 1. Landing page smoke check
    await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { level: 1 }).waitFor({ timeout: 10000 });

    // 2. Complete dealer quote workflow on /editor in <= 12 clicks
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ledview-cb-"));
    const tmpPng = path.join(tmpDir, "site-backdrop.png");
    const png = new PNG({ width: 1280, height: 720 });
    for (let i = 0; i < 1280 * 720 * 4; i += 4) {
      png.data[i] = 180;
      png.data[i + 1] = 178;
      png.data[i + 2] = 174;
      png.data[i + 3] = 255;
    }
    fs.writeFileSync(tmpPng, PNG.sync.write(png));

    await page.goto(`${BASE_URL}/editor`, { waitUntil: "networkidle" });
    await page.getByTestId("upload-photo-btn").waitFor({ state: "visible", timeout: 15000 });

    let clicks = 0;

    // Click 1: Upload site photo backdrop
    await page.locator('input[accept*="image/png"]').first().setInputFiles(tmpPng);
    clicks++;
    await page.locator(".konvajs-content canvas").first().waitFor({ state: "visible", timeout: 15000 });

    // Auto-placed screen opens Quote tab directly -> Click 2: Set real width (mm)
    const widthInput = page.locator("#quote-width-mm");
    await widthInput.waitFor({ state: "visible", timeout: 10000 });
    await widthInput.click();
    clicks++;
    await widthInput.fill("6000");
    await widthInput.press("Enter");
    await page.waitForTimeout(150);

    // Click 4-5: Pick product
    await page.getByTestId("product-picker-btn").click();
    clicks++;
    await page.getByTestId("product-option-typical-outdoor-p6").click();
    clicks++;
    await page.waitForTimeout(150);

    // Click 6: Create Share link
    await page.getByTestId("quote-share-btn").click();
    clicks++;
    await page.getByTestId("share-created-url").waitFor({ state: "visible", timeout: 10000 });
    const shareHref = await page.getByTestId("share-created-url").getAttribute("href");
    assert.ok(shareHref, `${name}: missing share href`);
    assert.ok(clicks <= 12, `${name}: exceeded 12 clicks (${clicks})`);

    // 3. Visit customer share page and verify zero pricing leak & expiry
    await page.goto(shareHref, { waitUntil: "networkidle" });
    await page.getByRole("heading", { level: 1 }).waitFor({ timeout: 10000 });
    const shareText = await page.locator("body").innerText();
    assert.ok(shareText.includes("Valid until"), `${name}: missing expiry label on share page`);
    assert.ok(
      !shareText.includes("totalWithTax") && !shareText.includes("taxAmount"),
      `${name}: pricing field leaked on share page`
    );

    assert.deepEqual(errors, [], `${name}: uncaught page errors: ${errors.join("; ")}`);
    console.log(`[PASS] ${name}: landing, editor journey (${clicks} clicks <= 12), and share page passed`);
  } finally {
    await browser.close();
  }
}

async function main() {
  const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  const serverProc = spawn(
    process.execPath,
    [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"],
    { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] }
  );

  try {
    await waitForServer(`${BASE_URL}/`);
    const engines = [
      ["Chromium", chromium],
      ["Firefox", firefox],
      ["WebKit", webkit],
    ];

    const failures = [];
    for (const [name, engine] of engines) {
      try {
        await runJourneyOnEngine(name, engine);
      } catch (err) {
        failures.push(`${name}: ${err instanceof Error ? err.message : String(err)}`);
        console.error(`[FAIL] ${name}:`, err instanceof Error ? err.message : err);
      }
    }

    if (failures.length > 0) {
      throw new Error(`Cross-browser failures:\n${failures.join("\n")}`);
    }
    console.log("\nALL CROSS-BROWSER JOURNEYS PASSED (Chromium, Firefox, WebKit)!");
  } finally {
    serverProc.kill();
  }
}

main().catch((err) => {
  console.error("CROSS-BROWSER E2E FAILED:", err);
  process.exit(1);
});
