/**
 * Admin provider-cost dashboard.
 * Measured balances stay separate from calculated and unconfirmed amounts.
 */

import { prisma } from "@/lib/prisma";
import { VIDU_CREDIT_USD } from "@/lib/studio-2-vidu-quote";
import { getViduCreditBalance } from "@/server/video-providers/vidu-credits";

export type ProviderCostDashboard = {
  generatedAt: string;
  vidu: {
    measuredBalanceCredits: number | null;
    measuredBalanceUsd: number | null;
    measuredBalanceSource: "vidu_credits_api" | "unavailable";
    remaining1080pSeconds: number | null;
    lowBalance: boolean;
    error: string | null;
  };
  periods: {
    todayUsd: number;
    weekUsd: number;
    monthUsd: number;
  };
  providers: Array<{
    provider: string;
    events: number;
    measuredUsd: number;
    estimatedUsd: number;
    unconfirmedEvents: number;
  }>;
  byProject: Array<{ projectId: string; title: string | null; usd: number; events: number }>;
  notes: string[];
};

function startOfUtcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export async function loadProviderCostDashboard(): Promise<ProviderCostDashboard> {
  const now = new Date();
  const day = startOfUtcDay(now);
  const week = new Date(day.getTime() - 6 * 24 * 60 * 60 * 1000);
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const balance = await getViduCreditBalance({ bypassCache: true });
  const events = await prisma.providerCostEvent.findMany({
    where: { createdAt: { gte: month } },
    select: {
      provider: true,
      projectId: true,
      internalCostUsd: true,
      isEstimated: true,
      createdAt: true,
      project: { select: { title: true } },
    },
  });
  const sumSince = (from: Date) => events
    .filter((event) => event.createdAt >= from)
    .reduce((total, event) => total + (event.internalCostUsd ?? 0), 0);
  const providers = new Map<string, { events: number; measuredUsd: number; estimatedUsd: number; unconfirmedEvents: number }>();
  const projects = new Map<string, { title: string | null; usd: number; events: number }>();
  for (const event of events) {
    const row = providers.get(event.provider) ?? { events: 0, measuredUsd: 0, estimatedUsd: 0, unconfirmedEvents: 0 };
    row.events += 1;
    if (event.internalCostUsd == null) row.unconfirmedEvents += 1;
    else if (event.isEstimated) row.estimatedUsd += event.internalCostUsd;
    else row.measuredUsd += event.internalCostUsd;
    providers.set(event.provider, row);
    if (event.projectId) {
      const project = projects.get(event.projectId) ?? { title: event.project?.title ?? null, usd: 0, events: 0 };
      project.usd += event.internalCostUsd ?? 0;
      project.events += 1;
      projects.set(event.projectId, project);
    }
  }
  const credits = balance.ok && balance.credits != null ? balance.credits : null;
  return {
    generatedAt: now.toISOString(),
    vidu: {
      measuredBalanceCredits: credits,
      measuredBalanceUsd: credits == null ? null : Math.round(credits * VIDU_CREDIT_USD * 10000) / 10000,
      measuredBalanceSource: credits == null ? "unavailable" : "vidu_credits_api",
      remaining1080pSeconds: credits == null ? null : Math.floor(credits / 13),
      lowBalance: credits != null && credits < 400,
      error: balance.ok ? null : balance.error ?? "VIDU_BALANCE_UNAVAILABLE",
    },
    periods: {
      todayUsd: Math.round(sumSince(day) * 10000) / 10000,
      weekUsd: Math.round(sumSince(week) * 10000) / 10000,
      monthUsd: Math.round(sumSince(month) * 10000) / 10000,
    },
    providers: [...providers.entries()].map(([provider, row]) => ({ provider, ...row })),
    byProject: [...projects.entries()]
      .map(([projectId, row]) => ({ projectId, ...row }))
      .sort((left, right) => right.usd - left.usd)
      .slice(0, 20),
    notes: [
      "Vidu-saldo komt uit de officiële credits-API. Ontbrekende historische taken blijven onbevestigd.",
      "ProviderCostEvent is onvolledig tegenover het Vidu-account. Het dashboard verzint geen ontbrekende transacties.",
      "Periodetotalen gebruiken geregistreerde events van deze maand, niet het volledige Vidu-accountverbruik.",
    ],
  };
}
