import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { studioPresetCards } from "../src/lib/studio-preset-catalog";

const BASE = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3010";
const IDS = ["business-product-ad", "business-location", "product_unboxing", "mascot_introduction", "brand_reveal", "business-series-guest"];

function loadEnvFile(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[key]) process.env[key] = value;
  }
}

async function main() {
  loadEnvFile(".env");
  const secret = process.env.AUTH_SECRET ?? "dev-auth-secret-change-me";
  const body = Buffer.from(JSON.stringify({ userId: "cmsnergcy0000ih04f3fl6ljp", nonce: randomBytes(8).toString("hex") }), "utf8").toString("base64url");
  const cookie = `${body}.${createHmac("sha256", secret).update(body).digest("hex")}`;
  const browser = await chromium.launch({ headless: true, channel: "chrome" });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addCookies([{ name: "studio_session", value: cookie, url: BASE }]);
  const page = await context.newPage();
  const rows = [];
  for (const id of IDS) {
    const card = studioPresetCards().find((item) => item.id === id)!;
    await page.goto(`${BASE}${card.href}`, { waitUntil: "domcontentloaded", timeout: 20000 });
    await page.locator("h1").first().waitFor({ timeout: 8000 }).catch(() => undefined);
    if (id === "business-series-guest") {
      for (let step = 0; step < 5; step += 1) await page.getByRole("button", { name: "Volgende" }).click().catch(() => undefined);
    }
    const more = page.getByText("Meer toevoegen").first();
    if (await more.count()) await more.click().catch(() => undefined);
    const fileCount = await page.locator('input[type="file"]').count();
    const textCount = await page.locator('input:not([type=file]):not([type=checkbox])').count();
    let saveReopen: boolean | "n/a" = "n/a";
    const save = page.getByRole("button", { name: /Opslaan/i }).first();
    if (await save.count()) {
      const field = page.locator("input:not([type=file]):not([type=checkbox])").first();
      await field.fill("Presettest");
      await save.click();
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);
      saveReopen = (await field.inputValue().catch(() => "")) === "Presettest";
    }
    rows.push({ id, fileCount, textCount, saveReopen, url: page.url() });
    console.log(JSON.stringify(rows.at(-1)));
  }
  await browser.close();
  writeFileSync("/tmp/fase59-preset-retest.json", JSON.stringify(rows, null, 2));
}

void main();
