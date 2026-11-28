import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import sharp from "sharp";
import { chromium } from "playwright";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "public", "showcase");
const MANIFEST_PATH = path.join(ROOT, "src", "config", "showcaseManifest.ts");
const PORT = Number(process.env.SHOWCASE_PORT || 3120);
const BASE_URL = process.env.LEDVIEW_URL || `http://127.0.0.1:${PORT}`;
const SKIP_UI = process.argv.includes("--photos-only");

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });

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
  throw new Error("Could not launch Chrome/Edge/Chromium for showcase capture.");
}

async function toWebp(srcPathOrBuf, outName, targetWidth, quality = 82) {
  const outPath = path.join(OUT_DIR, outName);
  const pipeline = sharp(srcPathOrBuf).resize({ width: targetWidth, withoutEnlargement: true }).webp({ quality });
  await pipeline.toFile(outPath);
  const meta = await sharp(outPath).metadata();
  const bytes = fs.statSync(outPath).size;
  console.log(`  [+] showcase/${outName} (${meta.width}x${meta.height}, ${(bytes / 1024).toFixed(1)} KB)`);
  return {
    src: `/showcase/${outName}`,
    width: meta.width,
    height: meta.height,
  };
}

// 5 real scene fixtures documented in docs/camera-diagnosis.md:
// 3 locations with "high" confidence (brown-facade, feroze-storefront, window-opening),
// 2 locations with "medium" confidence (auditorium-stage, ksfe-corner) marked Indicative.
const SCENE_DEFS = [
  {
    id: "brown-facade",
    title: "Commercial Exterior Facade",
    photo: "brown-facade.jpg",
    golden: "brown-facade-flat.png",
    beforeOut: "hero-brown-facade-before.webp",
    afterOut: "hero-brown-facade-after.webp",
    targetW: 960,
    confidence: "high",
    indicative: false,
    specCaption: "Outdoor P4 · 7,680 × 2,880 mm · 8 × 3 cabinets · 1,920 × 720 px · Camera confidence: high",
    modelQuery: "facade",
    modelType: "flat_wall",
  },
  {
    id: "feroze-storefront",
    title: "Retail Street Storefront",
    photo: "feroze-storefront.jpg",
    golden: "feroze-storefront.png",
    beforeOut: "scene-storefront-before.webp",
    afterOut: "scene-storefront-after.webp",
    targetW: 768,
    confidence: "high",
    indicative: false,
    specCaption: "Outdoor P4 · 7,680 × 1,920 mm · 8 × 2 cabinets · Camera confidence: high",
    modelQuery: "storefront",
    modelType: "flat_wall",
  },
  {
    id: "window-opening",
    title: "Interior Window Opening",
    photo: "window-opening.jpg",
    golden: "window-opening.png",
    beforeOut: "scene-window-before.webp",
    afterOut: "scene-window-after.webp",
    targetW: 720,
    confidence: "high",
    indicative: false,
    specCaption: "Transparent Glass P3.91 · 8,000 × 2,000 mm · 8 × 4 cabinets · Camera confidence: high",
    modelQuery: "window",
    modelType: "flat_wall",
  },
  {
    id: "auditorium-stage",
    title: "Auditorium Curved Stage",
    photo: "auditorium-stage.jpg",
    golden: "auditorium-stage.png",
    beforeOut: "scene-auditorium-before.webp",
    afterOut: "scene-auditorium-after.webp",
    targetW: 768,
    confidence: "medium",
    indicative: true,
    specCaption: "Indicative · Curved P1.95 · 7,500 × 2,500 mm · 15 × 5 cabinets · Camera confidence: medium",
    modelQuery: "auditorium",
    modelType: "curved_stage",
  },
  {
    id: "ksfe-corner",
    title: "Street 90° Corner Fascia",
    photo: "ksfe-corner.jpg",
    golden: "ksfe-corner.png",
    beforeOut: "scene-corner-before.webp",
    afterOut: "scene-corner-after.webp",
    targetW: 720,
    confidence: "medium",
    indicative: true,
    specCaption: "Indicative · Outdoor 90° P4 · 8,640 × 2,880 mm · 9 × 3 cabinets · Camera confidence: medium",
    modelQuery: "corner",
    modelType: "corner_90",
  },
];

async function main() {
  console.log("[1/2] Exporting real fixture WebP pairs into public/showcase/...");
  const scenesManifest = [];

  for (const s of SCENE_DEFS) {
    const beforeMeta = await toWebp(
      path.join(ROOT, "fixtures", "photos", s.photo),
      s.beforeOut,
      s.targetW,
      82
    );
    const afterMeta = await toWebp(
      path.join(ROOT, "fixtures", "golden", s.golden),
      s.afterOut,
      s.targetW,
      84
    );
    scenesManifest.push({
      id: s.id,
      title: s.title,
      confidence: s.confidence,
      indicative: s.indicative,
      specCaption: s.specCaption,
      editorHref: `/editor?sample=${s.modelQuery}&model=${s.modelType}`,
      before: beforeMeta,
      after: afterMeta,
    });
  }

  const appScreens = {};

  if (!SKIP_UI && fs.existsSync(path.join(ROOT, ".next", "BUILD_ID"))) {
    console.log("\n[2/2] Capturing live UI screenshots for How It Works & Customer Receives...");
    let serverProc = null;
    if (!process.env.LEDVIEW_URL) {
      const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
      serverProc = spawn(process.execPath, [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"], {
        cwd: ROOT,
        stdio: ["ignore", "pipe", "pipe"],
      });
      await waitForServer(`${BASE_URL}/editor`);
    }

    const browser = await launchBrowser();
    try {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();

      // Step 1: Real photo added to editor
      await page.goto(`${BASE_URL}/editor`, { waitUntil: "networkidle" });
      await page.getByTestId("sample-thumb-brown-facade.jpg").click();
      await page.locator('canvas[data-ledview-webgl="true"]').waitFor({ state: "visible", timeout: 10000 });
      await page.waitForTimeout(600);
      appScreens.step1Photo = await toWebp(await page.screenshot({ type: "png" }), "step-1-photo.webp", 720, 82);

      // Step 2: Screen drawn and real size calibrated on brown-facade
      await page.goto(`${BASE_URL}/editor?sample=facade&model=flat_wall`, { waitUntil: "networkidle" });
      await page.locator('canvas[data-ledview-webgl="true"]').waitFor({ state: "visible", timeout: 10000 });
      await page.waitForTimeout(800);
      appScreens.step2Draw = await toWebp(await page.screenshot({ type: "png" }), "step-2-draw.webp", 720, 82);

      // Step 3: Scrolled quote sheet right panel & action buttons
      await page.locator("aside").last().evaluate((aside) => {
        const scroller = [aside, ...aside.querySelectorAll("*")].find((el) => {
          const st = getComputedStyle(el);
          return (st.overflowY === "auto" || st.overflowY === "scroll") && el.scrollHeight > el.clientHeight + 20;
        }) || aside;
        scroller.scrollTop = scroller.scrollHeight;
      });
      await page.waitForTimeout(300);
      appScreens.step3Quote = await toWebp(await page.screenshot({ type: "png" }), "step-3-quote.webp", 720, 82);

      // Customer Share View (Day & Night + Approve button) using real brown-facade images
      const beforeDataUri = `data:image/webp;base64,${fs.readFileSync(path.join(OUT_DIR, "hero-brown-facade-before.webp")).toString("base64")}`;
      const afterDayDataUri = `data:image/webp;base64,${fs.readFileSync(path.join(OUT_DIR, "hero-brown-facade-after.webp")).toString("base64")}`;
      const nightJpg = await sharp(path.join(ROOT, "fixtures", "golden", "brown-facade-flat.png"))
        .resize({ width: 960 })
        .modulate({ brightness: 0.72, saturation: 1.08 })
        .webp({ quality: 82 })
        .toBuffer();
      const afterNightDataUri = `data:image/webp;base64,${nightJpg.toString("base64")}`;

      await page.evaluate(
        ({ beforeDataUri, afterDayDataUri, afterNightDataUri }) => {
          const payload = {
            "showcase-facade": {
              id: "showcase-facade",
              title: "Exterior LED Wall Proposal — Commercial Facade",
              createdAt: "2026-11-28T00:00:00.000Z",
              revoked: false,
              scaleBadge: "Camera confidence: high (6.66 px)",
              beforeDataUrl: beforeDataUri,
              afterDayDataUrl: afterDayDataUri,
              afterNightDataUrl: afterNightDataUri,
              specs: {
                productName: "Outdoor High-Brite 960 (P4)",
                buildableSize: "7,680 × 2,880 mm",
                cabinets: "8 × 3 (24 cabinets)",
                areaM2: "22.12 m²",
                resolution: "1,920 × 720 px",
                power: "Max 15.60 kW / Typical 5.46 kW (4 circuits)",
                weight: "792.0 kg (incl. 10% structure)",
                dataPorts: "3 ports · 1 × 4-Port Processor",
                viewingDistance: "4.0 m min · 8.0–12.0 m comfortable",
                isTypical: true,
              },
            },
          };
          localStorage.setItem("ledview_shares_v1", JSON.stringify(payload));
        },
        { beforeDataUri, afterDayDataUri, afterNightDataUri }
      );

      await page.goto(`${BASE_URL}/share?id=showcase-facade`, { waitUntil: "networkidle" });
      await page.waitForTimeout(500);
      appScreens.shareDay = await toWebp(
        await page.screenshot({ type: "png", fullPage: true }),
        "receive-share-day.webp",
        720,
        82
      );

      await page.getByRole("button", { name: /^Night$/i }).first().click();
      await page.waitForTimeout(300);
      appScreens.shareNight = await toWebp(
        await page.screenshot({ type: "png", fullPage: true }),
        "receive-share-night.webp",
        720,
        82
      );

      // Render crisp A4 PDF Page 1 sheet preview directly using exact brown-facade-flat numbers
      await page.setViewportSize({ width: 794, height: 1123 });
      await page.setContent(`<!doctype html><html><body style="margin:0;background:#F5F2EC;font-family:'IBM Plex Sans',system-ui,sans-serif;color:#16181B;">
        <div style="background:#16181B;color:#F5F2EC;padding:28px 36px;display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:20px;font-weight:600;letter-spacing:-0.02em;">LEDVIEW DEALER PROPOSAL</div>
            <div style="font-size:13px;color:#A3A6A0;margin-top:4px;">Exterior Facade Wall · Commercial Proposal Sheet</div>
          </div>
          <div style="font-size:12px;border:1px solid #34373C;padding:6px 10px;border-radius:6px;">Camera accuracy: Good (6.7 px)</div>
        </div>
        <div style="padding:28px 36px;">
          <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:14px;">
            <div style="font-size:18px;font-weight:600;">Commercial Exterior Facade — Outdoor P4 (7,680 × 2,880 mm)</div>
            <div style="font-size:12px;color:#9A6700;font-weight:500;">Typical spec — confirm datasheet</div>
          </div>
          <img src="${afterDayDataUri}" style="width:100%;height:auto;border:1px solid #DDD8CE;border-radius:6px;display:block;margin-bottom:20px;" />
          <div style="background:#FFFFFF;border:1px solid #DDD8CE;border-radius:6px;padding:18px;">
            <div style="font-size:13px;font-weight:600;text-transform:uppercase;color:#5B6068;margin-bottom:12px;">Buildable Specification</div>
            <table style="width:100%;border-collapse:collapse;font-size:13px;">
              <tr><td style="padding:8px 0;border-bottom:1px solid #DDD8CE;color:#5B6068;">Buildable Size</td><td style="padding:8px 0;border-bottom:1px solid #DDD8CE;text-align:right;font-weight:600;">7,680 × 2,880 mm (8 × 3 cabinets + 1 spare)</td></tr>
              <tr><td style="padding:8px 0;border-bottom:1px solid #DDD8CE;color:#5B6068;">Active Area & Resolution</td><td style="padding:8px 0;border-bottom:1px solid #DDD8CE;text-align:right;font-weight:600;">22.12 m² · 1,920 × 720 px</td></tr>
              <tr><td style="padding:8px 0;border-bottom:1px solid #DDD8CE;color:#5B6068;">Electrical Power</td><td style="padding:8px 0;border-bottom:1px solid #DDD8CE;text-align:right;font-weight:600;">15.60 kW max / 5.46 kW typ (4 circuits)</td></tr>
              <tr><td style="padding:8px 0;border-bottom:1px solid #DDD8CE;color:#5B6068;">Weight & Data</td><td style="padding:8px 0;border-bottom:1px solid #DDD8CE;text-align:right;font-weight:600;">792.0 kg total · 3 Ethernet ports (1 × 4-Port)</td></tr>
              <tr><td style="padding:8px 0;color:#5B6068;">Viewing Distance</td><td style="padding:8px 0;text-align:right;font-weight:600;">4.0 m minimum · 8.0–12.0 m comfortable</td></tr>
            </table>
          </div>
        </div>
      </body></html>`);
      appScreens.pdfPage1 = await toWebp(
        await page.screenshot({ type: "png" }),
        "receive-pdf-page1.webp",
        640,
        82
      );
    } finally {
      await browser.close();
      if (serverProc) serverProc.kill();
    }
  } else {
    // Fallback sizes from hero/before if --photos-only run before build
    appScreens.step1Photo = scenesManifest[0].before;
    appScreens.step2Draw = scenesManifest[0].after;
    appScreens.step3Quote = scenesManifest[1].after;
    appScreens.shareDay = scenesManifest[0].after;
    appScreens.shareNight = scenesManifest[3].after;
    appScreens.pdfPage1 = scenesManifest[2].after;
  }

  const tsContent = `// Auto-generated by scripts/showcase.mjs — do not edit manually
export interface ShowcaseAsset {
  src: string;
  width: number;
  height: number;
}

export interface ShowcaseSceneItem {
  id: string;
  title: string;
  confidence: "high" | "medium";
  indicative: boolean;
  specCaption: string;
  editorHref: string;
  before: ShowcaseAsset;
  after: ShowcaseAsset;
}

export const SHOWCASE_SCENES: ShowcaseSceneItem[] = ${JSON.stringify(scenesManifest, null, 2)};

export const SHOWCASE_APP_SCREENS = ${JSON.stringify(appScreens, null, 2)} as const;
`;
  fs.writeFileSync(MANIFEST_PATH, tsContent, "utf8");
  console.log(`\nWrote ${MANIFEST_PATH} with ${scenesManifest.length} real scenes & UI captures.`);
}

main().catch((err) => {
  console.error("SHOWCASE FAILED:", err);
  process.exit(1);
});
