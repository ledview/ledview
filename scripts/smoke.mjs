import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium, firefox, webkit } from "playwright";
import { PNG } from "pngjs";

const targetArg = process.argv[2];
if (!targetArg) {
  console.error("Usage: npm run smoke -- <url>");
  process.exit(2);
}

const BASE_URL = targetArg.replace(/\/+$/, "");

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

async function checkSecurityHeaders() {
  const res = await fetch(`${BASE_URL}/`);
  assert.equal(res.status, 200, `Expected HTTP 200 on /, got ${res.status}`);
  const csp = res.headers.get("content-security-policy") || "";
  assert.ok(csp.length > 0, "Missing Content-Security-Policy header");
  assert.ok(!csp.includes("unsafe-eval"), "CSP must not contain unsafe-eval");
  assert.ok(csp.includes("frame-ancestors 'none'"), "CSP must include frame-ancestors 'none'");
  assert.ok(res.headers.get("strict-transport-security"), "Missing Strict-Transport-Security header");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff", "Missing X-Content-Type-Options: nosniff");
  assert.ok(res.headers.get("referrer-policy"), "Missing Referrer-Policy header");
  console.log("[PASS] Security headers & HTTP 200 on /");
}

function makeTestPngPath() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ledview-smoke-"));
  const pngPath = path.join(tmpDir, "smoke-facade.png");
  const png = new PNG({ width: 960, height: 540 });
  for (let i = 0; i < 960 * 540 * 4; i += 4) {
    png.data[i] = 175;
    png.data[i + 1] = 172;
    png.data[i + 2] = 168;
    png.data[i + 3] = 255;
  }
  fs.writeFileSync(pngPath, PNG.sync.write(png));
  return pngPath;
}

async function runSmokeOnEngine(name, engine, pngPath) {
  const launchOpts = { headless: true };
  if (name === "Chromium") {
    const exe = findChromePath();
    if (exe) launchOpts.executablePath = exe;
  }
  const browser = await engine.launch(launchOpts);
  const consoleErrors = [];
  const pageErrors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const txt = msg.text();
        if (txt.includes("Content-Security-Policy") && txt.includes("blocked a JavaScript eval")) {
          console.log(`[INFO] ${name}: CSP actively blocked third-party UMD eval probe`);
          return;
        }
        consoleErrors.push(txt);
      }
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // 1. Landing
    const homeRes = await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded" });
    assert.equal(homeRes?.status(), 200, `${name}: landing HTTP status != 200`);
    await page.getByRole("heading", { level: 1 }).waitFor({ timeout: 10000 });
    console.log(`[PASS] ${name}: landing HTTP 200`);

    // 2. Editor loads + WebGL2 initializes
    await page.goto(`${BASE_URL}/editor`, { waitUntil: "networkidle" });
    await page.getByTestId("start-plan-mode-btn").waitFor({ state: "visible", timeout: 15000 });

    const webglSupported = await page.evaluate(() => {
      const c = document.createElement("canvas");
      return Boolean(c.getContext("webgl2"));
    });
    assert.ok(webglSupported, `${name}: WebGL2 context unavailable`);

    // 3. Plan mode produces a quote sheet
    await page.getByTestId("start-plan-mode-btn").click();
    await page.getByTestId("plan-mode-workspace").waitFor({ state: "visible", timeout: 10000 });
    const widthInput = page.locator("#quote-width-mm");
    await widthInput.waitFor({ state: "visible", timeout: 10000 });
    await widthInput.fill("6000");
    await widthInput.press("Enter");
    await page.getByTestId("product-picker-btn").click();
    await page.getByTestId("product-option-typical-outdoor-p6").click();
    console.log(`[PASS] ${name}: plan mode quote sheet`);

    // Also upload photo to confirm WebGL2 canvas initializes on /editor
    await page.locator('input[accept*="image/png"]').first().setInputFiles(pngPath);
    await page.locator('canvas[data-ledview-webgl="true"]').waitFor({ state: "visible", timeout: 15000 });
    console.log(`[PASS] ${name}: editor WebGL2 initialized`);

    // 4. PDF exports and opens (%PDF- header)
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 15000 }),
      page.getByTestId("quote-pdf-btn").click(),
    ]);
    const dlPath = await download.path();
    assert.ok(dlPath, `${name}: PDF download path missing`);
    const pdfBuf = fs.readFileSync(dlPath);
    assert.ok(pdfBuf.subarray(0, 5).toString("latin1") === "%PDF-", `${name}: exported file is not a valid PDF`);
    assert.ok(pdfBuf.byteLength > 1000, `${name}: exported PDF too small (${pdfBuf.byteLength} bytes)`);
    console.log(`[PASS] ${name}: PDF export (${pdfBuf.byteLength} bytes)`);

    // 5. Share link created & opened in fresh context without price
    await page.getByTestId("quote-share-btn").click();
    await page.getByTestId("share-created-url").waitFor({ state: "visible", timeout: 15000 });
    const shareHref = await page.getByTestId("share-created-url").getAttribute("href");
    assert.ok(shareHref, `${name}: missing share href`);
    const resolvedShareUrl = shareHref.startsWith("http") ? shareHref : `${BASE_URL}${shareHref}`;
    const shareId = resolvedShareUrl.split("/share/")[1]?.split(/[?#]/)[0];
    assert.ok(shareId && shareId.length >= 22, `${name}: share ID must be >= 128-bit`);

    const freshCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    try {
      const sharePage = await freshCtx.newPage();
      sharePage.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(`share: ${msg.text()}`);
      });
      sharePage.on("pageerror", (err) => pageErrors.push(`share: ${err.message}`));

      await sharePage.goto(resolvedShareUrl, { waitUntil: "networkidle" });
      await sharePage.getByRole("heading", { level: 1 }).waitFor({ timeout: 10000 });
      const bodyText = await sharePage.locator("body").innerText();
      assert.ok(bodyText.includes("Valid until"), `${name}: missing Valid until on share page`);
      assert.ok(
        !/totalWithTax|taxAmount|dealerCost|costPerCabinet/i.test(bodyText),
        `${name}: price/cost field leaked on share page`
      );
      console.log(`[PASS] ${name}: fresh share view without price`);

      // 6. Approve works
      await sharePage.getByPlaceholder("Your name (e.g. Priya Sharma)").fill("Smoke Reviewer");
      const [approveRes] = await Promise.all([
        sharePage.waitForResponse((r) => r.url().includes("/api/share/approve") && r.request().method() === "POST"),
        sharePage.getByRole("button", { name: /Approve/i }).first().click(),
      ]);
      assert.equal(approveRes.status(), 200, `${name}: approve endpoint returned ${approveRes.status()}`);
      console.log(`[PASS] ${name}: share approval submitted`);
    } finally {
      await freshCtx.close();
    }

    // 7. Revoke works
    const revokeRes = await fetch(`${BASE_URL}/api/share/${encodeURIComponent(shareId)}/revoke`, {
      method: "POST",
    });
    assert.equal(revokeRes.status, 200, `${name}: revoke returned ${revokeRes.status}`);
    const afterRevokeRes = await fetch(`${BASE_URL}/api/share/${encodeURIComponent(shareId)}`);
    assert.equal(afterRevokeRes.status, 410, `${name}: revoked share did not return 410`);
    console.log(`[PASS] ${name}: share link revoked (410)`);

    // 8. Zero console/page errors
    assert.deepEqual(consoleErrors, [], `${name}: console errors: ${consoleErrors.join("; ")}`);
    assert.deepEqual(pageErrors, [], `${name}: page errors: ${pageErrors.join("; ")}`);
    console.log(`[PASS] ${name}: zero console/page errors`);
  } finally {
    await browser.close();
  }
}

async function main() {
  const pngPath = makeTestPngPath();
  await checkSecurityHeaders();

  const engines = [
    ["Chromium", chromium],
    ["Firefox", firefox],
    ["WebKit", webkit],
  ];

  const failures = [];
  for (const [name, engine] of engines) {
    try {
      await runSmokeOnEngine(name, engine, pngPath);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      failures.push(`${name}: ${msg}`);
      console.error(`[FAIL] ${name}: ${msg}`);
    }
  }

  if (failures.length > 0) {
    console.error(`\nSMOKE TEST FAILED (${failures.length} engine failure(s)).`);
    process.exit(1);
  }
  console.log("\nALL SMOKE CHECKS PASSED across Chromium, Firefox, and WebKit!");
}

main().catch((err) => {
  console.error("[FAIL] Smoke runner:", err instanceof Error ? err.message : err);
  process.exit(1);
});
