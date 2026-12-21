/**
 * FASE 5.15B: expressive Denzel variants D/E/F.
 * Reuses existing files. No automatic retry after a successful write.
 * Extra trial budget is capped at $0.05 on top of the earlier A takes.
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
const EXTRA_BUDGET_USD = 0.05;
const RATE = 0.08 / 1000;
const dir = resolve(root, ".local-media/fase515/variants");
const ledgerPath = resolve(root, ".local-media/fase515/ledger.json");

const JOBS = [
  {
    id: "D-kerstballen",
    variant: "D",
    storedText: "M’n kerstballen, man.",
    generationText: "[relaxed, playful] M’n kerstballen, maan.",
    stability: 0.34,
  },
  {
    id: "D-twintig",
    variant: "D",
    storedText: "Gisteren hingen er nog twintig.",
    generationText: "[relaxed] Gisteren hingen er nog… twintig.",
    stability: 0.34,
  },
  {
    id: "E-kerstballen",
    variant: "E",
    storedText: "M’n kerstballen, man.",
    generationText: "[casual] M’n kerstballen, man.",
    stability: 0.30,
  },
  {
    id: "E-twintig",
    variant: "E",
    storedText: "Gisteren hingen er nog twintig.",
    generationText: "[surprised] Gisteren hingen er nog… twintig!",
    stability: 0.28,
  },
  {
    id: "F-kerstballen",
    variant: "F",
    storedText: "M’n kerstballen, man.",
    generationText: "[mischievously] [strong Jamaican accent] M’n kerstballen, maaan.",
    stability: 0.30,
  },
  {
    id: "F-twintig",
    variant: "F",
    storedText: "Gisteren hingen er nog twintig.",
    generationText: "[dry amusement] Gisteren hingen er nog… twiiintig!",
    stability: 0.28,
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
  extraTrialBudgetUsd?: number;
  extraTrialSpentUsd?: number;
  jobs: LedgerJob[];
  headerUsd?: number;
  conservativeSpentUsd?: number;
  note?: string;
};

function readLedger(): Ledger {
  return JSON.parse(readFileSync(ledgerPath, "utf8")) as Ledger;
}

async function main() {
  mkdirSync(dir, { recursive: true });
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) throw new Error("ELEVENLABS_API_KEY missing");
  const ledger = readLedger();
  const results = [];
  let extraSpent = ledger.jobs
    .filter((job) => job.variant === "D" || job.variant === "E" || job.variant === "F")
    .reduce((sum, job) => sum + (job.conservativeUsd ?? job.text.length * RATE), 0);

  for (const job of JOBS) {
    const file = resolve(dir, `${job.id}.mp3`);
    const existing = ledger.jobs.find((row) => row.id === job.id);
    if (existsSync(file) && existing) {
      results.push({ id: job.id, called: false, file, usd: existing.conservativeUsd ?? existing.usd });
      continue;
    }
    const estimate = Math.round(job.generationText.length * RATE * 1_000_000) / 1_000_000;
    if (extraSpent + estimate > EXTRA_BUDGET_USD) throw new Error("EXTRA_TRIAL_BUDGET_EXCEEDED");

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
      file,
      requestId: response.headers.get("request-id"),
      createdAt: new Date().toISOString(),
      textCharacters: job.generationText.length,
      headerCredits,
      conservativeUsd,
      variant: job.variant,
    });
    extraSpent = Math.round((extraSpent + conservativeUsd) * 1_000_000) / 1_000_000;
    ledger.extraTrialBudgetUsd = EXTRA_BUDGET_USD;
    ledger.extraTrialSpentUsd = extraSpent;
    ledger.spentUsd = Math.round(ledger.jobs.reduce((sum, row) => sum + row.usd, 0) * 1_000_000) / 1_000_000;
    ledger.conservativeSpentUsd = Math.round(ledger.jobs.reduce((sum, row) => sum + (row.conservativeUsd ?? row.usd), 0) * 1_000_000) / 1_000_000;
    writeFileSync(ledgerPath, JSON.stringify(ledger, null, 2));
    results.push({
      id: job.id,
      called: true,
      file,
      headerCredits,
      conservativeUsd,
      bytes: bytes.length,
      requestId: response.headers.get("request-id"),
    });
  }

  console.log(JSON.stringify({
    results,
    extraSpentUsd: extraSpent,
    extraRemainingUsd: Math.round((EXTRA_BUDGET_USD - extraSpent) * 1_000_000) / 1_000_000,
  }, null, 2));
}

void main();
