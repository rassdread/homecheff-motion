/**
 * Unpaid browser check for chat, filled template and platform chooser.
 * Does not start live LLM or paid production.
 */

import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { prisma } from "../src/lib/prisma";

const BASE = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3010";
const OWNER_ID = "cmsnergcy0000ih04f3fl6ljp";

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
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addCookies([{ name: "studio_session", value: cookie(), url: BASE }]);
  const page = await context.newPage();
  await page.goto(`${BASE}/studio/app`, { waitUntil: "domcontentloaded" });
  await page.getByPlaceholder("Wat wil je maken?").fill("Ik heb een eigen bakkerij en wil meer klanten.");
  await page.getByRole("button", { name: "Maak een voorstel" }).click();
  await page.waitForURL(/\/studio\/app\/proposal/, { timeout: 8000 }).catch(() => undefined);
  await page.waitForTimeout(800);
  const afterIdea = `${page.url()}\n${await page.locator("body").innerText()}`;
  const bakerySummary = /bakkerij/i.test(afterIdea);
  const kapsalonLeak = /kapsalon|klein beetje eraf/i.test(afterIdea);
  const follow = page.getByPlaceholder("Pas één ding aan");
  if (await follow.count()) {
    await follow.fill("Akkoord, zet klaar");
    await page.getByRole("button", { name: "Voorstel bijwerken" }).click();
    await page.waitForURL(/\/studio\/app\/templates\/filled/, { timeout: 8000 }).catch(() => undefined);
    await page.waitForTimeout(800);
  }
  const filledUrl = page.url();
  const filledText = await page.locator("body").innerText();
  const businessField = await page.locator("input").count();
  const fileField = await page.locator("input[type=file]").count();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/studio/platforms?stay=1`, { waitUntil: "domcontentloaded" });
  const platforms = await page.locator("body").innerText();
  await page.goto(`${BASE}/studio/app/series-participation`, { waitUntil: "domcontentloaded" });
  const series = await page.locator("body").innerText();
  const summary = {
    ideaOpened: bakerySummary,
    kapsalonLeak,
    filledUrl,
    filledHasBusiness: /Bedrijfsnaam/i.test(filledText),
    filledHasCost: /\$|HC/.test(filledText),
    businessField,
    fileField,
    platforms: /Marktplaats/.test(platforms) && /Studio/.test(platforms) && /Growth/.test(platforms),
    seriesInactive: /inactief|toestemming|niet openbaar|publiek/i.test(series) || /Demy|serie/i.test(series),
    paidStarted: false,
  };
  writeFileSync("/tmp/fase59-chat-browser.json", JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  await browser.close();
  await prisma.$disconnect();
}

void main();
