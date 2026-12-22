/**
 * FASE 5.47: generate only the missing Emma commercial lines.
 * Hard cap $0.10. No HC debit. No retry after a successful write.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

function loadEnv(file: string) {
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

const root = resolve(import.meta.dirname, "..");
loadEnv(resolve(root, ".env"));
loadEnv(resolve(root, ".env.local"));

const VOICE_ID = "9HBoEQ8LqyvVZFYDodnr";
const MODEL_ID = "eleven_v4";
const BUDGET_USD = 0.1;
const RATE = 0.08 / 1000;
const dir = resolve(root, ".local-media/fase547/audio");
const ledgerPath = resolve(dir, "ledger.json");

const JOBS = [
  { id: "ep1-product", text: "Zelf iets gekweekt? Verkoop het gewoon op HomeCheff!" },
  { id: "studio", text: "En deze video? Die maak je zelf met HomeCheff Studio." },
  { id: "ep2-product", text: "Ook zo’n handgemaakt boompje? Bestel ’m gewoon op HomeCheff!" },
  { id: "ep3-marketplace", text: "Zelf gekookt, gemaakt of gekweekt? Ontdek en verkoop op HomeCheff!" },
];

type LedgerJob = {
  id: string;
  text: string;
  voiceId: string;
  modelId: string;
  characters: number;
  usd: number;
  file: string;
  requestId: string | null;
  createdAt: string;
  headerCredits: number;
  conservativeUsd: number;
};

type Ledger = { budgetUsd: number; spentUsd: number; conservativeSpentUsd: number; jobs: LedgerJob[] };

function readLedger(): Ledger {
  if (!existsSync(ledgerPath)) return { budgetUsd: BUDGET_USD, spentUsd: 0, conservativeSpentUsd: 0, jobs: [] };
  return JSON.parse(readFileSync(ledgerPath, "utf8")) as Ledger;
}

async function main() {
  mkdirSync(dir, { recursive: true });
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) throw new Error("ELEVENLABS_API_KEY missing");
  const planned = JOBS.reduce((sum, job) => sum + job.text.length, 0);
  const plannedUsd = Math.round(planned * RATE * 1_000_000) / 1_000_000;
  if (plannedUsd > BUDGET_USD) throw new Error(`PLANNED_OVER_BUDGET ${plannedUsd}`);
  const ledger = readLedger();
  const results = [];

  for (const job of JOBS) {
    const file = resolve(dir, `${job.id}.mp3`);
    const existing = ledger.jobs.find((row) => row.id === job.id);
    if (existsSync(file) && existing) {
      results.push({ id: job.id, called: false, file, usd: existing.conservativeUsd });
      continue;
    }
    const spent = ledger.jobs.reduce((sum, row) => sum + row.conservativeUsd, 0);
    const estimate = Math.round(job.text.length * RATE * 1_000_000) / 1_000_000;
    if (spent + estimate > BUDGET_USD) throw new Error("BUDGET_EXCEEDED");

    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({
        text: job.text,
        model_id: MODEL_ID,
        language_code: "nl",
        voice_settings: {
          stability: 0.55,
          similarity_boost: 0.8,
          style: 0.32,
          use_speaker_boost: true,
          speed: 0.99,
        },
      }),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`${job.id} HTTP ${response.status} ${detail.slice(0, 240)}`);
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length < 1000) throw new Error(`${job.id} EMPTY_AUDIO`);
    writeFileSync(file, bytes);
    const headerCredits = Number(response.headers.get("character-cost") ?? job.text.length);
    const conservativeUsd = Math.round(job.text.length * RATE * 1_000_000) / 1_000_000;
    const usd = Math.round(headerCredits * RATE * 1_000_000) / 1_000_000;
    ledger.jobs.push({
      id: job.id,
      text: job.text,
      voiceId: VOICE_ID,
      modelId: MODEL_ID,
      characters: headerCredits,
      usd,
      file,
      requestId: response.headers.get("request-id"),
      createdAt: new Date().toISOString(),
      headerCredits,
      conservativeUsd,
    });
    ledger.spentUsd = Math.round(ledger.jobs.reduce((sum, row) => sum + row.usd, 0) * 1_000_000) / 1_000_000;
    ledger.conservativeSpentUsd = Math.round(ledger.jobs.reduce((sum, row) => sum + row.conservativeUsd, 0) * 1_000_000) / 1_000_000;
    writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));
    results.push({
      id: job.id,
      called: true,
      file,
      characters: job.text.length,
      headerCredits,
      conservativeUsd,
      usd,
      bytes: bytes.length,
      requestId: response.headers.get("request-id"),
    });
  }

  console.log(JSON.stringify({
    voiceId: VOICE_ID,
    modelId: MODEL_ID,
    plannedCharacters: planned,
    plannedUsd,
    results,
    conservativeSpentUsd: ledger.conservativeSpentUsd,
    headerSpentUsd: ledger.spentUsd,
    remainingUsd: Math.round((BUDGET_USD - ledger.conservativeSpentUsd) * 1_000_000) / 1_000_000,
  }, null, 2));
}

void main();
