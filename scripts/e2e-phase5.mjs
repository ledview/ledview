import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import JSZip from "jszip";
import * as XLSX from "xlsx";

const ROOT = process.cwd();
const PORT = 3127;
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

function readPngDimensions(buf) {
  // PNG signature + IHDR chunk starts at byte 8 (length 4 + 'IHDR' 4 -> width uint32 BE at offset 16, height at 20)
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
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
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
    });
    const page = await context.newPage();

    // 0. Plan Mode (zero-photo) full end-to-end flow: dimensions, product, SVG layers, PDF & zero-photo Share
    await page.goto(`${BASE_URL}/editor`, { waitUntil: "networkidle" });
    await page.getByTestId("start-plan-mode-btn").click();
    await page.getByTestId("editor-plan-elevation").waitFor({ state: "visible", timeout: 8000 });
    assert.equal(
      await page.evaluate(() => document.images.length),
      0,
      "Plan mode workspace rendered unexpected raster <img>"
    );
    await page.locator("#quote-width-mm").fill("7000");
    await page.locator("#quote-width-mm").press("Enter");
    await page.getByTestId("product-picker-btn").click();
    await page.getByTestId("product-option-typical-outdoor-p4").click();
    await page.getByTestId("plan-layer-power").click();
    assert.equal(await page.getByTestId("editor-plan-elevation").getAttribute("data-layer"), "power");
    await page.getByTestId("plan-layer-data").click();
    assert.equal(await page.getByTestId("editor-plan-elevation").getAttribute("data-layer"), "data");
    const planW = Number(await page.getByTestId("editor-plan-elevation").getAttribute("data-width-mm"));
    assert.ok(planW >= 6700 && planW <= 7700, `Unexpected Plan elevation buildable width: ${planW}`);

    const [planPdfDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("quote-pdf-btn").click(),
    ]);
    const planPdfBuf = fs.readFileSync(await planPdfDl.path());
    assert.ok(planPdfBuf.subarray(0, 5).toString() === "%PDF-", "Plan mode PDF invalid");
    assert.ok(planPdfBuf.length > 5000, `Plan mode PDF too small: ${planPdfBuf.length}`);

    await page.getByTestId("quote-share-btn").click();
    const planShareHref = await page.getByTestId("share-created-url").getAttribute("href");
    assert.ok(planShareHref, "Plan mode share link missing");
    await page.goto(planShareHref, { waitUntil: "networkidle" });
    await page.getByTestId("share-elevation-svg").waitFor({ state: "visible", timeout: 5000 });
    assert.equal(
      await page.evaluate(() => document.images.length),
      0,
      "Plan mode share portal rendered unexpected raster <img>"
    );
    console.log(`[PASS] Plan mode (no photo): SVG elevation layers, PDF (${planPdfBuf.length} B), and 0-photo Share verified`);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ledview-phase5-"));
    const tmpPng = path.join(tmpDir, "site-backdrop.png");
    const png = new PNG({ width: 1280, height: 720 });
    for (let i = 0; i < 1280 * 720 * 4; i += 4) {
      png.data[i] = 180;
      png.data[i + 1] = 178;
      png.data[i + 2] = 174;
      png.data[i + 3] = 255;
    }
    fs.writeFileSync(tmpPng, PNG.sync.write(png));

    await page.goto(`${BASE_URL}/editor?model=flat_wall`, { waitUntil: "networkidle" });
    await page.locator('input[accept*="image/png"]').first().setInputFiles(tmpPng);
    await page.locator('canvas[data-ledview-webgl="true"]').waitFor({ state: "visible", timeout: 10000 });
    await page.locator("#pdf-template-select").waitFor({ state: "visible", timeout: 8000 });
    await page.waitForTimeout(400);

    // 1. Technical Pack PDF download
    await page.locator("#pdf-template-select").selectOption("technical");
    const [pdfDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("quote-pdf-btn").click(),
    ]);
    const pdfPath = await pdfDl.path();
    const pdfBuf = fs.readFileSync(pdfPath);
    assert.ok(pdfBuf.subarray(0, 5).toString() === "%PDF-", "Downloaded file is not a valid PDF");
    assert.ok(pdfBuf.length > 5000, `PDF unexpectedly small: ${pdfBuf.length} bytes`);
    console.log(`[PASS] Downloaded Technical Pack PDF (${pdfBuf.length} bytes)`);

    // Expand CAD / ZIP / BOM export drawer
    await page.getByText("CAD elevation, content ZIP & procurement BOM").click();

    // 2. Elevation SVG download
    const [svgDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-svg-btn").click(),
    ]);
    const svgText = fs.readFileSync(await svgDl.path(), "utf8");
    assert.ok(svgText.includes("<svg") && svgText.includes("mm width"), "Invalid Elevation SVG");
    console.log("[PASS] Downloaded Elevation SVG");

    // 3. Elevation DXF download
    const [dxfDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-dxf-btn").click(),
    ]);
    const dxfText = fs.readFileSync(await dxfDl.path(), "utf8");
    assert.ok(dxfText.includes("ENTITIES") && dxfText.includes("LINE"), "Invalid Elevation DXF");
    console.log("[PASS] Downloaded Elevation DXF");

    // 4. Content Template Pack ZIP download & verify PNG exact wall pixel dimensions
    const [zipDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-zip-btn").click(),
    ]);
    const zipBuf = fs.readFileSync(await zipDl.path());
    const zip = await JSZip.loadAsync(zipBuf);
    const templateName = Object.keys(zip.files).find((k) => k.startsWith("wall-template-"));
    assert.ok(templateName, "Missing wall-template PNG in ZIP");
    assert.ok(zip.files["DESIGNER_BRIEF.txt"], "Missing DESIGNER_BRIEF.txt in ZIP");
    assert.ok(zip.files["mockup-day.png"], "Missing mockup-day.png in ZIP");
    assert.ok(zip.files["mockup-night.png"], "Missing mockup-night.png in ZIP");
    assert.ok(zip.files["before-after-comparison.png"], "Missing before-after-comparison.png in ZIP");

    const tmplPng = await zip.files[templateName].async("nodebuffer");
    const matchRes = templateName.match(/wall-template-(\d+)x(\d+)px\.png/);
    assert.ok(matchRes, `Unexpected template name: ${templateName}`);
    const dims = readPngDimensions(tmplPng);
    assert.equal(dims.width, Number(matchRes[1]), "Template PNG width mismatch");
    assert.equal(dims.height, Number(matchRes[2]), "Template PNG height mismatch");
    console.log(`[PASS] Downloaded Content Pack ZIP (template ${dims.width}x${dims.height} px verified)`);

    // 5. Procurement XLSX download & verify workbook sheets
    const [xlsxDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("export-xlsx-btn").click(),
    ]);
    const wb = XLSX.read(fs.readFileSync(await xlsxDl.path()), { type: "buffer" });
    assert.ok(wb.SheetNames.includes("BOM & Spares"), "Missing BOM & Spares sheet in XLSX");
    assert.ok(wb.SheetNames.includes("Power Circuits"), "Missing Power Circuits sheet in XLSX");
    assert.ok(wb.SheetNames.includes("Data Routing"), "Missing Data Routing sheet in XLSX");
    console.log(`[PASS] Downloaded Procurement XLSX (${wb.SheetNames.join(", ")})`);

    // 6. Share v2 branding, expiry, approval endpoint & zero price leak
    await page.getByTestId("quote-share-btn").click();
    const shareHref = await page.getByTestId("share-created-url").getAttribute("href");
    assert.ok(shareHref, "Share link missing");
    await page.goto(shareHref, { waitUntil: "networkidle" });
    const shareBody = await page.locator("body").innerText();
    assert.ok(shareBody.includes("Valid until"), "Share v2 missing expiry display");
    assert.ok(!shareBody.includes("totalWithTax") && !shareBody.includes("taxAmount"), "Cost leakage in Share view");

    await page.getByLabel("Your name").fill("Arjun Mehta");
    await page.getByLabel("Comments for dealer").fill("Proceed with order");
    await page.getByRole("button", { name: /Approve this design/i }).click();
    await page.getByText("Approved").first().waitFor({ timeout: 5000 });
    console.log("[PASS] Share Portal v2 approved design and verified zero cost leakage");

    console.log("\nALL PHASE 5 EXPORTS (PDF/SVG/DXF/ZIP/XLSX/SHARE V2) VERIFIED!");
  } finally {
    await browser.close();
    serverProc.kill();
  }
}

main().catch((err) => {
  console.error("PHASE 5 E2E FAILED:", err);
  process.exit(1);
});
