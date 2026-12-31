/**
 * Wallet hold for a confirmed customer live production.
 * Isolated certification spends only the StudioWallet.
 * Owner and shielded 5.73/5.75 tests do not debit HC.
 */

import { prisma } from "@/lib/prisma";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import {
  isolatedCertificationAllowed,
  isolatedCertificationReservationId,
  isIsolatedCertificationReservation,
} from "@/lib/studio-fase576d-isolated-certification";
import { ISOLATED_CERT_WALLET_HC } from "@/server/studio/isolated-cert-wallet";
import { captureCentralHc, extendCentralHc, releaseCentralHc, reserveCentralHc } from "@/server/studio-account/hc-central-adapter";
import { captureStudioCredits, refundStudioReservation, reserveStudioCredits } from "@/server/studio-account/studio-wallet-service";

const LIVE_HC_TTL_MS = 2 * 60 * 60 * 1000;

async function userEmail(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });
  return user?.email ?? null;
}

function isolatedLedgerId(reservationId: string): string {
  return reservationId.slice("isolated-cert:".length).split(":")[0] ?? reservationId;
}

export function liveCentralHcReservationId(response: unknown, totalHc: number): string {
  const result = response as {
    billed?: unknown;
    reservationId?: unknown;
    reservation?: { id?: unknown; amountHc?: unknown; status?: unknown; expiresAt?: string | null } | null;
  } | null;
  if (!result || result.billed === "LEGACY_STUDIO_CREDITS") throw new Error("RESERVATION_ID_MISSING");
  // Growth returns the same nested hold for an initial reservation and an idempotent replay.
  const reservation = result.reservation;
  if (reservation && (reservation.amountHc !== totalHc || reservation.status !== "PENDING" ||
    (reservation.expiresAt != null && !(Date.parse(reservation.expiresAt) > Date.now())))) {
    throw new Error("RESERVATION_NOT_PAYABLE");
  }
  const id = reservation?.id ?? result.reservationId;
  if (typeof id !== "string" || !id.trim()) throw new Error("RESERVATION_ID_MISSING");
  return id.trim();
}

export async function reserveLiveCustomerHc(input: {
  userId: string;
  projectId: string;
  quoteHash: string;
  totalHc: number;
  centralOnly?: boolean;
}): Promise<{ reservationId: string; hcReserved: number }> {
  if (!(input.totalHc > 0)) throw new Error("PRICE_REQUIRED");
  if (!input.centralOnly && localCreativeFixtureEnabled()) {
    return { reservationId: `local-${input.projectId}`, hcReserved: input.totalHc };
  }
  const email = input.centralOnly ? null : await userEmail(input.userId);
  if (!input.centralOnly && isolatedCertificationAllowed(email) && input.totalHc > ISOLATED_CERT_WALLET_HC) throw new Error("ISOLATED_CERT_HC_CEILING");
  if (!input.centralOnly && isolatedCertificationAllowed(email)) {
    const reserved = await reserveStudioCredits({
      userId: input.userId,
      credits: input.totalHc,
      service: "studio",
      provider: "studio",
      projectId: input.projectId,
      reservedCostUsd: 0,
      marginEstimate: 0,
      metadataJson: { meter: "ISOLATED_CERT_WALLET", quoteHash: input.quoteHash },
    });
    return {
      reservationId: isolatedCertificationReservationId(reserved.reservationId, input.quoteHash),
      hcReserved: input.totalHc,
    };
  }
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { centralUserId: true },
  });
  const centralUserId = user?.centralUserId?.trim() ?? "";
  if (!centralUserId) throw new Error("CENTRAL_USER_REQUIRED");
  const reserved = await reserveCentralHc({
    centralUserId,
    action: "studio_live_production",
    operation: "STUDIO_ACTION",
    provider: "studio",
    jobId: input.projectId,
    idempotencyKey: `live:${input.projectId}:${input.quoteHash}`,
    overrideHc: input.totalHc,
    ttlMs: LIVE_HC_TTL_MS,
  });
  return { reservationId: liveCentralHcReservationId(reserved, input.totalHc), hcReserved: input.totalHc };
}

export async function extendLiveCustomerHc(input: {
  userId: string;
  reservationId?: string | null;
}): Promise<void> {
  if (!input.reservationId || input.reservationId.startsWith("local-") || localCreativeFixtureEnabled()) return;
  if (isIsolatedCertificationReservation(input.reservationId)) return;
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
  if (isIsolatedCertificationReservation(input.reservationId)) {
    const ledgerId = isolatedLedgerId(input.reservationId);
    const ledger = await prisma.studioLedgerEntry.findUnique({
      where: { id: ledgerId },
      select: { creditsDelta: true, service: true, provider: true, projectId: true, metadataJson: true },
    });
    const reserved = ledger?.metadataJson && typeof ledger.metadataJson === "object" && "reservedCredits" in ledger.metadataJson
      ? Number((ledger.metadataJson as { reservedCredits?: unknown }).reservedCredits)
      : 0;
    const credits = Math.abs(reserved || ledger?.creditsDelta || 0);
    if (!(credits > 0)) throw new Error("ISOLATED_RESERVATION_MISSING");
    if (input.capture) {
      await captureStudioCredits({
        userId: input.userId,
        credits,
        reservationId: ledgerId,
        service: ledger?.service ?? "studio",
        provider: ledger?.provider ?? "studio",
        projectId: ledger?.projectId,
        metadataJson: { meter: "ISOLATED_CERT_WALLET" },
      });
      return;
    }
    await refundStudioReservation({
      userId: input.userId,
      credits,
      reservationId: ledgerId,
      service: ledger?.service ?? "studio",
      provider: ledger?.provider ?? "studio",
      projectId: ledger?.projectId,
      failedGeneration: true,
      metadataJson: { meter: "ISOLATED_CERT_WALLET" },
    });
    return;
  }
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
