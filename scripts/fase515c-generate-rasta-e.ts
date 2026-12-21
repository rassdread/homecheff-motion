/**
 * FASE 5.15C: generate remaining Rasta lines with locked variant E.
 * Reuses existing files. No automatic retry after a successful write.
 * Episode 3 reuses the approved E fragments and is not regenerated.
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
    id: "ep1-opening",
    storedText: "Kijk brother, alles zelf gekweekt! Helemaal biologisch. Kan dit ook op HomeCheff?",
    generationText: "[playful] Kijk brother, alles zelf gekweekt! Helemaal biologisch. Kan dit ook op HomeCheff?",
    stability: 0.3,
    emotion: "enthusiasm",
  },
  {
    id: "ep1-grown",
    storedText: "Maar brother, het heet toch GROWN?",
    generationText: "[casual] Maar brother, het heet toch GROWN?",
    stability: 0.3,
    emotion: "dry_humor",
  },
  {
    id: "ep1-tomatoes",
    storedText: "Oké brother… tomaatjes dan!",
    generationText: "[relaxed] Oké brother… tomaatjes dan!",
    stability: 0.3,
    emotion: "relaxed",
  },
  {
    id: "ep1-broer",
    storedText: "Broer… kan jij niks doen?",
    generationText: "[surprised] Broer… kan jij niks doen?",
    stability: 0.28,
    emotion: "distrust",
  },
  {
    id: "ep2-count",
    storedText: "Serieus?! Hoeveel heb je er?",
    generationText: "[curious] Serieus?! Hoeveel heb je er?",
    stability: 0.3,
    emotion: "surprise",
  },
  {
    id: "ep2-twenty",
    storedText: "Twintig…? Brother… ik mag er maar vijf.",
    generationText: "[surprised] Twintig?! Brother… ik mag er maar vijf!",
    stability: 0.28,
    emotion: "surprise",
  },
  {
    id: "ep2-same",
    storedText: "Ja, maar ik kan óók zelf draaien, hoor!",
    generationText: "[dry amusement] Ja, maar ik kan óók zelf draaien, hoor!",
    stability: 0.3,
    emotion: "dry_humor",
  },
  {
    id: "ep2-bow",
    storedText: "Dus als ik er ook zo'n strikje om doe…",
    generationText: "[curious] Dus als ik er ook zo'n strikje om doe…",
    stability: 0.28,
    emotion: "distrust",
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

  for (const job of JOBS) {
    const file = resolve(dir, `${job.id}.mp3`);
    const existing = ledger.jobs.find((row) => row.id === job.id);
    if (existsSync(file) && existing) {
      results.push({ id: job.id, called: false, file, usd: existing.conservativeUsd ?? existing.usd });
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
      variant: "E-episode",
    });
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
      emotion: job.emotion,
    });
  }

  console.log(JSON.stringify({
    results,
    conservativeSpentUsd: ledger.conservativeSpentUsd,
    remainingUsd: Math.round((BUDGET_USD - (ledger.conservativeSpentUsd ?? 0)) * 1_000_000) / 1_000_000,
  }, null, 2));
}

void main();
