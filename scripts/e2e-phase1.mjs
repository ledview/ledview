import fs from "node:fs";
import os from "node:os";
import { spawn } from "node:child_process";
import path from "node:path";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import AxeBuilder from "@axe-core/playwright";

const ROOT = process.cwd();
const PORT = Number(process.env.PHASE1_E2E_PORT || 3119);
const BASE_URL = `http://127.0.0.1:${PORT}`;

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

async function launchBrowser() {
  const args = ["--use-gl=angle", "--use-angle=d3d11", "--enable-webgl"];
  for (const channel of ["chrome", "msedge", undefined]) {
    try {
      return await chromium.launch({
        headless: true,
        ...(channel ? { channel } : {}),
        args,
      });
    } catch {
      // next channel
    }
  }
  throw new Error("Could not launch Chrome/Edge/Chromium.");
}

async function assertRouteTypographyAndAxe(page, routeName, url, expectedBodySizePx) {
  console.log(`\n[Phase 1] Auditing ${routeName} (${url})...`);
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(450);

  const typo = await page.evaluate(() => {
    const bodyStyle = getComputedStyle(document.body);
    const h1El = document.querySelector("h1");
    const h1Style = h1El ? getComputedStyle(h1El) : null;

    // Scan visible text elements for sub-12px sizing
    const smallTexts = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.textContent || !node.textContent.trim()) continue;
      const el = node.parentElement;
      if (!el || el.closest("svg")) continue;
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) === 0) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      const fs = parseFloat(st.fontSize);
      if (fs < 12) {
        smallTexts.push({ tag: el.tagName, fs, text: node.textContent.trim().slice(0, 40) });
      }
    }

    return {
      bodyFont: bodyStyle.fontFamily,
      bodySize: parseFloat(bodyStyle.fontSize),
      h1Font: h1Style?.fontFamily || "",
      h1Text: h1El?.textContent?.trim() || "",
      smallTexts,
    };
  });

  console.log(`  body font-family: ${typo.bodyFont} (${typo.bodySize}px)`);
  console.log(`  h1   font-family: ${typo.h1Font} ("${typo.h1Text}")`);
  assert.ok(
    typo.bodyFont.includes("IBM Plex Sans"),
    `Expected body font-family on ${routeName} to contain "IBM Plex Sans", got: ${typo.bodyFont}`
  );
  assert.ok(
    typo.h1Font.includes("IBM Plex Sans"),
    `Expected h1 font-family on ${routeName} to contain "IBM Plex Sans", got: ${typo.h1Font}`
  );
  if (expectedBodySizePx) {
    assert.equal(
      Math.round(typo.bodySize),
      expectedBodySizePx,
      `Expected body font-size on ${routeName} to be ${expectedBodySizePx}px, got ${typo.bodySize}px`
    );
  }
  assert.equal(
    typo.smallTexts.length,
    0,
    `Found sub-12px text nodes on ${routeName}: ${JSON.stringify(typo.smallTexts.slice(0, 5))}`
  );

  // Run WCAG 2.1 AA Axe check (includes color-contrast, aria, headings, labels)
  const axeRes = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();

  const seriousOrCritical = axeRes.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical" || v.id === "color-contrast"
  );
  if (seriousOrCritical.length > 0) {
    for (const v of seriousOrCritical) {
      console.error(`  [AXE FAIL] ${v.id} (${v.impact}): ${v.help}`);
      for (const node of v.nodes.slice(0, 3)) {
        console.error(`    - ${node.target.join(", ")} -> ${node.failureSummary}`);
      }
    }
  }
  assert.equal(
    seriousOrCritical.length,
    0,
    `Axe found ${seriousOrCritical.length} serious/critical/contrast AA violations on ${routeName}`
  );
  console.log(`  [PASS] ${routeName}: IBM Plex Sans active, >=12px text, 0 Axe AA violations`);
}

async function main() {
  const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  const serverProc = spawn(process.execPath, [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
  });

  await waitForServer(`${BASE_URL}/`);
  const browser = await launchBrowser();

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    await assertRouteTypographyAndAxe(page, "Landing (/)", `${BASE_URL}/`, 17);
    await assertRouteTypographyAndAxe(page, "Editor Empty (/editor)", `${BASE_URL}/editor`, 14);

    // Upload a neutral plain PNG backdrop and select Curved wall for editor audit
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ledview-phase1-"));
    const tmpPng = path.join(tmpDir, "backdrop.png");
    const png = new PNG({ width: 1280, height: 720 });
    for (let i = 0; i < 1280 * 720 * 4; i += 4) {
      png.data[i] = 175;
      png.data[i + 1] = 172;
      png.data[i + 2] = 168;
      png.data[i + 3] = 255;
    }
    fs.writeFileSync(tmpPng, PNG.sync.write(png));
    await page.locator('input[accept*="image/png"]').first().setInputFiles(tmpPng);
    await page.locator('canvas[data-ledview-webgl="true"]').waitFor({ state: "visible", timeout: 10000 });
    await page.getByRole("button", { name: /Curved wall/i }).first().click();
    await page.waitForTimeout(300);
    await assertRouteTypographyAndAxe(
      page,
      "Editor Loaded (uploaded plain backdrop)",
      page.url(),
      14
    );

    await assertRouteTypographyAndAxe(
      page,
      "Share Demo (/share/demo)",
      `${BASE_URL}/share/demo`,
      17
    );

    // Seed a realistic share item in localStorage so /share?id=... renders the full client view cleanly
    await page.evaluate(() => {
      const item = {
        id: "phase1-test-share",
        title: "Auditorium Sample Screen",
        createdAt: new Date().toISOString(),
        scaleBadge: "Reference Door (2100mm)",
        beforeDataUrl: "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==",
        afterDayDataUrl: "data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=",
        afterNightDataUrl: "data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=",
        specs: {
          productName: "Indoor High-Res 500 (P1.95)",
          buildableSize: "4,000 × 2,500 mm",
          cabinets: "8 × 5 (40 cabinets)",
          areaM2: "10.00 m²",
          resolution: "2,048 × 1,280 px",
          power: "Max 6.80 kW / Typical 2.38 kW",
          weight: "330.0 kg",
          dataPorts: "5 ports",
          viewingDistance: "1.95 m min · 3.9–5.9 m comfortable",
          isTypical: true,
        },
      };
      localStorage.setItem("ledview_shares_v1", JSON.stringify({ [item.id]: item }));
    });
    await assertRouteTypographyAndAxe(
      page,
      "Share View (/share?id=phase1-test-share)",
      `${BASE_URL}/share?id=phase1-test-share`,
      17
    );

    console.log("\nALL PHASE 1 TYPOGRAPHY, TOKEN & AXE AA CHECKS PASSED!");
  } finally {
    await browser.close();
    serverProc.kill();
  }
}

main().catch((err) => {
  console.error("PHASE 1 E2E FAILED:", err);
  process.exit(1);
});
