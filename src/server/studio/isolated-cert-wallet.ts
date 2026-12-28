/**
 * Isolated certification wallet funding.
 * Grants at most 618 HC on the StudioWallet. The central wallet stays untouched.
 */

import { prisma } from "@/lib/prisma";
import {
  ISOLATED_CERT_EMAIL,
  isolatedCertificationPaidAllowed,
} from "@/lib/studio-fase576d-isolated-certification";
import { ensureStudioWallet, grantStudioCredits } from "@/server/studio-account/studio-wallet-service";

export const ISOLATED_CERT_WALLET_HC = 618;
export const ISOLATED_CERT_GRANT_ACTION = "promotional_grant" as const;

export async function ensureIsolatedCertificationWallet(input: {
  userId: string;
  email?: string | null;
}): Promise<{ granted: number; availableHc: number; isolated: boolean }> {
  if (!isolatedCertificationPaidAllowed(input.email)) {
    return { granted: 0, availableHc: 0, isolated: false };
  }
  const wallet = await ensureStudioWallet(input.userId);
  const available = Math.max(0, wallet.balance - wallet.reservedBalance);
  if (available >= ISOLATED_CERT_WALLET_HC) {
    return { granted: 0, availableHc: available, isolated: true };
  }
  const grants = await prisma.studioLedgerEntry.findMany({
    where: { userId: input.userId, actionType: ISOLATED_CERT_GRANT_ACTION },
    select: { metadataJson: true },
    take: 24,
    orderBy: { createdAt: "desc" },
  });
  const existingGrant = grants.some((row) => {
    const metadata = row.metadataJson && typeof row.metadataJson === "object" ? row.metadataJson as { meter?: unknown } : null;
    return metadata?.meter === "ISOLATED_CERT_WALLET";
  });
  if (existingGrant) {
    return { granted: 0, availableHc: available, isolated: true };
  }
  const topUp = ISOLATED_CERT_WALLET_HC - available;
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
