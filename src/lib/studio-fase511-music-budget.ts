/**
 * Phase 5.11 music budget.
 * MUSIC_GENERATION_BUDGET_USD = 0.50 is not released until the owner says so.
 * A timeout is not permission to retry a paid request.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ELEVENLABS_MUSIC_USD_PER_MINUTE } from "@/lib/elevenlabs-audio-pricing";
import {
  estimatedMusicUsd,
  FASE511_MAX_PAID_MUSIC_GENERATIONS,
  FASE511_VARIANT_SECONDS,
  MUSIC_GENERATION_BUDGET_USD,
} from "@/lib/studio-fase511-music-quote";

export {
  estimatedMusicUsd,
  FASE511_MAX_PAID_MUSIC_GENERATIONS,
  FASE511_VARIANT_SECONDS,
  MUSIC_GENERATION_BUDGET_USD,
};

export type Fase511MusicLedgerRow = {
  purpose: string;
  variantId?: string;
  estimatedUsd: number;
  reservedUsd: number;
  measuredUsd: number | null;
  actualUsd: number | null;
  result: "reserved" | "ok" | "failed" | "timeout" | "cache_hit" | "reused" | "blocked";
  at: string;
};

export const FASE511_LEDGER_PATH = path.join(process.cwd(), ".local-media", "fase511", "music-ledger.json");

export function fase511MusicBudgetReleased(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.FASE511_MUSIC_BUDGET_RELEASED === "1";
}

export function readFase511MusicLedger(file = FASE511_LEDGER_PATH): Fase511MusicLedgerRow[] {
  if (!existsSync(file)) return [];
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as Fase511MusicLedgerRow[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeFase511MusicLedger(rows: Fase511MusicLedgerRow[], file = FASE511_LEDGER_PATH): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(rows, null, 2));
}

export function fase511MusicSpentUsd(rows: Fase511MusicLedgerRow[]): number {
  return rows.reduce((sum, row) => {
    if (row.result === "cache_hit" || row.result === "reused" || row.result === "blocked") return sum;
    return sum + (row.actualUsd ?? row.measuredUsd ?? row.estimatedUsd) + (row.result === "reserved" ? row.reservedUsd : 0);
  }, 0);
}

export function fase511PaidGenerationCount(rows: Fase511MusicLedgerRow[]): number {
  return rows.filter((row) => row.result === "ok" || row.result === "failed" || row.result === "timeout" || row.result === "reserved").length;
}

export function fase511MusicAllows(input: {
  rows: Fase511MusicLedgerRow[];
  nextUsd: number;
  released?: boolean;
  currentPricePerMinute?: number;
}): { allowed: boolean; reason: string; remainingUsd: number } {
  const remainingUsd = Math.round((MUSIC_GENERATION_BUDGET_USD - fase511MusicSpentUsd(input.rows)) * 10000) / 10000;
  if (!(input.released ?? fase511MusicBudgetReleased())) {
    return { allowed: false, reason: "budget_not_released", remainingUsd };
  }
  if ((input.currentPricePerMinute ?? ELEVENLABS_MUSIC_USD_PER_MINUTE) > ELEVENLABS_MUSIC_USD_PER_MINUTE + 0.0000001) {
    return { allowed: false, reason: "price_higher_than_quoted", remainingUsd };
  }
  if (fase511PaidGenerationCount(input.rows) >= FASE511_MAX_PAID_MUSIC_GENERATIONS) {
    return { allowed: false, reason: "max_three_generations", remainingUsd };
  }
  if (input.nextUsd > remainingUsd + 0.0000001) {
    return { allowed: false, reason: "budget_exceeded", remainingUsd };
  }
  return { allowed: true, reason: "within_budget", remainingUsd };
}

export function timeoutDoesNotAuthorizeRetry(): true {
  return true;
}
