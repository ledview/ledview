import path from "path";
import puppeteer from "puppeteer-core";

const artifactDir = "C:\\Users\\kanap\\.gemini\\antigravity\\brain\\488f2134-43c8-479a-b88c-7e9b50b52682";
const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

async function run() {
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: "new",
    args: ["--no-sandbox", "--disable-gpu", "--window-size=1440,900"],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1.5 });
    const consoleErrors = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    // 1. Landing Page
    await page.goto("http://localhost:3000/", { waitUntil: "domcontentloaded" });
    await new Promise((r) => setTimeout(r, 800));
    await page.screenshot({ path: path.join(artifactDir, "v15_1_landing.png") });
    console.log("Captured v15_1_landing.png");

    // 2. Editor with sample photo + curved stage
    await page.goto("http://localhost:3000/editor?sample=auditorium&model=curved_stage", {
      waitUntil: "domcontentloaded",
    });
    await new Promise((r) => setTimeout(r, 1500));
    await page.screenshot({ path: path.join(artifactDir, "v15_2_editor_buildsheet.png") });
    console.log("Captured v15_2_editor_buildsheet.png");

    // 3. Test Share Link creation
    const shareUrl = await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll("button")).find(
        (b) => b.textContent && b.textContent.trim() === "Share"
      );
      if (btn) btn.click();
      return new Promise((resolve) => {
        setTimeout(() => {
          const link = Array.from(document.querySelectorAll("a")).find((a) =>
            a.href.includes("/share?id=")
          );
          resolve(link ? link.href : null);
        }, 400);
      });
    });
    console.log("Generated Share URL:", shareUrl);

    if (shareUrl) {
      await page.goto(shareUrl, { waitUntil: "domcontentloaded" });
      await new Promise((r) => setTimeout(r, 800));
      await page.screenshot({ path: path.join(artifactDir, "v15_3_share_view.png") });
      console.log("Captured v15_3_share_view.png");
    }

    console.log("Page runtime errors:", consoleErrors.length);
    if (consoleErrors.length > 0) {
      console.error(consoleErrors);
    }
  } finally {
    await browser.close();
  }
}

run().catch(console.error);
