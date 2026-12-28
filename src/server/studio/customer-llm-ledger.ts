/**
 * Durable customer-chat budget.
 * Reservations and actual spend live in ProviderCostEvent, not a temporary file.
 */

import { prisma } from "@/lib/prisma";
import { customerChatBudgetAllows, customerChatBudgetFor } from "@/lib/studio-customer-chat-budget";
import { fase575ChatCeilings } from "@/lib/studio-fase575-test-access";
import { isolatedCertificationChatCeilings } from "@/lib/studio-fase576d-isolated-certification";

export const CUSTOMER_LLM_TOTAL_CEILING_USD = 1;
export const CUSTOMER_LLM_DAILY_CEILING_USD = 0.25;
export const CUSTOMER_LLM_ACTION = "studio_customer_llm";

async function planForUser(userId: string): Promise<string> {
  const account = await prisma.studioAccount.findUnique({
    where: { userId },
    select: { studioPlan: true, billingStatus: true },
  });
  if (!account || account.billingStatus !== "active") return "free";
  return account.studioPlan || "free";
}

export async function customerLlmCeilingUsd(userId: string, email?: string | null): Promise<number> {
  const isolated = isolatedCertificationChatCeilings(email);
  if (isolated) return isolated.totalUsd;
  const scoped = fase575ChatCeilings(email);
  if (scoped) return scoped.totalUsd;
  return customerChatBudgetFor(await planForUser(userId)).monthlyUsd;
}

function startOfUtcMonth(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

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
      status: { in: ["pending", "running", "completed", "failed"] },
    },
    select: { internalCostUsd: true, unitCostUsd: true, status: true, createdAt: true },
  });
  const monthStart = startOfUtcMonth();
  let totalUsd = 0;
  let dailyUsd = 0;
  let reservedUsd = 0;
  for (const row of rows) {
    const usd = row.internalCostUsd ?? row.unitCostUsd ?? 0;
    if (row.createdAt >= monthStart) totalUsd += usd;
    if (row.createdAt >= dayStart) dailyUsd += usd;
    if (row.status === "pending" || row.status === "running") reservedUsd += usd;
  }
  return { totalUsd: roundUsd(totalUsd), dailyUsd: roundUsd(dailyUsd), reservedUsd: roundUsd(reservedUsd) };
}

export async function reserveCustomerLlmBudget(input: {
  userId: string;
  requestKey: string;
  worstUsd: number;
  email?: string | null;
  projectId?: string | null;
  purpose?: string | null;
}): Promise<{ ok: true; eventId: string } | { ok: false; reason: "ceiling" | "daily" | "duplicate" | "unknown-cost" }> {
  if (!(input.worstUsd > 0) || !Number.isFinite(input.worstUsd)) {
    return { ok: false as const, reason: "unknown-cost" as const };
  }
  const isolated = isolatedCertificationChatCeilings(input.email);
  const scoped = isolated ? null : fase575ChatCeilings(input.email);
  const plan = isolated ? isolated.plan : scoped ? "studio" : await planForUser(input.userId);
  const budget = isolated
    ? { monthlyUsd: isolated.totalUsd, dailyUsd: isolated.dailyUsd, monthlyTurns: customerChatBudgetFor(isolated.plan).monthlyTurns, dailyTurns: customerChatBudgetFor(isolated.plan).dailyTurns }
    : scoped
      ? { monthlyUsd: scoped.totalUsd, dailyUsd: scoped.dailyUsd, monthlyTurns: 10_000, dailyTurns: 10_000 }
      : customerChatBudgetFor(plan);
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
        status: { in: ["pending", "running", "completed", "failed"] },
      },
      select: { internalCostUsd: true, unitCostUsd: true, createdAt: true },
    });
    const dayStart = startOfUtcDay();
    const monthStart = startOfUtcMonth();
    const monthRows = rows.filter((row) => row.createdAt >= monthStart);
    const dayRows = rows.filter((row) => row.createdAt >= dayStart);
    const total = monthRows.reduce((sum, row) => sum + (row.internalCostUsd ?? row.unitCostUsd ?? 0), 0);
    const daily = dayRows.reduce((sum, row) => sum + (row.internalCostUsd ?? row.unitCostUsd ?? 0), 0);
    if (scoped) {
      if (total + input.worstUsd > budget.monthlyUsd) return { ok: false as const, reason: "ceiling" as const };
      if (daily + input.worstUsd > budget.dailyUsd) return { ok: false as const, reason: "daily" as const };
    } else {
      const allowed = customerChatBudgetAllows({
        plan,
        monthlyUsd: total,
        dailyUsd: daily,
        monthlyTurns: monthRows.length,
        dailyTurns: dayRows.length,
        nextUsd: input.worstUsd,
      });
      if (!allowed.ok) return { ok: false as const, reason: allowed.reason === "daily" ? "daily" as const : "ceiling" as const };
    }
    const created = await tx.providerCostEvent.create({
      data: {
        provider: "openai",
        actionType: CUSTOMER_LLM_ACTION,
        userId: input.userId,
        relatedJobId: input.requestKey,
        projectId: input.projectId ?? undefined,
        unitType: "request",
        unitCostUsd: input.worstUsd,
        internalCostUsd: input.worstUsd,
        status: "running",
        isEstimated: true,
        startedAt: new Date(),
        metadataJson: {
          purpose: input.purpose ?? "customer-llm",
          ceilingUsd: budget.monthlyUsd,
          reservedUsd: input.worstUsd,
        },
      },
      select: { id: true },
    });
    return { ok: true as const, eventId: created.id };
  });
}

export async function settleCustomerLlmBudget(input: {
  eventId: string;
  actualUsd: number | null;
  failed: boolean;
  usage?: {
    model?: string;
    inputTokens?: number;
    outputTokens?: number;
    cachedTokens?: number;
  };
}): Promise<void> {
  const known = input.actualUsd != null && Number.isFinite(input.actualUsd);
  const existing = await prisma.providerCostEvent.findUnique({
    where: { id: input.eventId },
    select: { metadataJson: true },
  });
  const previous = existing?.metadataJson && typeof existing.metadataJson === "object" && !Array.isArray(existing.metadataJson)
    ? existing.metadataJson as Record<string, unknown>
    : {};
  await prisma.providerCostEvent.update({
    where: { id: input.eventId },
    data: {
      status: input.failed ? "failed" : "completed",
      internalCostUsd: known ? roundUsd(input.actualUsd as number) : undefined,
      unitCostUsd: known ? roundUsd(input.actualUsd as number) : undefined,
      isEstimated: !known,
      needsReview: !known,
      completedAt: new Date(),
      metadataJson: {
        ...previous,
        model: input.usage?.model ?? null,
        inputTokens: input.usage?.inputTokens ?? null,
        outputTokens: input.usage?.outputTokens ?? null,
        cachedTokens: input.usage?.cachedTokens ?? null,
        actualUsd: known ? roundUsd(input.actualUsd as number) : null,
      },
    },
  });
}
