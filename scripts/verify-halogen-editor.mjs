import path from "path";
import puppeteer from "puppeteer-core";

const artifactDir = "C:\\Users\\kanap\\.gemini\\antigravity\\brain\\488f2134-43c8-479a-b88c-7e9b50b52682";
const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

console.log("Verifying Halogen Transformed LedView Editor...");

async function verify() {
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: "new",
    args: ["--no-sandbox", "--disable-gpu", "--window-size=1600,1000"]
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1.5 });

    console.log("Navigating to http://localhost:3000/editor?model=curved_stage...");
    await page.goto("http://localhost:3000/editor?model=curved_stage", { waitUntil: "domcontentloaded" });

    await new Promise(r => setTimeout(r, 1500));

    // 1. Capture initial Halogen editor view with Curved Stage
    const shot1 = path.join(artifactDir, "halogen_editor_1_curved_stage.png");
    await page.screenshot({ path: shot1 });
    console.log("Saved screenshot 1:", shot1);

    // 2. Click a shelf button (e.g. 360 Column Wrap)
    console.log("Testing Model Shelf interaction: switching to Column Wrap...");
    const shelfButtons = await page.$$("button[title*='Column']");
    if (shelfButtons.length > 0) {
      await shelfButtons[0].click();
      await new Promise(r => setTimeout(r, 500));
    }

    const shot2 = path.join(artifactDir, "halogen_editor_2_column_wrap.png");
    await page.screenshot({ path: shot2 });
    console.log("Saved screenshot 2:", shot2);

    // 3. Test changing to 90° Corner
    console.log("Testing Model Shelf interaction: switching to 90° Corner...");
    const cornerButtons = await page.$$("button[title*='Corner']");
    if (cornerButtons.length > 0) {
      await cornerButtons[0].click();
      await new Promise(r => setTimeout(r, 500));
    }

    const shot3 = path.join(artifactDir, "halogen_editor_3_corner_90.png");
    await page.screenshot({ path: shot3 });
    console.log("Saved screenshot 3:", shot3);

    // 4. Test Copy BOM button via standard DOM text lookup
    const copyClicked = await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll("button")).find(b =>
        b.textContent && b.textContent.includes("Copy BOM")
      );
      if (btn) {
        btn.click();
        return true;
      }
      return false;
    });
    console.log("Copy BOM clicked:", copyClicked);
    await new Promise(r => setTimeout(r, 300));

    console.log("Halogen Editor Verification Complete!");
  } finally {
    await browser.close();
  }
}

verify().catch(console.error);
