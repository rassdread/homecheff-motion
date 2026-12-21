/**
 * FASE 5.15B: two Dutch Denzel trial lines.
 * Existing files are reused. No automatic retry after a successful write.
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

const VOICE_ID = "dhwafD61uVd8h85wAZSE";
const MODEL_ID = "eleven_multilingual_v2";
const BUDGET_USD = 2;
const RATE = 0.08 / 1000;
const dir = resolve(root, ".local-media/fase515");
const ledgerPath = resolve(dir, "ledger.json");

const LINES = [
  { id: "trial-kerstballen", text: "M’n kerstballen, man." },
  { id: "trial-twintig", text: "Gisteren hingen er nog twintig." },
] as const;

type Ledger = {
  budgetUsd: number;
  spentUsd: number;
  jobs: Array<{
    id: string;
    text: string;
    voiceId: string;
    modelId: string;
    characters: number;
    usd: number;
    file: string;
    requestId: string | null;
    createdAt: string;
  }>;
};

function readLedger(): Ledger {
  if (!existsSync(ledgerPath)) return { budgetUsd: BUDGET_USD, spentUsd: 0, jobs: [] };
  return JSON.parse(readFileSync(ledgerPath, "utf8")) as Ledger;
}

async function main() {
  mkdirSync(dir, { recursive: true });
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) throw new Error("ELEVENLABS_API_KEY missing");
  const ledger = readLedger();
  const results = [];

  for (const line of LINES) {
    const file = resolve(dir, `${line.id}.mp3`);
    const existing = ledger.jobs.find((job) => job.id === line.id);
    if (existsSync(file) && existing) {
      results.push({ id: line.id, called: false, file, usd: existing.usd });
      continue;
    }
    const estimate = Math.round(line.text.length * RATE * 1_000_000) / 1_000_000;
    if (ledger.spentUsd + estimate > BUDGET_USD) throw new Error("BUDGET_EXCEEDED");

    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({
        text: line.text,
        model_id: MODEL_ID,
        language_code: "nl",
        voice_settings: { stability: 0.42, similarity_boost: 0.82, style: 0.45, use_speaker_boost: true },
      }),
    });
    if (!response.ok) throw new Error(`${line.id} HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length < 1000) throw new Error(`${line.id} EMPTY_AUDIO`);
    writeFileSync(file, bytes);
    const characters = Number(response.headers.get("character-cost") ?? line.text.length);
    const usd = Math.round(characters * RATE * 1_000_000) / 1_000_000;
    ledger.jobs.push({
      id: line.id,
      text: line.text,
      voiceId: VOICE_ID,
      modelId: MODEL_ID,
      characters,
      usd,
      file,
      requestId: response.headers.get("request-id"),
      createdAt: new Date().toISOString(),
    });
    ledger.spentUsd = Math.round(ledger.jobs.reduce((sum, job) => sum + job.usd, 0) * 1_000_000) / 1_000_000;
    writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));
    results.push({ id: line.id, called: true, file, characters, usd, bytes: bytes.length });
  }

  console.log(JSON.stringify({ results, spentUsd: ledger.spentUsd, remainingUsd: Math.round((BUDGET_USD - ledger.spentUsd) * 1_000_000) / 1_000_000 }, null, 2));
}

void main();
