import { createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const BASE = "http://127.0.0.1:3010";
const OWNER_ID = "cmsnergcy0000ih04f3fl6ljp";
const TOKEN = "cmsnergcy0000ih04f3fl6ljp.cmxuxj6n50001dhoi31whf53v.preproduction.11.5fc6e748211d00db.a9ee9f8ce4f5f29ee1770912";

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
  mkdirSync("/tmp/fase510b-preview/review", { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addCookies([{ name: "studio_session", value: cookie(), url: BASE }]);
  const page = await context.newPage();
  await page.goto(`${BASE}/studio/app/projects/cmxuxj6n50001dhoi31whf53v/review?stage=preproduction&token=${TOKEN}&version=11`, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(1500);
  const text = await page.locator("body").innerText();
  await page.screenshot({ path: "/tmp/fase510b-preview/review/v11-review.png", fullPage: true });
  const video = page.locator("video").first();
  let playback = "NO_VIDEO";
  if (await video.count()) {
    await video.evaluate((node: HTMLVideoElement) => { node.muted = true; return node.play(); });
    await page.waitForTimeout(1200);
    playback = await video.evaluate((node: HTMLVideoElement) => `${node.paused ? "paused" : "playing"} ${node.currentTime.toFixed(2)} ${node.duration.toFixed(2)}`);
    await video.evaluate((node: HTMLVideoElement) => node.pause());
  }
  console.log(JSON.stringify({
    url: page.url(),
    hasV11: /versie 11|Versie 11|v11/i.test(text),
    hasCompare: /Vergelijking|vorige versie/i.test(text),
    hasApprove: /goedkeur/i.test(text),
    playback,
    snippet: text.slice(0, 1200),
  }, null, 2));
  await browser.close();
}

void main();
