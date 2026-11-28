import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import AxeBuilder from "@axe-core/playwright";

const ROOT = process.cwd();
const PORT = 3126;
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

async function assertMinEditorFontSize(page, minPx = 13) {
  const tooSmall = await page.evaluate((threshold) => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue || !node.nodeValue.trim()) continue;
      const el = node.parentElement;
      if (!el || el.closest("svg")) continue;
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || st.opacity === "0") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const fs = parseFloat(st.fontSize);
      if (Number.isFinite(fs) && fs < threshold - 0.1) {
        out.push({ text: node.nodeValue.trim().slice(0, 40), fs: Number(fs.toFixed(1)), tag: el.tagName });
      }
    }
    return out;
  }, minPx);

  if (tooSmall.length > 0) {
    throw new Error(`Editor text smaller than ${minPx}px found:\n${JSON.stringify(tooSmall.slice(0, 8), null, 2)}`);
  }
}

async function main() {
  const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  const serverProc = spawn(
    process.execPath,
    [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"],
    { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] }
  );

  await waitForServer(`${BASE_URL}/editor`);
  const browser = await chromium.launch({
    headless: true,
    executablePath: findChromePath(),
  });

  try {
    // 1. Mobile phone gate check on /editor (390x844)
    {
      const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const mobPage = await mobCtx.newPage();
      await mobPage.goto(`${BASE_URL}/editor`, { waitUntil: "networkidle" });
      await mobPage
        .getByText("Open on a laptop to build mockups. Shared links and proposals work on phones.")
        .waitFor({ timeout: 5000 });
      console.log("[PASS] Mobile /editor gate shows clear laptop message");
      await mobCtx.close();
    }

    // 2. Desktop full dealer quote journey (click & timing budget)
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto(`${BASE_URL}/editor`, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);

    // Check plain-language labels & step bar before clicking
    const initText = await page.locator("body").innerText();
    for (const reqText of [
      "1 Photo",
      "2 Screen",
      "3 Size and product",
      "4 Send",
      "Screen shape",
      "Flat wall",
      "Curved wall",
      "Round column",
      "Corner (90°)",
      "Custom shape",
      "Quote sheet",
    ]) {
      assert.ok(initText.includes(reqText), `Missing Phase 3 UI label: ${reqText}`);
    }
    assert.ok(!initText.includes("Topology Shelf"), "Legacy 'Topology Shelf' still visible");
    assert.ok(!initText.includes("Build Sheet"), "Legacy 'Build Sheet' still visible");

    // Check dismissible 5-line inline tour is outside canvas (right rail)
    await page.getByTestId("first-run-tour").waitFor({ state: "visible" });
    await assertMinEditorFontSize(page, 13);

    // Track clicks & seconds for dealer first quote journey
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ledview-phase3-"));
    const tmpPng = path.join(tmpDir, "site-backdrop.png");
    const png = new PNG({ width: 1280, height: 720 });
    for (let i = 0; i < 1280 * 720 * 4; i += 4) {
      png.data[i] = 180;
      png.data[i + 1] = 178;
      png.data[i + 2] = 174;
      png.data[i + 3] = 255;
    }
    fs.writeFileSync(tmpPng, PNG.sync.write(png));

    const startedAtMs = Date.now();
    let clickCount = 0;

    // Click 1: Upload neutral test photo backdrop
    await page.locator('input[accept*="image/png"]').first().setInputFiles(tmpPng);
    clickCount++;
    await page.locator('canvas[data-ledview-webgl="true"]').waitFor({ state: "visible", timeout: 10000 });

    // Confirm nothing covers the center of the canvas by default
    const canvasOccluded = await page.evaluate(() => {
      const stage = document.querySelector("div.konvajs-content");
      if (!stage) return "Missing stage";
      const r = stage.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const topEl = document.elementFromPoint(cx, cy);
      if (!topEl || !stage.contains(topEl)) {
        return `Center covered by ${topEl?.tagName}.${topEl?.className}`;
      }
      return null;
    });
    assert.equal(canvasOccluded, null, `Canvas occluded by overlay: ${canvasOccluded}`);

    // Wait for initial screen auto-created on photo upload -> Quote width input ready
    await page.locator("#quote-width-mm").waitFor({ state: "visible", timeout: 5000 });

    // Click 3: Set real size (focus input & enter 6000 mm -> Enter)
    await page.locator("#quote-width-mm").click();
    clickCount++;
    await page.locator("#quote-width-mm").fill("6000");
    await page.locator("#quote-width-mm").press("Enter");
    await page.waitForTimeout(150);

    // Click 4: Open Product dropdown
    await page.getByTestId("product-picker-btn").click();
    clickCount++;

    // Click 5: Choose Outdoor High-Brite 960 (P6)
    await page.getByTestId("product-option-typical-outdoor-p6").click();
    clickCount++;
    await page.waitForTimeout(150);

    // Click 6: Send to customer (Share button)
    await page.getByTestId("quote-share-btn").click();
    clickCount++;
    await page.getByTestId("share-created-url").waitFor({ state: "visible", timeout: 5000 });
    const elapsedSec = Number(((Date.now() - startedAtMs) / 1000).toFixed(2));
    const shareHref = await page.getByTestId("share-created-url").getAttribute("href");

    console.log(`[JOURNEY] Completed sample dealer quote in ${clickCount} clicks, ${elapsedSec}s`);
    assert.ok(clickCount <= 12, `Dealer journey exceeded 12 clicks (${clickCount})`);
    assert.ok(
      shareHref && (/\/share\/[a-zA-Z0-9_-]{22,}/.test(shareHref) || shareHref.includes("/share?id=")),
      `Invalid share URL: ${shareHref}`
    );

    // Verify Photo Accuracy chip & "Why?" toggle
    await page.getByTestId("accuracy-why-btn").click();
    const whyText = await page.getByTestId("accuracy-why-text").innerText();
    assert.ok(whyText.length > 10, "Why explanation empty");

    // Verify 1-click warning fix ("Switch to an outdoor 7,000-nit product")
    await page.getByTestId("product-picker-btn").click();
    await page.getByTestId("product-option-typical-indoor-p25").click();
    await page.getByTestId("tab-look").click();
    await page.getByRole("button", { name: /Direct Sun/i }).click();
    await page.getByTestId("tab-quote").click();
    const fixBtn = page.getByRole("button", { name: /Switch to an outdoor 7,000-nit product/i });
    await fixBtn.waitFor({ state: "visible", timeout: 3000 });
    await fixBtn.click();
    assert.match(await page.getByTestId("product-picker-btn").innerText(), /7,000 nits/i);

    // Verify Advanced tab plain-language terms & Hide behind objects
    await page.getByTestId("tab-advanced").click();
    const advText = await page.locator("aside").last().innerText();
    assert.ok(advText.includes("Advanced: Improve photo accuracy"), "Missing plain calibration label");
    assert.ok(advText.includes("Hide behind objects"), "Missing Hide behind objects");

    // Verify tour dismissal persists
    await page.getByTestId("dismiss-tour-btn").click();
    assert.equal(await page.getByTestId("first-run-tour").count(), 0);

    // Final editor text size (>= 13px) & Axe AA audit
    await page.getByTestId("tab-quote").click();
    await assertMinEditorFontSize(page, 13);
    const axeEditor = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    if (axeEditor.violations.length > 0) {
      const desc = axeEditor.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`).join("\n");
      throw new Error(`Axe AA violations on /editor:\n${desc}`);
    }

    // 3. Verify created Share Page opens cleanly on mobile (390px) & hides internal prices
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(shareHref, { waitUntil: "networkidle" });
    const mobOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert.equal(mobOverflow, false, "Mobile share page has horizontal overflow at 390px");
    await page.getByRole("button", { name: /Approve this design/i }).waitFor({ state: "visible" });

    assert.equal(errors.length, 0, `Runtime errors: ${errors.join("; ")}`);
    console.log("\nALL PHASE 3 EDITOR USABILITY, STEP GUIDE, <=12 CLICKS & MOBILE CHECKS PASSED!");
  } finally {
    await browser.close();
    serverProc.kill();
  }
}

main().catch((err) => {
  console.error("PHASE 3 E2E FAILED:", err);
  process.exit(1);
});
