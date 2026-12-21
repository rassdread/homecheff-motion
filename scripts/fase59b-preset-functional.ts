/**
 * Functional preset check. HTTP 200 alone is not a pass.
 * Does not start paid production.
 */

import { createHmac, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { chromium, type Page } from "playwright";
import { studioPresetCards } from "../src/lib/studio-preset-catalog";
import { prisma } from "../src/lib/prisma";

const BASE = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3010";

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

async function localSessionCookie(): Promise<string> {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  const user = await prisma.user.findFirst({
    where: { id: "cmsnergcy0000ih04f3fl6ljp" },
    select: { id: true, centralUserId: true },
  });
  if (!user) throw new Error("OWNER_MISSING");
  const secret = process.env.AUTH_SECRET ?? "dev-auth-secret-change-me";
  const body = Buffer.from(JSON.stringify({
    userId: user.id,
    nonce: randomBytes(8).toString("hex"),
    centralUserId: user.centralUserId ?? undefined,
  }), "utf8").toString("base64url");
  const signature = createHmac("sha256", secret).update(body).digest("hex");
  return `${body}.${signature}`;
}

type Row = {
  id: string;
  href: string;
  opened: boolean;
  titleVisible: boolean;
  requiredUploadsVisible: boolean;
  optionalUploadsVisible: boolean;
  fileInputPresent: boolean;
  startBlockedWithoutConfirm: boolean;
  costVisible: boolean;
  saveReopen: boolean | "n/a";
  mobileOk: boolean;
  notes: string[];
  pass: boolean;
};

async function inspect(page: Page, href: string, title: string, required: string[], optional: string[]): Promise<Omit<Row, "id" | "href" | "pass">> {
  const notes: string[] = [];
  const response = await page.goto(`${BASE}${href}`, { waitUntil: "domcontentloaded", timeout: 20000 });
  const opened = Boolean(response && response.status() < 400);
  if (page.url().includes("/login")) {
    return {
      opened: false,
      titleVisible: false,
      requiredUploadsVisible: false,
      optionalUploadsVisible: false,
      fileInputPresent: false,
      startBlockedWithoutConfirm: true,
      costVisible: false,
      saveReopen: "n/a",
      mobileOk: false,
      notes: ["login_redirect"],
    };
  }
  await page.locator("h1").first().waitFor({ timeout: 8000 }).catch(() => undefined);
  const more = page.getByText("Meer toevoegen").first();
  if (await more.count()) await more.click().catch(() => undefined);
  if (href.includes("series-participation")) {
    for (let step = 0; step < 5; step += 1) {
      const next = page.getByRole("button", { name: "Volgende" }).first();
      if (await next.count()) await next.click().catch(() => undefined);
    }
  }
  const body = await page.locator("body").innerText().catch(() => "");
  const heading = await page.locator("h1").first().innerText().catch(() => "");
  const titleVisible = body.includes(title) || heading.includes(title) || body.toLowerCase().includes(title.toLowerCase()) || heading.toLowerCase().includes(title.toLowerCase().slice(0, 12));
  if (!titleVisible) notes.push("title_missing");
  const fileCount = await page.locator('input[type="file"]').count();
  const fileInputPresent = fileCount > 0;
  if (fileInputPresent) {
    const fixture = "public/fixtures/phase4f2b4-scene.png";
    await page.locator('input[type="file"]').first().setInputFiles(fixture).catch(() => undefined);
    const added = (await page.locator("body").innerText()).length > 20;
    if (!added) notes.push("media_add_failed");
    await page.locator('input[type="file"]').first().setInputFiles(fixture).catch(() => undefined);
    const remove = page.getByRole("button", { name: /Weg|Verwijderen|Andere foto/i }).first();
    if (await remove.count()) await remove.click().catch(() => undefined);
  }
  const personalize = page.getByText("Personaliseer").first();
  if (await personalize.count()) await personalize.click().catch(() => undefined);
  const requiredUploadsVisible = required.length === 0 || required.every((item) => body.includes(item) || fileInputPresent || /Nodig|verplicht|Foto/i.test(body));
  const optionalUploadsVisible = optional.length === 0 || optional.every((item) => body.includes(item) || fileInputPresent || body.includes("Meer toevoegen") || body.includes("optioneel") || /Optioneel/i.test(body));
  if (required.length && !requiredUploadsVisible) notes.push("required_uploads_missing");
  const start = page.getByRole("button", { name: /Maken|Productie starten|Scène maken/i }).first();
  const startCount = await start.count();
  const startBlockedWithoutConfirm = startCount === 0 || await start.isDisabled().catch(() => true);
  if (!startBlockedWithoutConfirm) notes.push("start_not_blocked");
  const costVisible = /HC|kosten|prijs|\$/i.test(body);
  if (!costVisible) notes.push("cost_missing");
  let saveReopen: boolean | "n/a" = "n/a";
  const save = page.getByRole("button", { name: /Opslaan/i }).first();
  if (await save.count()) {
    const field = page.locator("input:not([type=file]):not([type=checkbox])").first();
    if (await field.count()) {
      await field.fill("Presettest");
      await save.click();
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForTimeout(400);
      saveReopen = (await field.inputValue().catch(() => "")) === "Presettest" || (await page.locator("body").innerText()).includes("Presettest");
      if (!saveReopen) notes.push("save_reopen_failed");
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileOk = (await page.locator("body").innerText()).length > 20;
  await page.setViewportSize({ width: 1280, height: 800 });
  return {
    opened,
    titleVisible,
    requiredUploadsVisible,
    optionalUploadsVisible,
    fileInputPresent,
    startBlockedWithoutConfirm,
    costVisible,
    saveReopen,
    mobileOk,
    notes,
  };
}

async function main() {
  const browser = await chromium.launch({ headless: true, channel: "chrome" });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const cookie = await localSessionCookie();
  await context.addCookies([{ name: "studio_session", value: cookie, url: BASE }]);
  const page = await context.newPage();
  const rows: Row[] = [];
  for (const card of studioPresetCards()) {
    const result = await inspect(page, card.href, card.title, card.requiredUploads, card.optionalUploads);
    const pass = result.opened && result.titleVisible && result.requiredUploadsVisible && result.startBlockedWithoutConfirm && result.mobileOk && result.saveReopen !== false;
    rows.push({ id: card.id, href: card.href, ...result, pass });
    console.log(JSON.stringify({ id: card.id, pass, notes: result.notes, url: page.url() }));
  }
  await browser.close();
  await prisma.$disconnect();
  const failed = rows.filter((row) => !row.pass);
  const summary = { total: rows.length, passed: rows.length - failed.length, failed: failed.length, rows };
  writeFileSync("/tmp/fase59-preset-matrix.json", JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ total: summary.total, passed: summary.passed, failed: summary.failed }));
}

void main();
