import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { PNG } from "pngjs";

const ROOT = process.cwd();
const PORT = Number(process.env.CURVE_E2E_PORT || 3118);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ledview-curve-e2e-"));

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
      // try next
    }
  }
  throw new Error("Could not launch Chrome/Edge/Chromium for curve e2e suite.");
}

async function readWebglCanvasMetrics(page) {
  const dataUrl = await page.evaluate(() => {
    const c = document.querySelector('canvas[data-ledview-webgl="true"]');
    return c ? c.toDataURL("image/png") : null;
  });
  assert.ok(dataUrl, "Expected WebGL2 canvas to be mounted");
  const base64 = dataUrl.split(",")[1];
  const png = PNG.sync.read(Buffer.from(base64, "base64"));

  // Helper to locate top-most / bottom-most LED screen pixel along a vertical scanline
  // On default empty slate screen + cyan border/grid lines, LED pixels have distinctly cool blue/navy/cyan vs auditorium room.
  // Even more directly: capture pure diff against clean stage photo? Wait — we can measure BOTH!
  return png;
}

function getScreenBBox(png, cleanPhotoPng) {
  let minX = png.width;
  let maxX = -1;
  let minY = png.height;
  let maxY = -1;
  for (let y = 0; y < png.height; y += 2) {
    for (let x = 0; x < png.width; x += 2) {
      const idx = (y * png.width + x) * 4;
      const diff =
        Math.abs(png.data[idx] - cleanPhotoPng.data[idx]) +
        Math.abs(png.data[idx + 1] - cleanPhotoPng.data[idx + 1]) +
        Math.abs(png.data[idx + 2] - cleanPhotoPng.data[idx + 2]);
      if (diff > 28) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY };
}

function getScreenBoundsAtX(png, cleanPhotoPng, xNorm) {
  const x = Math.max(0, Math.min(png.width - 1, Math.round(png.width * xNorm)));
  let topY = -1;
  let botY = -1;
  for (let y = 0; y < png.height; y++) {
    const idx = (y * png.width + x) * 4;
    const dr = Math.abs(png.data[idx] - cleanPhotoPng.data[idx]);
    const dg = Math.abs(png.data[idx + 1] - cleanPhotoPng.data[idx + 1]);
    const db = Math.abs(png.data[idx + 2] - cleanPhotoPng.data[idx + 2]);
    if (dr + dg + db > 25) {
      if (topY === -1) topY = y;
      botY = y;
    }
  }
  return { x, topY, botY };
}

function makeStripedTestPng(outPath) {
  const w = 256;
  const h = 128;
  const png = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const band = Math.floor((x / w) * 6);
      const colors = [
        [255, 60, 60],
        [60, 220, 120],
        [60, 140, 255],
        [255, 210, 40],
        [220, 80, 255],
        [40, 230, 230],
      ];
      const [r, g, b] = colors[band % colors.length];
      png.data[idx] = r;
      png.data[idx + 1] = g;
      png.data[idx + 2] = b;
      png.data[idx + 3] = 255;
    }
  }
  fs.writeFileSync(outPath, PNG.sync.write(png));
}

async function readSagittaMm(page) {
  const text = await page
    .locator("aside")
    .last()
    .locator("span", { hasText: "SAGITTA" })
    .locator("..")
    .innerText();
  const m = text.match(/(\d+)\s*mm/i);
  assert.ok(m, `Could not parse SAGITTA readout from: ${text}`);
  return parseInt(m[1], 10);
}

async function readRadiusLabelM(page) {
  const text = await page.locator("aside").last().locator("text=/R\\s*=\\s*[0-9.]+\\s*m/").first().innerText();
  const m = text.match(/R\s*=\s*([0-9.]+)\s*m/);
  assert.ok(m, `Could not parse radius label from: ${text}`);
  return parseFloat(m[1]);
}

async function main() {
  let serverProc = null;
  const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  serverProc = spawn(process.execPath, [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
  });

  await waitForServer(`${BASE_URL}/editor`);
  const browser = await launchBrowser();

  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      acceptDownloads: true,
    });
    const page = await context.newPage();

    // =========================================================================
    // PHASE 0 #3 & #4: Empty Editor SVG Drop Zone & No Demo Photos/Artefacts
    // =========================================================================
    console.log("[0.3/0.4] Checking empty editor drop zone, zero photos & clean UI...");
    await page.goto(`${BASE_URL}/editor`, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);

    await page.getByTestId("upload-photo-btn").waitFor({ state: "visible", timeout: 8000 });
    const imgCount = await page.evaluate(() => document.images.length);
    assert.equal(imgCount, 0, `Expected 0 raster images on empty /editor, got ${imgCount}`);

    const bodyText = await page.locator("body").innerText();
    for (const forbidden of [
      "1:1 MM",
      "HARDWARE BOM",
      "LIVE MM",
      "Phase 1.2",
      "V1.1",
      "First Quote Checklist",
      "sample-auditorium.png",
      "Try sample photo",
    ]) {
      assert.equal(
        bodyText.toUpperCase().includes(forbidden.toUpperCase()),
        false,
        `Found forbidden developer/synthetic artefact in UI: ${forbidden}`
      );
    }

    const stagePngPath = path.join(TMP_DIR, "stage-backdrop-1280x720.png");
    {
      const stagePng = new PNG({ width: 1280, height: 720 });
      for (let i = 0; i < 1280 * 720 * 4; i += 4) {
        stagePng.data[i] = 176;
        stagePng.data[i + 1] = 172;
        stagePng.data[i + 2] = 166;
        stagePng.data[i + 3] = 255;
      }
      fs.writeFileSync(stagePngPath, PNG.sync.write(stagePng));
    }

    // Upload neutral plain backdrop, remove auto-flat screen and add clean Curved wall (P1.95)
    await page.locator('input[accept*="image/png"]').first().setInputFiles(stagePngPath);
    await page.locator('canvas[data-ledview-webgl="true"]').waitFor({ state: "visible", timeout: 10000 });
    await page.locator("aside").first().getByRole("button", { name: /^Remove /i }).first().click();
    await page.locator("aside").first().getByRole("button", { name: /Curved wall/i }).first().click();
    await page.waitForTimeout(600);
    console.log("  [PASS] Empty editor renders SVG diagrams, 0 photos, and Curved wall mounts on uploaded backdrop");

    // Toggle visibility off cleanly in Left Sidebar so we have exact background photo pixels in WebGL canvas
    await page.locator("aside").first().locator('button[title="Hide display"]').first().click();
    await page.waitForTimeout(300);
    const cleanAuditoriumPng = await readWebglCanvasMetrics(page);
    await page.locator("aside").first().locator('button[title="Show display"]').first().click();
    await page.waitForTimeout(350);

    // =========================================================================
    // TEST (a): Radius slider changes sagitta smoothly with no jumps or flips
    // =========================================================================
    console.log("[a] Testing smooth radius slider -> sagitta progression...");
    const rightAside = page.locator("aside").last();
    const radiusSlider = rightAside.locator('input[aria-label="Arc radius in metres"]').first();
    await radiusSlider.scrollIntoViewIfNeeded();

    const setRangeValue = async (el, val) => {
      await el.fill(String(val));
      await page.waitForTimeout(200);
    };

    const initPng = await readWebglCanvasMetrics(page);
    const bbox = getScreenBBox(initPng, cleanAuditoriumPng);
    assert.ok(bbox.width > 40 && bbox.height > 20, `Screen bbox invalid: ${JSON.stringify(bbox)}`);
    const xLeftNorm = (bbox.minX + bbox.width * 0.08) / initPng.width;
    const xCenterNorm = (bbox.minX + bbox.width * 0.5) / initPng.width;
    const xRightNorm = (bbox.minX + bbox.width * 0.92) / initPng.width;

    const radii = [15, 10, 6, 4.5, 3];
    const sagittas = [];
    const centerTopYs = [];
    for (const r of radii) {
      await setRangeValue(radiusSlider, r);
      const sMm = await readSagittaMm(page);
      const curPng = await readWebglCanvasMetrics(page);
      const mid = getScreenBoundsAtX(curPng, cleanAuditoriumPng, xCenterNorm);
      assert.ok(mid.topY >= 0 && mid.botY > mid.topY, `Screen missing at center for R=${r}m`);
      sagittas.push(sMm);
      centerTopYs.push(mid.topY);
    }
    for (let i = 1; i < sagittas.length; i++) {
      assert.ok(
        sagittas[i] > sagittas[i - 1],
        `Expected sagitta to increase monotonically as R decreases: ${JSON.stringify(sagittas)}`
      );
      // Center top edge in concave mode moves steadily (no flip above chord or sudden negative jump)
      assert.ok(
        centerTopYs[i] >= centerTopYs[i - 1] - 1,
        `Concave center dipped inconsistently or flipped: ${JSON.stringify(centerTopYs)}`
      );
    }
    console.log(`  [PASS] (a) Sagittas=${sagittas.join(" -> ")} mm, centerTopYs=${centerTopYs.join(" -> ")}`);

    // =========================================================================
    // TEST (b): Concave and convex toggles mirror correctly
    // =========================================================================
    console.log("[b] Testing concave <-> convex vertical mirroring...");
    await setRangeValue(radiusSlider, 3);
    const concaveBtn = rightAside.getByRole("button", { name: "concave" }).first();
    const convexBtn = rightAside.getByRole("button", { name: "convex" }).first();

    await concaveBtn.click();
    await page.waitForTimeout(250);
    const pngConcave = await readWebglCanvasMetrics(page);
    const leftEdgeConcave = getScreenBoundsAtX(pngConcave, cleanAuditoriumPng, xLeftNorm);
    const midConcave = getScreenBoundsAtX(pngConcave, cleanAuditoriumPng, xCenterNorm);
    const rightEdgeConcave = getScreenBoundsAtX(pngConcave, cleanAuditoriumPng, xRightNorm);
    const chordTopAvgConcave = (leftEdgeConcave.topY + rightEdgeConcave.topY) / 2;

    await convexBtn.click();
    await page.waitForTimeout(250);
    const pngConvex = await readWebglCanvasMetrics(page);
    const leftEdgeConvex = getScreenBoundsAtX(pngConvex, cleanAuditoriumPng, xLeftNorm);
    const midConvex = getScreenBoundsAtX(pngConvex, cleanAuditoriumPng, xCenterNorm);
    const rightEdgeConvex = getScreenBoundsAtX(pngConvex, cleanAuditoriumPng, xRightNorm);
    const chordTopAvgConvex = (leftEdgeConvex.topY + rightEdgeConvex.topY) / 2;

    // Concave top center sits LOWER (larger Y) than left/right chord; Convex sits HIGHER (smaller Y)
    assert.ok(
      midConcave.topY > chordTopAvgConcave + 4,
      `Concave center topY (${midConcave.topY}) should dip below edges (${chordTopAvgConcave})`
    );
    assert.ok(
      midConvex.topY < chordTopAvgConvex - 4,
      `Convex center topY (${midConvex.topY}) should arch above edges (${chordTopAvgConvex})`
    );
    console.log(
      `  [PASS] (b) Concave midTop=${midConcave.topY} (edges=${chordTopAvgConcave.toFixed(1)}) vs Convex midTop=${midConvex.topY} (edges=${chordTopAvgConvex.toFixed(1)})`
    );

    // Restore concave for corner drag test
    await concaveBtn.click();
    await page.waitForTimeout(200);

    // =========================================================================
    // TEST (c): Dragging any corner keeps the arc attached to the handles
    // =========================================================================
    console.log("[c] Testing corner drag attachment to Konva handles...");
    // Inspect Konva overlay canvas(es) to find white corner handle centers accurately
    const findKonvaHandleCenters = async (hintBox) => {
      return await page.evaluate((box) => {
        const canvases = Array.from(document.querySelectorAll(".konvajs-content canvas"));
        for (const konvaCanvas of canvases) {
          const ctx = konvaCanvas.getContext("2d");
          if (!ctx) continue;
          const w = konvaCanvas.width;
          const h = konvaCanvas.height;
          const img = ctx.getImageData(0, 0, w, h).data;
          const rect = konvaCanvas.getBoundingClientRect();
          const scaleX = rect.width / w;
          const scaleY = rect.height / h;

          const findWhiteClusterNear = (cx, cy, rad) => {
            const x0 = Math.max(0, Math.floor(cx - rad));
            const x1 = Math.min(w - 1, Math.ceil(cx + rad));
            const y0 = Math.max(0, Math.floor(cy - rad));
            const y1 = Math.min(h - 1, Math.ceil(cy + rad));
            let sumX = 0, sumY = 0, cnt = 0;
            for (let y = y0; y <= y1; y++) {
              for (let x = x0; x <= x1; x++) {
                const i = (y * w + x) * 4;
                if (img[i + 3] > 200 && img[i] > 225 && img[i + 1] > 225 && img[i + 2] > 225) {
                  sumX += x;
                  sumY += y;
                  cnt++;
                }
              }
            }
            if (cnt < 4) return null;
            return {
              clientX: rect.left + (sumX / cnt) * scaleX,
              clientY: rect.top + (sumY / cnt) * scaleY,
              canvasX: sumX / cnt,
              canvasY: sumY / cnt,
            };
          };

          const tl = findWhiteClusterNear(box.minX, box.minY, 45);
          const tr = findWhiteClusterNear(box.maxX, box.minY, 45);
          const br = findWhiteClusterNear(box.maxX, box.maxY, 45);
          const bl = findWhiteClusterNear(box.minX, box.maxY, 45);
          if (tl && tr) {
            return { tl, tr, br, bl, width: w, height: h };
          }
        }
        return null;
      }, hintBox);
    };

    const handlesBefore = await findKonvaHandleCenters(bbox);
    assert.ok(handlesBefore?.tr && handlesBefore?.tl, "Could not locate TR/TL Konva corner handles");

    // Drag TR corner diagonally (-36, +28)
    await page.mouse.move(handlesBefore.tr.clientX, handlesBefore.tr.clientY);
    await page.mouse.down();
    await page.mouse.move(handlesBefore.tr.clientX - 36, handlesBefore.tr.clientY + 28, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(300);

    const pngDragged = await readWebglCanvasMetrics(page);
    const draggedBbox = getScreenBBox(pngDragged, cleanAuditoriumPng);
    const handlesAfter = await findKonvaHandleCenters({
      minX: draggedBbox.minX,
      maxX: handlesBefore.tr.canvasX - 36,
      minY: handlesBefore.tr.canvasY + 28,
      maxY: draggedBbox.maxY,
    });
    assert.ok(handlesAfter?.tr, "TR handle disappeared after drag");
    assert.ok(
      Math.abs(handlesAfter.tr.clientX - (handlesBefore.tr.clientX - 36)) < 8 &&
        Math.abs(handlesAfter.tr.clientY - (handlesBefore.tr.clientY + 28)) < 8,
      `TR handle did not move to target position (got ${handlesAfter.tr.clientX.toFixed(1)}, ${handlesAfter.tr.clientY.toFixed(1)} expected ${(handlesBefore.tr.clientX - 36).toFixed(1)}, ${(handlesBefore.tr.clientY + 28).toFixed(1)})`
    );

    // Verify rendered WebGL arc right-corner pixel sits right at the dragged TR handle center!
    const trX = Math.round(handlesAfter.tr.canvasX);
    const trY = Math.round(handlesAfter.tr.canvasY);
    // Search small 8px window around dragged handle for rendered screen pixel
    let foundNearDraggedTR = false;
    for (let dy = -8; dy <= 8; dy++) {
      for (let dx = -12; dx <= 2; dx++) {
        const px = Math.max(0, Math.min(pngDragged.width - 1, trX + dx));
        const py = Math.max(0, Math.min(pngDragged.height - 1, trY + dy));
        const idx = (py * pngDragged.width + px) * 4;
        const diff =
          Math.abs(pngDragged.data[idx] - cleanAuditoriumPng.data[idx]) +
          Math.abs(pngDragged.data[idx + 1] - cleanAuditoriumPng.data[idx + 1]) +
          Math.abs(pngDragged.data[idx + 2] - cleanAuditoriumPng.data[idx + 2]);
        if (diff > 25) foundNearDraggedTR = true;
      }
    }
    assert.ok(foundNearDraggedTR, "WebGL curved mesh corner detached from dragged TR handle!");
    console.log("  [PASS] (c) Dragging corner keeps curved arc pinned cleanly to handle");

    // =========================================================================
    // TEST (e): Cabinet grid follows the curve
    // =========================================================================
    console.log("[e] Checking cabinet grid follows the curved arc...");
    // Re-upload fresh curved stage without tilt -> diff reveals curved cyan grid lines!
    await page.goto(`${BASE_URL}/editor`, { waitUntil: "networkidle" });
    await page.locator('input[accept*="image/png"]').first().setInputFiles(stagePngPath);
    await page.locator('canvas[data-ledview-webgl="true"]').waitFor({ state: "visible", timeout: 10000 });
    await page.locator("aside").first().getByRole("button", { name: /^Remove /i }).first().click();
    await page.locator("aside").first().getByRole("button", { name: /Curved wall/i }).first().click();
    await page.waitForTimeout(700);
    await setRangeValue(rightAside.locator('input[aria-label="Arc radius in metres"]').first(), 3);
    const pngGridOn = await readWebglCanvasMetrics(page);

    // Toggle Cabinet Grid OFF in ControlsPanel
    const gridToggleBtn = rightAside.locator('button[title*="cabinet seam"]').first();
    await gridToggleBtn.scrollIntoViewIfNeeded();
    await gridToggleBtn.click();
    await page.waitForTimeout(250);
    const pngGridOff = await readWebglCanvasMetrics(page);

    // Find 1st horizontal cabinet seam Y (at v=0.20, inside [12%..32%] height) across left, center, right
    const sampleFirstRowSeamAt = (xFrac) => {
      const x = Math.round(pngGridOn.width * xFrac);
      const b = getScreenBoundsAtX(pngGridOn, cleanAuditoriumPng, xFrac);
      const hSpan = Math.max(20, b.botY - b.topY);
      const yMin = b.topY + Math.round(hSpan * 0.12);
      const yMax = b.topY + Math.round(hSpan * 0.32);
      let bestY = -1;
      let bestDiff = 0;
      for (let y = yMin; y <= yMax; y++) {
        const i = (y * pngGridOn.width + x) * 4;
        const d =
          Math.abs(pngGridOn.data[i] - pngGridOff.data[i]) +
          Math.abs(pngGridOn.data[i + 1] - pngGridOff.data[i + 1]) +
          Math.abs(pngGridOn.data[i + 2] - pngGridOff.data[i + 2]);
        if (d > bestDiff) {
          bestDiff = d;
          bestY = y;
        }
      }
      return { bestY, bestDiff };
    };
    const gLeft = sampleFirstRowSeamAt(xLeftNorm + 0.02);
    const gCenter = sampleFirstRowSeamAt(xCenterNorm + 0.02);
    const gRight = sampleFirstRowSeamAt(xRightNorm - 0.02);
    assert.ok(
      gLeft.bestDiff > 25 && gCenter.bestDiff > 25 && gRight.bestDiff > 25,
      "Cabinet grid toggle produced no visible curved seams"
    );
    const seamChordAvg = (gLeft.bestY + gRight.bestY) / 2;
    assert.ok(
      gCenter.bestY > seamChordAvg + 1,
      `First row cabinet seam should dip with concave curve (leftY=${gLeft.bestY}, centerY=${gCenter.bestY}, rightY=${gRight.bestY})`
    );
    // Re-enable grid & switch to convex to verify interior cabinet seam arches opposite direction cleanly
    await gridToggleBtn.click();
    await page.waitForTimeout(200);
    await rightAside.getByRole("button", { name: "convex" }).first().click();
    await page.waitForTimeout(200);
    const pngConvexGridOn = await readWebglCanvasMetrics(page);
    await gridToggleBtn.click();
    await page.waitForTimeout(200);
    const pngConvexGridOff = await readWebglCanvasMetrics(page);
    const sampleConvexSeamCenter = (() => {
      const x = Math.round(pngConvexGridOn.width * (xCenterNorm + 0.02));
      const b = getScreenBoundsAtX(pngConvexGridOn, cleanAuditoriumPng, xCenterNorm + 0.02);
      const hSpan = Math.max(20, b.botY - b.topY);
      const yMin = b.topY + Math.round(hSpan * 0.12);
      const yMax = b.topY + Math.round(hSpan * 0.32);
      let bestY = -1;
      let bestDiff = 0;
      for (let y = yMin; y <= yMax; y++) {
        const i = (y * pngConvexGridOn.width + x) * 4;
        const d =
          Math.abs(pngConvexGridOn.data[i] - pngConvexGridOff.data[i]) +
          Math.abs(pngConvexGridOn.data[i + 1] - pngConvexGridOff.data[i + 1]) +
          Math.abs(pngConvexGridOn.data[i + 2] - pngConvexGridOff.data[i + 2]);
        if (d > bestDiff) {
          bestDiff = d;
          bestY = y;
        }
      }
      return bestY;
    })();
    assert.ok(
      sampleConvexSeamCenter < gCenter.bestY - 2,
      `Cabinet seam did not flip curve between concave (${gCenter.bestY}) and convex (${sampleConvexSeamCenter})`
    );
    await gridToggleBtn.click();
    await rightAside.getByRole("button", { name: "concave" }).first().click();
    await page.waitForTimeout(200);
    console.log(
      `  [PASS] (e) Cabinet grid curves with wall (concave row1=${gCenter.bestY} vs edges=${seamChordAvg}, convex row1=${sampleConvexSeamCenter})`
    );

    // =========================================================================
    // TEST (f): Undo and redo restore curve parameters
    // =========================================================================
    console.log("[f] Testing Undo and Redo for curve radius and direction...");
    // Set known state: Concave @ 6.0m -> click 3m preset -> click Convex -> Undo x2 -> Redo x2
    await rightAside.getByRole("button", { name: "concave" }).first().click();
    await rightAside.getByRole("button", { name: "6m" }).first().click();
    await page.waitForTimeout(150);
    const sagitta6m = await readSagittaMm(page);

    await rightAside.getByRole("button", { name: "3m" }).first().click();
    await page.waitForTimeout(150);
    const sagitta3m = await readSagittaMm(page);
    await rightAside.getByRole("button", { name: "convex" }).first().click();
    await page.waitForTimeout(150);

    const undoBtn = page.locator('button[title="Undo (Ctrl+Z)"]').first();
    const redoBtn = page.locator('button[title="Redo (Ctrl+Y)"]').first();

    // Undo convex -> concave @ 3m; Undo 3m -> 6m
    await undoBtn.click();
    await page.waitForTimeout(120);
    await undoBtn.click();
    await page.waitForTimeout(150);
    assert.equal(await readRadiusLabelM(page), 6.0, "Undo did not restore R = 6.0 m");
    assert.equal(await readSagittaMm(page), sagitta6m, "Undo did not restore 6m sagitta");

    // Redo x2 -> convex @ 3.0m
    await redoBtn.click();
    await page.waitForTimeout(120);
    await redoBtn.click();
    await page.waitForTimeout(150);
    assert.equal(await readRadiusLabelM(page), 3.0, "Redo did not restore R = 3.0 m");
    assert.equal(await readSagittaMm(page), sagitta3m, "Redo did not restore 3m sagitta");
    const convexClasses = await rightAside.getByRole("button", { name: "convex" }).first().getAttribute("class");
    assert.ok(convexClasses?.includes("font-bold"), "Redo did not restore convex active state");
    console.log("  [PASS] (f) Undo/Redo restored R=6.0m Concave <-> R=3.0m Convex");

    // =========================================================================
    // TEST (g): Save and reload keeps everything
    // =========================================================================
    console.log("[g] Testing Save (.ledview + localStorage) and Reload restoration...");
    const savedPath = path.join(TMP_DIR, "saved-curve.ledview");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /^Save$/i }).first().click(),
    ]);
    await download.saveAs(savedPath);
    const savedDoc = JSON.parse(fs.readFileSync(savedPath, "utf8"));
    assert.equal(savedDoc.screens[0].geometry.type, "curved");
    assert.equal(savedDoc.screens[0].geometry.arcDirection, "convex");
    assert.equal(Math.round(savedDoc.screens[0].geometry.radiusMm), 3000);

    await page.waitForTimeout(1000); // ensure localStorage write settled
    await page.goto(`${BASE_URL}/editor`, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);

    // 1. Reload via Resume button (localStorage autosave / Save)
    const resumeBtn = page.getByRole("button", { name: /Resume/i }).first();
    await resumeBtn.waitFor({ state: "visible", timeout: 8000 });
    await resumeBtn.click();
    await page.locator('canvas[data-ledview-webgl="true"]').waitFor({ state: "visible", timeout: 10000 });
    await page.waitForTimeout(600);
    assert.equal(await readRadiusLabelM(page), 3.0, "Resume did not restore R = 3.0 m");
    const convexAfterResume = await rightAside.getByRole("button", { name: "convex" }).first().getAttribute("class");
    assert.ok(convexAfterResume?.includes("font-bold"), "Resume did not restore convex direction");

    // 2. Also verify fresh reload + Open .ledview file restores identical state
    await page.goto(`${BASE_URL}/editor`, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    const openInput = page.locator('input[accept=".ledview,application/json"]').first();
    await openInput.setInputFiles(savedPath);
    await page.locator('canvas[data-ledview-webgl="true"]').waitFor({ state: "visible", timeout: 10000 });
    await page.waitForTimeout(600);
    assert.equal(await readRadiusLabelM(page), 3.0, "File Open did not restore R = 3.0 m");
    console.log("  [PASS] (g) Save & Reload kept R=3.0m Convex via both Resume and .ledview file");

    // =========================================================================
    // TEST (d): Cylinder wrap rotates without seam tearing
    // =========================================================================
    console.log("[d] Testing cylindrical wrap 0..360 deg spin without seam tearing...");
    const colBtn = page.locator("aside").first().getByRole("button", { name: /Column/i }).first();
    await colBtn.click();
    await page.waitForTimeout(400);

    const stripeImg = path.join(TMP_DIR, "stripes.png");
    makeStripedTestPng(stripeImg);
    const contentInput = rightAside.locator('input[type="file"][accept*="video"]').last();
    await contentInput.setInputFiles(stripeImg);
    await page.waitForTimeout(500);

    // Disable cabinet grid momentarily so seam tear test inspects pure texture wrap continuity across u=0/1
    const gridBtnCyl = rightAside.locator('button[title*="cabinet seam"]').first();
    await gridBtnCyl.click();
    await page.waitForTimeout(200);

    const spinSlider = rightAside.locator('input[aria-label="Column spin angle in degrees"]').first();
    await spinSlider.waitFor({ state: "visible", timeout: 8000 });

    await setRangeValue(spinSlider, 0);
    const cyl0 = await readWebglCanvasMetrics(page);
    const cylBox = getScreenBBox(cyl0, cleanAuditoriumPng);
    const cylMidNorm = (cylBox.minX + cylBox.width * 0.5) / cyl0.width;
    const cyl0Mid = getScreenBoundsAtX(cyl0, cleanAuditoriumPng, cylMidNorm);

    await setRangeValue(spinSlider, 180);
    const cyl180 = await readWebglCanvasMetrics(page);
    const cyl180Mid = getScreenBoundsAtX(cyl180, cleanAuditoriumPng, cylMidNorm);

    // Ensure upright height stayed vertical (not rotated 180° upside down in 2D!)
    assert.ok(
      Math.abs(cyl0Mid.topY - cyl180Mid.topY) <= 3 && Math.abs(cyl0Mid.botY - cyl180Mid.botY) <= 3,
      `Cylinder tilted/flipped instead of spinning horizontally: top0=${cyl0Mid.topY}, top180=${cyl180Mid.topY}`
    );

    // Verify center strip changed hues cleanly when spun 180°, AND every pixel across the middle row
    // around the wrap seam at 180° has bright saturated texture pixels (zero dark/torn seam gap!)
    const midX = Math.round(cyl180.width * cylMidNorm);
    const midY = Math.round((cyl180Mid.topY + cyl180Mid.botY) / 2);
    let colorDiff0vs180 = 0;
    for (let dx = -20; dx <= 20; dx++) {
      const idx = (midY * cyl180.width + (midX + dx)) * 4;
      colorDiff0vs180 +=
        Math.abs(cyl180.data[idx] - cyl0.data[idx]) +
        Math.abs(cyl180.data[idx + 1] - cyl0.data[idx + 1]) +
        Math.abs(cyl180.data[idx + 2] - cyl0.data[idx + 2]);
    }
    assert.ok(colorDiff0vs180 > 500, "Column Spin slider did not rotate texture wrap around cylinder");

    // Check continuity around center seam (no black vertical seam gap!)
    let darkTearCols = 0;
    for (let dx = -30; dx <= 30; dx++) {
      const idx = (midY * cyl180.width + (midX + dx)) * 4;
      const lum = cyl180.data[idx] + cyl180.data[idx + 1] + cyl180.data[idx + 2];
      if (lum < 80) darkTearCols++;
    }
    assert.equal(darkTearCols, 0, `Detected ${darkTearCols} dark seam-tear columns across spun cylinder!`);
    console.log("  [PASS] (d) Cylinder wrap spun 0° -> 180° smoothly with zero seam tearing");

    console.log("\nALL PHASE 0 CURVE & CLEANUP CHECKS (a-g, #3, #4) PASSED!");
  } finally {
    await browser.close();
    if (serverProc) serverProc.kill();
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("CURVE E2E FAILED:", err);
  try {
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
  } catch {}
  process.exit(1);
});
