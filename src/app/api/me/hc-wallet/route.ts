import { NextResponse } from "next/server";
import { mapGrowthCustomerActivity } from "@/lib/hc-customer-activity";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";
import { fetchHcCustomerActivityFromGrowth } from "@/lib/studio-homecheff-hc-fetch";
import { prisma } from "@/lib/prisma";
import { requireActiveUser } from "@/server/auth/permissions";
import { getCentralHcWallet, isHcCentralAdapterReady } from "@/server/studio-account/hc-central-adapter";

export async function GET() {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;

  const linked = await prisma.user.findUnique({
    where: { id: user.id },
    select: { centralUserId: true },
  });
  const centralUserId = linked?.centralUserId?.trim() ?? "";
  if (!centralUserId) {
    return NextResponse.json(
      { ok: false, code: "CENTRAL_USER_REQUIRED" },
      { status: 400 },
    );
  }

  if (!isHcCentralAdapterReady()) {
    if (localCreativeFixtureEnabled()) {
      try {
        assertLocalTestDatabase();
        const wallet = await prisma.studioWallet.findUnique({
          where: { userId: user.id },
          select: { balance: true, reservedBalance: true },
        });
        if (wallet) {
          return NextResponse.json({
            ok: true,
            availableHc: wallet.balance,
            reservedHc: wallet.reservedBalance,
            centralAvailable: false,
            ledgerOwner: "local-studio-wallet",
            transactionsAvailable: false,
            transactions: null,
            transactionsCode: "LOCAL_WALLET_CENTRAL_UNAVAILABLE",
          });
        }
      } catch {
        // The central ledger stays unavailable outside the local test database.
      }
    }
    return NextResponse.json(
      { ok: false, code: "HC_CENTRAL_ADAPTER_NOT_READY" },
      { status: 503 },
    );
  }

  try {
    const wallet = await getCentralHcWallet(centralUserId);
    const history = await readCentralActivity(centralUserId);
    return NextResponse.json({
      ok: true,
      availableHc: wallet.availableHc,
      reservedHc: wallet.reservedHc,
      centralAvailable: true,
      ledgerOwner: "homecheff-leads/HcWallet",
      transactionsAvailable: history.transactionsAvailable,
      transactions: history.transactions,
      transactionsCode: history.transactionsCode,
    });
  } catch {
    return NextResponse.json({ ok: false, code: "HC_WALLET_READ_FAILED" }, { status: 502 });
  }
}

async function readCentralActivity(centralUserId: string) {
  if (localCreativeFixtureEnabled()) {
    return {
      transactionsAvailable: false,
      transactions: null,
      transactionsCode: "LOCAL_FIXTURE_NO_CENTRAL_ACTIVITY",
    };
  }
  try {
    const view = await fetchHcCustomerActivityFromGrowth(centralUserId);
    const json = view.json as { activity?: unknown } | null;
    if (!view.ok || !json || !Array.isArray(json.activity)) {
      return {
        transactionsAvailable: false,
        transactions: null,
        transactionsCode: "CENTRAL_ACTIVITY_UNAVAILABLE",
      };
    }
    return {
      transactionsAvailable: true,
      transactions: mapGrowthCustomerActivity(json.activity),
      transactionsCode: "GROWTH_CUSTOMER_ACTIVITY",
    };
  } catch {
    return {
      transactionsAvailable: false,
      transactions: null,
      transactionsCode: "CENTRAL_ACTIVITY_UNAVAILABLE",
    };
  }
}
