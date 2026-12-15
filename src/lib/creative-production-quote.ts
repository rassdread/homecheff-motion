/**
 * Binds a price to the planned operations. Confirmation does not reserve HC
 * and does not call a provider. A changed plan cannot reuse the old quote.
 */

import { createHash } from "node:crypto";
import type { PlannedOperation } from "@/lib/motion-creative-production-plan";

export type CreativeQuote = {
  quoteId: string;
  presetId: string;
  operations: PlannedOperation[];
  operationsHash: string;
  hc: number;
  execute: false;
};

export type CreativeConfirmation = {
  status: "authorized_mock" | "rejected_balance" | "rejected_quote_changed" | "failed_step" | "duplicate";
  providerCalls: 0;
  walletReservations: 0;
  hcConsumed: 0;
  versionId: string | null;
  preservedVersionIds: string[];
  failedAt: "preparation" | "motion" | "audio" | "montage" | null;
  customerRole: "customer";
  scriptRequired: false;
};

const confirmations = new Map<string, CreativeConfirmation>();
const versions = new Map<string, string[]>();

export function resetCreativeConfirmations(): void {
  confirmations.clear();
  versions.clear();
}

export function hashCreativeOperations(operations: PlannedOperation[]): string {
  const stable = operations
    .map((row) => `${row.action}:${row.count}:${row.hcEach}`)
    .sort()
    .join("|");
  return createHash("sha256").update(stable).digest("hex").slice(0, 16);
}

export function bindCreativeQuote(input: {
  presetId: string;
  operations: PlannedOperation[];
}): CreativeQuote {
  const operationsHash = hashCreativeOperations(input.operations);
  const hc = input.operations.reduce((total, row) => total + row.count * row.hcEach, 0);
  return {
    quoteId: `quote:${input.presetId}:${operationsHash}`,
    presetId: input.presetId,
    operations: input.operations,
    operationsHash,
    hc,
    execute: false,
  };
}

export function confirmCreativeQuote(input: {
  quote: CreativeQuote;
  currentHash: string;
  walletBalance: number;
  idempotencyKey: string;
  failAt?: "preparation" | "motion" | "audio" | "montage";
}): CreativeConfirmation {
  const prior = confirmations.get(input.idempotencyKey);
  if (prior) {
    return { ...prior, status: prior.status === "authorized_mock" ? "duplicate" : prior.status };
  }
  const preserved = versions.get(input.quote.presetId) ?? [];
  if (input.currentHash !== input.quote.operationsHash) {
    const rejected: CreativeConfirmation = {
      status: "rejected_quote_changed",
      providerCalls: 0,
      walletReservations: 0,
      hcConsumed: 0,
      versionId: null,
      preservedVersionIds: preserved,
      failedAt: null,
      customerRole: "customer",
      scriptRequired: false,
    };
    confirmations.set(input.idempotencyKey, rejected);
    return rejected;
  }
  if (input.walletBalance < input.quote.hc) {
    const rejected: CreativeConfirmation = {
      status: "rejected_balance",
      providerCalls: 0,
      walletReservations: 0,
      hcConsumed: 0,
      versionId: null,
      preservedVersionIds: preserved,
      failedAt: null,
      customerRole: "customer",
      scriptRequired: false,
    };
    confirmations.set(input.idempotencyKey, rejected);
    return rejected;
  }
  if (input.failAt) {
    const failed: CreativeConfirmation = {
      status: "failed_step",
      providerCalls: 0,
      walletReservations: 0,
      hcConsumed: 0,
      versionId: null,
      preservedVersionIds: preserved,
      failedAt: input.failAt,
      customerRole: "customer",
      scriptRequired: false,
    };
    confirmations.set(input.idempotencyKey, failed);
    return failed;
  }
  const versionId = `version:${preserved.length + 1}`;
  const next = [...preserved, versionId];
  versions.set(input.quote.presetId, next);
  const ok: CreativeConfirmation = {
    status: "authorized_mock",
    providerCalls: 0,
    walletReservations: 0,
    hcConsumed: 0,
    versionId,
    preservedVersionIds: next,
    failedAt: null,
    customerRole: "customer",
    scriptRequired: false,
  };
  confirmations.set(input.idempotencyKey, ok);
  return ok;
}

export type CreativeDraftSlot = {
  slotId: string;
  role: string;
  assetId: string;
};

export type CreativeDraft = {
  presetId: string;
  prompt: string;
  slots: CreativeDraftSlot[];
  name: string;
};

export function replaceDraftSlot(draft: CreativeDraft, slot: CreativeDraftSlot): CreativeDraft {
  return {
    ...draft,
    slots: [...draft.slots.filter((row) => row.slotId !== slot.slotId), slot],
  };
}

export function removeDraftSlot(draft: CreativeDraft, slotId: string): CreativeDraft {
  return { ...draft, slots: draft.slots.filter((row) => row.slotId !== slotId) };
}

export function restoreCreativeDraft(serialized: string): CreativeDraft {
  const parsed = JSON.parse(serialized) as CreativeDraft;
  return {
    presetId: parsed.presetId,
    prompt: parsed.prompt,
    name: parsed.name,
    slots: parsed.slots.map((slot) => ({ ...slot })),
  };
}

export function selectiveRerenderScope(change: "background" | "name" | "clothing" | "music" | "end_card"): {
  preserve: string[];
  rerun: string[];
  regeneratesMotion: boolean;
} {
  if (change === "name") {
    return { preserve: ["stills", "motion", "music"], rerun: ["voice", "mix"], regeneratesMotion: false };
  }
  if (change === "music") {
    return { preserve: ["stills", "motion", "voice"], rerun: ["music", "mix"], regeneratesMotion: false };
  }
  if (change === "end_card") {
    return { preserve: ["stills", "motion", "voice", "music"], rerun: ["local-edit"], regeneratesMotion: false };
  }
  if (change === "clothing") {
    return { preserve: ["voice", "music"], rerun: ["character-preparation", "motion"], regeneratesMotion: true };
  }
  return { preserve: ["identity", "voice", "music"], rerun: ["environment", "motion"], regeneratesMotion: true };
}
