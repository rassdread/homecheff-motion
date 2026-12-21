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
    unconfirmedEvents: number;
  };
  providers: Array<{
    provider: string;
    events: number;
    measuredUsd: number;
    estimatedUsd: number;
    unconfirmedEvents: number;
  }>;
  byProject: Array<{ projectId: string; title: string | null; usd: number; events: number }>;
  qcUsd: number;
  repairUsd: number;
  unknownCostEvents: number;
  reservedUsd: number;
  chargedUsd: number;
  estimatedUsd: number;
  refundedUsd: number;
  chatUsd: number;
  infraUsd: number;
  storageUsd: number;
  notificationUsd: number;
  runningEvents: number;
  alerts: string[];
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
      actionType: true,
      metadataJson: true,
      status: true,
      project: { select: { title: true } },
    },
  });
  const sumSince = (from: Date) => events
    .filter((event) => event.createdAt >= from && event.internalCostUsd != null)
    .reduce((total, event) => total + (event.internalCostUsd ?? 0), 0);
  const unknownCostEvents = events.filter((event) => event.internalCostUsd == null).length;
  const reservedUsd = events.filter((event) => event.status === "running" || event.status === "pending").reduce((total, event) => total + (event.internalCostUsd ?? 0), 0);
  const chargedUsd = events.filter((event) => event.status === "completed" && !event.isEstimated).reduce((total, event) => total + (event.internalCostUsd ?? 0), 0);
  const estimatedUsd = events.filter((event) => event.isEstimated).reduce((total, event) => total + (event.internalCostUsd ?? 0), 0);
  const refundedUsd = events.filter((event) => {
    const meta = event.metadataJson && typeof event.metadataJson === "object" && !Array.isArray(event.metadataJson) ? event.metadataJson as { refunded?: boolean } : null;
    return Boolean(meta?.refunded);
  }).reduce((total, event) => total + (event.internalCostUsd ?? 0), 0);
  const chatUsd = events.filter((event) => {
    const meta = event.metadataJson && typeof event.metadataJson === "object" && !Array.isArray(event.metadataJson) ? event.metadataJson as { purpose?: string } : null;
    return meta?.purpose === "chat";
  }).reduce((total, event) => total + (event.internalCostUsd ?? 0), 0);
  const infraUsd = events.filter((event) => {
    const meta = event.metadataJson && typeof event.metadataJson === "object" && !Array.isArray(event.metadataJson) ? event.metadataJson as { purpose?: string } : null;
    return meta?.purpose === "infrastructure" || meta?.purpose === "orchestration";
  }).reduce((total, event) => total + (event.internalCostUsd ?? 0), 0);
  const storageUsd = events.filter((event) => event.actionType.includes("storage")).reduce((total, event) => total + (event.internalCostUsd ?? 0), 0);
  const notificationUsd = events.filter((event) => {
    const meta = event.metadataJson && typeof event.metadataJson === "object" && !Array.isArray(event.metadataJson) ? event.metadataJson as { purpose?: string } : null;
    return meta?.purpose === "notification";
  }).reduce((total, event) => total + (event.internalCostUsd ?? 0), 0);
  const runningEvents = events.filter((event) => event.status === "running" || event.status === "pending").length;
  const qcUsd = events
    .filter((event) => event.actionType.includes("vision") || event.actionType.includes("ocr") || event.actionType.includes("character_analysis"))
    .reduce((total, event) => total + (event.internalCostUsd ?? 0), 0);
  const repairUsd = events
    .filter((event) => {
      const meta = event.metadataJson && typeof event.metadataJson === "object" && !Array.isArray(event.metadataJson)
        ? event.metadataJson as { purpose?: string; repair?: boolean }
        : null;
      return Boolean(meta?.repair) || /repair|herstel/i.test(meta?.purpose ?? "");
    })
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
      if (event.internalCostUsd != null) project.usd += event.internalCostUsd;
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
      unconfirmedEvents: unknownCostEvents,
    },
    qcUsd: Math.round(qcUsd * 10000) / 10000,
    repairUsd: Math.round(repairUsd * 10000) / 10000,
    unknownCostEvents,
    reservedUsd: Math.round(reservedUsd * 10000) / 10000,
    chargedUsd: Math.round(chargedUsd * 10000) / 10000,
    estimatedUsd: Math.round(estimatedUsd * 10000) / 10000,
    refundedUsd: Math.round(refundedUsd * 10000) / 10000,
    chatUsd: Math.round(chatUsd * 10000) / 10000,
    infraUsd: Math.round(infraUsd * 10000) / 10000,
    storageUsd: Math.round(storageUsd * 10000) / 10000,
    notificationUsd: Math.round(notificationUsd * 10000) / 10000,
    runningEvents,
    alerts: [
      ...(runningEvents ? [`${runningEvents} provideropdrachten staan nog als running of pending.`] : []),
      ...(credits != null && credits < 400 ? ["Vidu-saldo is laag."] : []),
      ...(unknownCostEvents ? [`${unknownCostEvents} kosten zijn nog onbekend en tellen niet als nul.`] : []),
      ...(repairUsd > 2 ? ["Herstelkosten lopen op."] : []),
    ],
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
