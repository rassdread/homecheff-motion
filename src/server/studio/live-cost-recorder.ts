/**
 * Record future non-generation costs.
 * These events never debit HC.
 */

import { prisma } from "@/lib/prisma";
import { COST_ACTION, COST_UNIT } from "@/server/provider-cost/cost-event-types";
import { recordCostEvent } from "@/server/provider-cost/provider-cost-event";
import { chatCostUsd, localQcProductionCost, ORCHESTRATION_USD_PER_STEP, PRODUCTION_INFRA_USD_PER_MINUTE } from "@/lib/studio-live-cost-ledger";

async function alreadyRecorded(provider: string, actionType: string, relatedJobId: string): Promise<boolean> {
  const existing = await prisma.providerCostEvent.findFirst({
    where: { provider, actionType, relatedJobId },
    select: { id: true },
  });
  return Boolean(existing);
}

export async function recordChatCost(input: { userId: string; projectId?: string | null; characters: number; jobId: string }) {
  if (await alreadyRecorded("openai", COST_ACTION.OPENAI_TRANSLATION, input.jobId)) return;
  await recordCostEvent({
    provider: "openai",
    actionType: COST_ACTION.OPENAI_TRANSLATION,
    projectId: input.projectId ?? null,
    userId: input.userId,
    relatedJobId: input.jobId,
    status: "completed",
    unitType: COST_UNIT.REQUEST,
    unitsUsed: 1,
    unitCostUsd: chatCostUsd(input.characters),
    isEstimated: true,
    skipBillingSync: true,
    metadataJson: { purpose: "chat", certainty: "estimated" },
  }).catch(() => undefined);
}

export async function recordQcCost(input: { userId: string; projectId: string; images: number; jobId: string }) {
  if (await alreadyRecorded("internal", COST_ACTION.OPENAI_VISION, input.jobId)) return;
  const cost = localQcProductionCost(input.images);
  await recordCostEvent({
    provider: "internal",
    actionType: COST_ACTION.OPENAI_VISION,
    projectId: input.projectId,
    userId: input.userId,
    relatedJobId: input.jobId,
    status: "completed",
    unitType: COST_UNIT.REQUEST,
    unitsUsed: input.images,
    unitCostUsd: cost.usd / Math.max(1, input.images),
    isEstimated: true,
    skipBillingSync: true,
    metadataJson: { purpose: "local-qc", productionCompatible: true, certainty: "estimated", note: cost.note },
  }).catch(() => undefined);
}

export async function recordOrchestrationCost(input: { userId: string; projectId: string; steps: number; jobId: string }) {
  if (await alreadyRecorded("internal", COST_ACTION.INTERNAL_MERGE, input.jobId)) return;
  await recordCostEvent({
    provider: "internal",
    actionType: COST_ACTION.INTERNAL_MERGE,
    projectId: input.projectId,
    userId: input.userId,
    relatedJobId: input.jobId,
    status: "completed",
    unitType: COST_UNIT.REQUEST,
    unitsUsed: input.steps,
    unitCostUsd: ORCHESTRATION_USD_PER_STEP,
    isEstimated: true,
    skipBillingSync: true,
    metadataJson: { purpose: "orchestration", certainty: "estimated" },
  }).catch(() => undefined);
}

export async function recordReferenceAnalysisCost(input: { userId: string; images: number; jobId: string }) {
  if (await alreadyRecorded("openai", COST_ACTION.OPENAI_CHARACTER_ANALYSIS, input.jobId)) return;
  await recordCostEvent({
    provider: "openai",
    actionType: COST_ACTION.OPENAI_CHARACTER_ANALYSIS,
    projectId: null,
    userId: input.userId,
    relatedJobId: input.jobId,
    status: "completed",
    unitType: COST_UNIT.REQUEST,
    unitsUsed: Math.max(1, input.images),
    unitCostUsd: 0.012,
    isEstimated: true,
    skipBillingSync: true,
    metadataJson: { purpose: "reference-analysis", certainty: "estimated" },
  }).catch(() => undefined);
}

export async function recordInfraCost(input: { userId: string; projectId: string; minutes: number; jobId: string }) {
  if (await alreadyRecorded("internal", COST_ACTION.VIDEO_EXPORT, input.jobId)) return;
  await recordCostEvent({
    provider: "internal",
    actionType: COST_ACTION.VIDEO_EXPORT,
    projectId: input.projectId,
    userId: input.userId,
    relatedJobId: input.jobId,
    status: "completed",
    unitType: COST_UNIT.SECONDS,
    unitsUsed: input.minutes * 60,
    unitCostUsd: PRODUCTION_INFRA_USD_PER_MINUTE / 60,
    isEstimated: true,
    skipBillingSync: true,
    metadataJson: { purpose: "infrastructure", certainty: "estimated" },
  }).catch(() => undefined);
}
