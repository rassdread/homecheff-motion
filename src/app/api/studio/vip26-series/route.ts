import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireActiveUser } from "@/server/auth/permissions";
import { fetchHomecheffOwnerCatalog } from "@/lib/studio-px4-homecheff-catalog";
import { marketplaceSellerEligibleForSeries } from "@/lib/studio-vip26-marketplace";
import { DEFAULT_VIP26_SERIES_RULES, customerHcProtectedForVip26Production } from "@/lib/studio-vip26-series";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const linked = await prisma.user.findUnique({
    where: { id: user.id },
    select: { centralUserId: true },
  });
  const catalog = linked?.centralUserId
    ? await fetchHomecheffOwnerCatalog({ centralUserId: linked.centralUserId })
    : { ok: false as const, reason: "unresolved" as const };
  const seller = catalog.ok ? catalog.seller : undefined;
  const mapped = marketplaceSellerEligibleForSeries({
    hasSellerProfile: Boolean(seller?.hasSellerProfile),
    subscriptionActive: Boolean(seller?.subscriptionActive),
    publicActivation: DEFAULT_VIP26_SERIES_RULES.publicActivation,
  });
  return NextResponse.json({
    ok: true,
    publicActivation: false,
    source: "marketplace-seller-profile",
    seller: seller ?? null,
    eligibility: mapped,
    hc: customerHcProtectedForVip26Production(),
    firstCase: "Demy · Sweet & Salt",
    providerCalls: 0,
  });
}
