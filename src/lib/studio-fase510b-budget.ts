/**
 * Shared persistent budget for phase 5.10B.
 * Absolute cap USD 1.00 across images, voice, chat and external QC.
 * Failed requests, retries and rejected generations stay on the ledger.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { budgetAllows } from "@/lib/studio-live-cost-guard";

export const FASE510B_MAXIMUM_USD = 1;
export const FASE510B_IMAGE_CAP_USD = 0.72;
export const FASE510B_VOICE_CAP_USD = 0.1;
export const FASE510B_CHAT_CAP_USD = 0.1;
export const FASE510B_QC_CAP_USD = 0.08;
export const FASE510B_CONSERVATIVE_PLATE_USD = 0.12;
export const FASE510B_CONSERVATIVE_VOICE_USD = 0.05;
export const FASE510B_CONSERVATIVE_CHAT_TURN_USD = 0.02;
export const FASE510B_CONSERVATIVE_VISION_USD = 0.02;

export type Fase510bCategory = "image" | "voice" | "chat" | "qc";

export type Fase510bLedgerRow = {
  purpose: string;
  category: Fase510bCategory;
  shotId?: string;
  estimatedUsd: number;
  measuredUsd: number | null;
  actualUsd: number | null;
  reservedUsd?: number;
  result: "reserved" | "ok" | "failed" | "rejected" | "retry";
  at: string;
};

export const FASE510B_LEDGER_PATH = path.join(process.cwd(), ".local-media", "fase510b", "ledger.json");

export function fase510bCategoryCap(category: Fase510bCategory): number {
  if (category === "image") return FASE510B_IMAGE_CAP_USD;
  if (category === "voice") return FASE510B_VOICE_CAP_USD;
  if (category === "chat") return FASE510B_CHAT_CAP_USD;
  return FASE510B_QC_CAP_USD;
}

export function fase510bSpentUsd(rows: Fase510bLedgerRow[], category?: Fase510bCategory): number {
  return rows
    .filter((row) => !category || row.category === category)
    .reduce((sum, row) => sum + (row.measuredUsd ?? row.estimatedUsd) + (row.result === "reserved" ? row.reservedUsd ?? 0 : 0), 0);
}

export function fase510bAllows(rows: Fase510bLedgerRow[], nextUsd: number, category: Fase510bCategory): {
  allowed: boolean;
  reason: string;
  remainingUsd: number;
  categoryRemainingUsd: number;
} {
  const spentUsd = fase510bSpentUsd(rows);
  const categorySpent = fase510bSpentUsd(rows, category);
  const total = budgetAllows({ spentUsd, reservedUsd: 0, nextUsd, budgetUsd: FASE510B_MAXIMUM_USD });
  const categoryGate = budgetAllows({
    spentUsd: categorySpent,
    reservedUsd: 0,
    nextUsd,
    budgetUsd: fase510bCategoryCap(category),
  });
  const allowed = total.allowed && categoryGate.allowed;
  return {
    allowed,
    reason: !total.allowed ? total.reason : categoryGate.reason,
    remainingUsd: Math.round((FASE510B_MAXIMUM_USD - spentUsd) * 10000) / 10000,
    categoryRemainingUsd: Math.round((fase510bCategoryCap(category) - categorySpent) * 10000) / 10000,
  };
}

export function readFase510bLedger(file = FASE510B_LEDGER_PATH): Fase510bLedgerRow[] {
  if (!existsSync(file)) return [];
  return JSON.parse(readFileSync(file, "utf8")) as Fase510bLedgerRow[];
}

export function writeFase510bLedger(rows: Fase510bLedgerRow[], file = FASE510B_LEDGER_PATH): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(rows, null, 2));
}

export function reserveFase510b(rows: Fase510bLedgerRow[], input: {
  purpose: string;
  category: Fase510bCategory;
  shotId?: string;
  estimatedUsd: number;
}): { rows: Fase510bLedgerRow[]; allowed: boolean; reason: string } {
  const gate = fase510bAllows(rows, input.estimatedUsd, input.category);
  if (!gate.allowed) return { rows, allowed: false, reason: gate.reason };
  return {
    allowed: true,
    reason: "WITHIN_BUDGET",
    rows: [...rows, {
      purpose: input.purpose,
      category: input.category,
      shotId: input.shotId,
      estimatedUsd: input.estimatedUsd,
      measuredUsd: null,
      actualUsd: null,
      reservedUsd: input.estimatedUsd,
      result: "reserved",
      at: new Date().toISOString(),
    }],
  };
}

export function settleFase510b(rows: Fase510bLedgerRow[], measuredUsd: number | null, result: Fase510bLedgerRow["result"]): Fase510bLedgerRow[] {
  const next = [...rows];
  for (let index = next.length - 1; index >= 0; index -= 1) {
    if (next[index]?.result === "reserved") {
      next[index] = {
        ...next[index]!,
        reservedUsd: 0,
        measuredUsd,
        result,
      };
      break;
    }
  }
  return next;
}
