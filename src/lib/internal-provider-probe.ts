/**
 * Owner-only measurement of one provider call.
 * This module does not expose a public route and does not debit a customer wallet.
 */

import { imageModelIsRetired, LIVE_IMAGE_MODEL } from "@/lib/openai-image-generation";

export const PROPOSED_CHEFF_PROBE_BUDGET_USD = 0.5;

export type ProbeActorRole = "owner" | "admin" | "user";

export type InternalProbeInput = {
  actorRole: ProbeActorRole;
  operation: "image_edit";
  model: string;
  sourceAssetId: string;
  maxProviderUsd: number;
  maxRequests: number;
  idempotencyKey: string;
  approved: boolean;
};

export type ProbeExecution = {
  providerUsd: number;
};

type ProbeRecord = {
  key: string;
  sourceAssetId: string;
  model: string;
  maxProviderUsd: number;
  providerUsd: number | null;
  status: "completed" | "over_budget";
};

const records = new Map<string, ProbeRecord>();

export function resetInternalProviderProbes(): void {
  records.clear();
}

export function authorizeInternalProviderProbe(input: InternalProbeInput): { ok: true } | { ok: false; reason: string } {
  if (input.actorRole !== "owner" && input.actorRole !== "admin") {
    return { ok: false, reason: "owner_or_admin_required" };
  }
  if (!input.approved) {
    return { ok: false, reason: "separate_budget_approval_required" };
  }
  if (input.operation !== "image_edit") {
    return { ok: false, reason: "operation_not_allowed" };
  }
  if (!input.sourceAssetId.trim()) {
    return { ok: false, reason: "source_asset_required" };
  }
  if (imageModelIsRetired(input.model) || input.model !== LIVE_IMAGE_MODEL) {
    return { ok: false, reason: "model_not_allowed" };
  }
  if (input.maxRequests !== 1) {
    return { ok: false, reason: "one_request_only" };
  }
  if (!(input.maxProviderUsd > 0) || input.maxProviderUsd > PROPOSED_CHEFF_PROBE_BUDGET_USD) {
    return { ok: false, reason: "budget_above_proposed_cap" };
  }
  if (records.has(input.idempotencyKey)) {
    return { ok: false, reason: "duplicate" };
  }
  return { ok: true };
}

/** Calls the supplied executor once. The executor in tests is a mock and must not reach a provider. */
export function runInternalProviderProbe(
  input: InternalProbeInput,
  execute: (input: InternalProbeInput) => ProbeExecution,
): { ok: true; providerUsd: number } | { ok: false; reason: string } {
  const gate = authorizeInternalProviderProbe(input);
  if (!gate.ok) return gate;
  const result = execute(input);
  const status = result.providerUsd > input.maxProviderUsd ? "over_budget" : "completed";
  records.set(input.idempotencyKey, {
    key: input.idempotencyKey,
    sourceAssetId: input.sourceAssetId,
    model: input.model,
    maxProviderUsd: input.maxProviderUsd,
    providerUsd: result.providerUsd,
    status,
  });
  if (status === "over_budget") {
    return { ok: false, reason: "over_budget_no_retry" };
  }
  return { ok: true, providerUsd: result.providerUsd };
}
