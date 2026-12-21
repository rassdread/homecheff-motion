/**
 * Durable customer-chat budget.
 * Reservations and actual spend live in ProviderCostEvent, not a temporary file.
 */

import { prisma } from "@/lib/prisma";

export const CUSTOMER_LLM_TOTAL_CEILING_USD = 1;
export const CUSTOMER_LLM_DAILY_CEILING_USD = 0.25;
export const CUSTOMER_LLM_ACTION = "studio_customer_llm";

function roundUsd(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function startOfUtcDay(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export async function readCustomerLlmSpend(userId: string): Promise<{
  totalUsd: number;
  dailyUsd: number;
  reservedUsd: number;
}> {
  const dayStart = startOfUtcDay();
  const rows = await prisma.providerCostEvent.findMany({
    where: {
      userId,
      actionType: CUSTOMER_LLM_ACTION,
      status: { in: ["pending", "running", "completed"] },
    },
    select: { internalCostUsd: true, status: true, createdAt: true },
  });
  let totalUsd = 0;
  let dailyUsd = 0;
  let reservedUsd = 0;
  for (const row of rows) {
    const usd = row.internalCostUsd ?? 0;
    totalUsd += usd;
    if (row.createdAt >= dayStart) dailyUsd += usd;
    if (row.status === "pending" || row.status === "running") reservedUsd += usd;
  }
  return { totalUsd: roundUsd(totalUsd), dailyUsd: roundUsd(dailyUsd), reservedUsd: roundUsd(reservedUsd) };
}

export async function reserveCustomerLlmBudget(input: {
  userId: string;
  requestKey: string;
  worstUsd: number;
}): Promise<{ ok: true; eventId: string } | { ok: false; reason: "ceiling" | "daily" | "duplicate" }> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.providerCostEvent.findFirst({
      where: { userId: input.userId, relatedJobId: input.requestKey, actionType: CUSTOMER_LLM_ACTION },
      select: { id: true, status: true },
    });
    if (existing && (existing.status === "pending" || existing.status === "running" || existing.status === "completed")) {
      return { ok: false as const, reason: "duplicate" as const };
    }
    const rows = await tx.providerCostEvent.findMany({
      where: {
        userId: input.userId,
        actionType: CUSTOMER_LLM_ACTION,
        status: { in: ["pending", "running", "completed"] },
      },
      select: { internalCostUsd: true, createdAt: true },
    });
    const dayStart = startOfUtcDay();
    const total = rows.reduce((sum, row) => sum + (row.internalCostUsd ?? 0), 0);
    const daily = rows.filter((row) => row.createdAt >= dayStart).reduce((sum, row) => sum + (row.internalCostUsd ?? 0), 0);
    if (total + input.worstUsd > CUSTOMER_LLM_TOTAL_CEILING_USD) return { ok: false as const, reason: "ceiling" as const };
    if (daily + input.worstUsd > CUSTOMER_LLM_DAILY_CEILING_USD) return { ok: false as const, reason: "daily" as const };
    const created = await tx.providerCostEvent.create({
      data: {
        provider: "openai",
        actionType: CUSTOMER_LLM_ACTION,
        userId: input.userId,
        relatedJobId: input.requestKey,
        unitType: "request",
        unitCostUsd: input.worstUsd,
        internalCostUsd: input.worstUsd,
        status: "running",
        isEstimated: true,
        startedAt: new Date(),
      },
      select: { id: true },
    });
    return { ok: true as const, eventId: created.id };
  });
}

export async function settleCustomerLlmBudget(input: {
  eventId: string;
  actualUsd: number;
  failed: boolean;
}): Promise<void> {
  await prisma.providerCostEvent.update({
    where: { id: input.eventId },
    data: {
      status: input.failed ? "failed" : "completed",
      internalCostUsd: input.failed ? 0 : roundUsd(input.actualUsd),
      unitCostUsd: input.failed ? 0 : roundUsd(input.actualUsd),
      isEstimated: false,
      completedAt: new Date(),
    },
  });
}
