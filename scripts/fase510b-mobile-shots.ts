import { createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3010";
const OWNER_ID = "cmsnergcy0000ih04f3fl6ljp";
const OUT = "/tmp/fase510b-preview/mobile";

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

function cookie(): string {
  const secret = process.env.AUTH_SECRET ?? "dev-auth-secret-change-me";
  const body = Buffer.from(JSON.stringify({ userId: OWNER_ID, nonce: randomBytes(8).toString("hex") }), "utf8").toString("base64url");
  return `${body}.${createHmac("sha256", secret).update(body).digest("hex")}`;
}

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const viewports = [
    { name: "360", width: 360, height: 640 },
    { name: "390", width: 390, height: 844 },
    { name: "430", width: 430, height: 932 },
    { name: "desktop", width: 1280, height: 800 },
  ];
  const pages = [
    { name: "home", path: "/studio/app" },
    { name: "presets", path: "/studio/app/presets?group=all" },
    { name: "proposal", path: "/studio/app/proposal" },
  ];
  const notes: Array<Record<string, unknown>> = [];
  for (const viewport of viewports) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    await context.addCookies([{ name: "studio_session", value: cookie(), url: BASE }]);
    const page = await context.newPage();
    for (const target of pages) {
      await page.goto(`${BASE}${target.path}`, { waitUntil: "domcontentloaded", timeout: 20000 });
      await page.waitForTimeout(700);
      const file = `${OUT}/${viewport.name}-${target.name}.png`;
      await page.screenshot({ path: file, fullPage: false });
      const text = await page.locator("body").innerText();
      notes.push({
        viewport: viewport.name,
        page: target.name,
        url: page.url(),
        savedBanner: /Bewaard/.test(text),
        hasChat: /Wat wil je maken|Pas één ding aan|Studio/.test(text),
        overflow: await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2),
      });
    }
    await context.close();
  }
  await browser.close();
  console.log(JSON.stringify(notes, null, 2));
}

void main();
