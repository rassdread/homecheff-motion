/**
 * Central-wallet hold for a confirmed customer live production.
 * Owner and shielded test productions do not debit HC.
 */

import { prisma } from "@/lib/prisma";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { captureCentralHc, extendCentralHc, releaseCentralHc, reserveCentralHc } from "@/server/studio-account/hc-central-adapter";

const LIVE_HC_TTL_MS = 2 * 60 * 60 * 1000;

export async function reserveLiveCustomerHc(input: {
  userId: string;
  projectId: string;
  quoteHash: string;
  totalHc: number;
}): Promise<{ reservationId: string; hcReserved: number }> {
  if (!(input.totalHc > 0)) throw new Error("PRICE_REQUIRED");
  if (localCreativeFixtureEnabled()) {
    return { reservationId: `local-${input.projectId}`, hcReserved: input.totalHc };
  }
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { centralUserId: true },
  });
  const centralUserId = user?.centralUserId?.trim() ?? "";
  if (!centralUserId) throw new Error("CENTRAL_USER_REQUIRED");
  const reserved = (await reserveCentralHc({
    centralUserId,
    action: "studio_live_production",
    operation: "STUDIO_ACTION",
    provider: "studio",
    jobId: input.projectId,
    idempotencyKey: `live:${input.projectId}:${input.quoteHash}`,
    overrideHc: input.totalHc,
    ttlMs: LIVE_HC_TTL_MS,
  })) as { reservationId?: string };
  if (!reserved.reservationId) throw new Error("RESERVATION_ID_MISSING");
  return { reservationId: reserved.reservationId, hcReserved: input.totalHc };
}

export async function extendLiveCustomerHc(input: {
  userId: string;
  reservationId?: string | null;
}): Promise<void> {
  if (!input.reservationId || input.reservationId.startsWith("local-") || localCreativeFixtureEnabled()) return;
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { centralUserId: true },
  });
  const centralUserId = user?.centralUserId?.trim() ?? "";
  if (!centralUserId) return;
  await extendCentralHc({ centralUserId, reservationId: input.reservationId }).catch(() => undefined);
}

export async function settleLiveCustomerHc(input: {
  userId: string;
  reservationId?: string | null;
  capture: boolean;
}): Promise<void> {
  if (!input.reservationId || input.reservationId.startsWith("local-") || localCreativeFixtureEnabled()) return;
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { centralUserId: true },
  });
  const centralUserId = user?.centralUserId?.trim() ?? "";
  if (!centralUserId) throw new Error("CENTRAL_USER_REQUIRED");
  if (input.capture) {
    await captureCentralHc({
      centralUserId,
      reservationId: input.reservationId,
      idempotencyKey: `capture:${input.reservationId}`,
    });
    return;
  }
  await releaseCentralHc({
    centralUserId,
    reservationId: input.reservationId,
    idempotencyKey: `release:${input.reservationId}`,
  });
}
