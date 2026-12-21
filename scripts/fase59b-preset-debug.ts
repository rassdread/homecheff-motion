import { chromium } from "playwright";

async function main() {
  const browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage();
  for (const href of [
    "http://127.0.0.1:3010/studio/creative?preset=goal_celebration&group=sport",
    "http://127.0.0.1:3010/studio/app/templates/business-product-ad",
  ]) {
    const response = await page.goto(href, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(2500);
    const body = await page.locator("body").innerText().catch(() => "");
    console.log(JSON.stringify({
      href,
      status: response?.status() ?? null,
      url: page.url(),
      h1: await page.locator("h1").first().innerText().catch(() => ""),
      files: await page.locator('input[type="file"]').count(),
      body: body.slice(0, 400),
    }));
  }
  await browser.close();
}

void main();
