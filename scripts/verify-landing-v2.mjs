import path from "path";
import puppeteer from "puppeteer-core";

const artifactDir = "C:\\Users\\kanap\\.gemini\\antigravity\\brain\\488f2134-43c8-479a-b88c-7e9b50b52682";

console.log("Verifying LedView Rebranded & Smoothed Landing Page...");

const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

async function verify() {
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: "new",
    args: ["--no-sandbox", "--disable-gpu", "--window-size=1440,900"]
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1.5 });

  // Override reduced motion so animations play
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);

  console.log("Navigating to http://localhost:3000...");
  await page.goto("http://localhost:3000", { waitUntil: "domcontentloaded" });

  // 1. Capture loader screen
  await page.waitForSelector(".loader-title", { timeout: 8000 });
  const loaderText = await page.$eval(".loader-title", el => el.textContent.trim());
  console.log("Loader Title verified:", loaderText);

  await new Promise(r => setTimeout(r, 800)); // wait for counter to tick
  const shotLoader = path.join(artifactDir, "ledview_v2_1_loader.png");
  await page.screenshot({ path: shotLoader });
  console.log("Saved loader screenshot:", shotLoader);

  // 2. Click "Enter with sound"
  await page.waitForSelector(".loader-actions button", { timeout: 8000 });
  const enterButtons = await page.$$(".loader-actions button");
  if (enterButtons.length > 0) {
    console.log("Clicking 'Enter with sound'...");
    await enterButtons[0].click();
  }

  // 3. Wait for curtain animation and main strip to settle
  await new Promise(r => setTimeout(r, 1400));
  const shotStrip = path.join(artifactDir, "ledview_v2_2_strip.png");
  await page.screenshot({ path: shotStrip });
  console.log("Saved active strip screenshot:", shotStrip);

  // 4. Hover over tile 2 (360 Column Wrap) or tile 3 (90 Corner)
  console.log("Hovering over showcase tile to test staircase drop and lemon pill...");
  await page.mouse.move(580, 260);
  await new Promise(r => setTimeout(r, 600));

  const shotHover = path.join(artifactDir, "ledview_v2_3_hover.png");
  await page.screenshot({ path: shotHover });
  console.log("Saved hovered tile screenshot:", shotHover);

  // 5. Test clicking "Open in Studio" pill
  console.log("Testing click on 'Open in Studio' pill...");
  const pill = await page.$(".view-pill");
  if (pill) {
    await pill.click();
    await new Promise(r => setTimeout(r, 1200));
    console.log("Current URL after click:", page.url());
  }

  const shotEditor = path.join(artifactDir, "ledview_v2_4_editor_preset.png");
  await page.screenshot({ path: shotEditor });
  console.log("Saved editor navigation screenshot:", shotEditor);

  await browser.close();
  console.log("Verification completed successfully!");
}

verify().catch(console.error);
