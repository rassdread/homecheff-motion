/**
 * Repair only Rasta E lines that failed pre-lipsync pronunciation QC.
 * Does not retry a successful repair file.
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
const MODEL_ID = "eleven_v4";
const BUDGET_USD = 2;
const RATE = 0.08 / 1000;
const dir = resolve(root, ".local-media/fase515/episode-e");
const ledgerPath = resolve(root, ".local-media/fase515/ledger.json");

const JOBS = [
  {
    id: "ep1-opening-r3",
    replaceId: "ep1-opening",
    storedText: "Kijk brother, alles zelf gekweekt! Helemaal biologisch. Kan dit ook op HomeCheff?",
    generationText: "[playful] Kijk brother, alles zelf gekweekt! Helemaal biologisch. Kán dit ook op HomeCheff?",
    stability: 0.3,
  },
] as const;

type LedgerJob = {
  id: string;
  text: string;
  storedText?: string;
  voiceId: string;
  modelId: string;
  characters: number;
  usd: number;
  file: string;
  requestId: string | null;
  createdAt: string;
  textCharacters?: number;
  headerCredits?: number;
  conservativeUsd?: number;
  variant?: string;
};

type Ledger = {
  budgetUsd: number;
  spentUsd: number;
  jobs: LedgerJob[];
  conservativeSpentUsd?: number;
};

async function main() {
  mkdirSync(dir, { recursive: true });
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) throw new Error("ELEVENLABS_API_KEY missing");
  const ledger = JSON.parse(readFileSync(ledgerPath, "utf8")) as Ledger;
  const results = [];

  for (const job of JOBS) {
    const file = resolve(dir, `${job.replaceId}.mp3`);
    const repairFile = resolve(dir, `${job.id}.mp3`);
    const existing = ledger.jobs.find((row) => row.id === job.id);
    if (existsSync(repairFile) && existing) {
      writeFileSync(file, readFileSync(repairFile));
      results.push({ id: job.id, called: false, file: repairFile });
      continue;
    }
    const spent = ledger.jobs.reduce((sum, row) => sum + (row.conservativeUsd ?? row.usd), 0);
    const estimate = Math.round(job.generationText.length * RATE * 1_000_000) / 1_000_000;
    if (spent + estimate > BUDGET_USD) throw new Error("BUDGET_EXCEEDED");

    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({
        text: job.generationText,
        model_id: MODEL_ID,
        language_code: "nl",
        voice_settings: { stability: job.stability, similarity_boost: 0.78 },
      }),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`${job.id} HTTP ${response.status} ${detail.slice(0, 240)}`);
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length < 1000) throw new Error(`${job.id} EMPTY_AUDIO`);
    writeFileSync(repairFile, bytes);
    writeFileSync(file, bytes);
    const headerCredits = Number(response.headers.get("character-cost") ?? job.generationText.length);
    const conservativeUsd = Math.round(job.generationText.length * RATE * 1_000_000) / 1_000_000;
    const usd = Math.round(headerCredits * RATE * 1_000_000) / 1_000_000;
    ledger.jobs.push({
      id: job.id,
      text: job.generationText,
      storedText: job.storedText,
      voiceId: VOICE_ID,
      modelId: MODEL_ID,
      characters: headerCredits,
      usd,
      file: repairFile,
      requestId: response.headers.get("request-id"),
      createdAt: new Date().toISOString(),
      textCharacters: job.generationText.length,
      headerCredits,
      conservativeUsd,
      variant: "E-episode-repair",
    });
    ledger.spentUsd = Math.round(ledger.jobs.reduce((sum, row) => sum + row.usd, 0) * 1_000_000) / 1_000_000;
    ledger.conservativeSpentUsd = Math.round(ledger.jobs.reduce((sum, row) => sum + (row.conservativeUsd ?? row.usd), 0) * 1_000_000) / 1_000_000;
    writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));
    results.push({ id: job.id, called: true, conservativeUsd, requestId: response.headers.get("request-id") });
  }

  console.log(JSON.stringify({ results, conservativeSpentUsd: ledger.conservativeSpentUsd }, null, 2));
}

void main();
