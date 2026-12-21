import { studioPresetCards } from "../src/lib/studio-preset-catalog";

async function check(url: string): Promise<number> {
  const response = await fetch(url, { redirect: "manual" });
  return response.status;
}

async function main() {
  const cards = studioPresetCards();
  const rows = [];
  for (const card of cards) {
    const href = card.href.startsWith("http") ? card.href : `http://127.0.0.1:3010${card.href}`;
    const status = await check(href);
    rows.push({
      id: card.id,
      href: card.href,
      status,
      requiredUploads: card.requiredUploads.length,
      optionalUploads: card.optionalUploads.length,
      startsPaidRender: card.startsPaidRender,
      openOk: status === 200 || status === 307 || status === 302,
    });
  }
  const failed = rows.filter((row) => !row.openOk);
  console.log(JSON.stringify({ total: rows.length, failed: failed.length, rows }, null, 2));
}

void main();
