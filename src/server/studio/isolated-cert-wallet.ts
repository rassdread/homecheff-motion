/**
 * Isolated certification wallet funding.
 * Grants at most 659 HC on the StudioWallet. The central wallet stays untouched.
 * A later ceiling raise tops up only the missing grant, never spent HC.
 */

import { prisma } from "@/lib/prisma";
import {
  ISOLATED_CERT_EMAIL,
  isolatedCertificationPaidAllowed,
} from "@/lib/studio-fase576d-isolated-certification";
import { ensureStudioWallet, grantStudioCredits } from "@/server/studio-account/studio-wallet-service";

export const ISOLATED_CERT_WALLET_HC = 659;
export const ISOLATED_CERT_GRANT_ACTION = "promotional_grant" as const;

function isolatedGrantCredits(row: { creditsDelta: number; metadataJson: unknown }): number {
  const metadata = row.metadataJson && typeof row.metadataJson === "object" ? row.metadataJson as { meter?: unknown } : null;
  if (metadata?.meter !== "ISOLATED_CERT_WALLET") return 0;
  return Math.max(0, row.creditsDelta);
}

export async function ensureIsolatedCertificationWallet(input: {
  userId: string;
  email?: string | null;
}): Promise<{ granted: number; availableHc: number; isolated: boolean }> {
  if (!isolatedCertificationPaidAllowed(input.email)) {
    return { granted: 0, availableHc: 0, isolated: false };
  }
  const wallet = await ensureStudioWallet(input.userId);
  const available = Math.max(0, wallet.balance - wallet.reservedBalance);
  const grants = await prisma.studioLedgerEntry.findMany({
    where: { userId: input.userId, actionType: ISOLATED_CERT_GRANT_ACTION },
    select: { creditsDelta: true, metadataJson: true },
    take: 24,
    orderBy: { createdAt: "desc" },
  });
  const grantedTotal = grants.reduce((total, row) => total + isolatedGrantCredits(row), 0);
  if (grantedTotal >= ISOLATED_CERT_WALLET_HC) {
    return { granted: 0, availableHc: available, isolated: true };
  }
  const topUp = ISOLATED_CERT_WALLET_HC - grantedTotal;
  if (topUp <= 0) return { granted: 0, availableHc: available, isolated: true };
  await grantStudioCredits({
    userId: input.userId,
    credits: topUp,
    actionType: ISOLATED_CERT_GRANT_ACTION,
    service: "studio",
    creditOrigin: "PROMOTIONAL",
    metadataJson: {
      meter: "ISOLATED_CERT_WALLET",
      email: ISOLATED_CERT_EMAIL,
      ceilingHc: ISOLATED_CERT_WALLET_HC,
      centralWalletUntouched: true,
    },
  });
  const next = await ensureStudioWallet(input.userId);
  return {
    granted: topUp,
    availableHc: Math.max(0, next.balance - next.reservedBalance),
    isolated: true,
  };
}
