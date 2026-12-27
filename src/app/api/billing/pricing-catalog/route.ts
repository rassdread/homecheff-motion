import { NextResponse } from "next/server";
import { activeActionHc } from "@/lib/studio-production-price-catalog";
import { introPricingIsActive } from "@/lib/studio-intro-pricing-catalog";
import { studioActionToCentralHcAction } from "@/server/studio-account/studio-central-hc-spend-policy";
import { listPublicPricingCatalog } from "@/server/studio-account/studio-pricing-rule-service";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const locale = url.searchParams.get("locale") ?? undefined;
  const category = url.searchParams.get("category");

  let items = await listPublicPricingCatalog(locale);

  if (introPricingIsActive()) {
    items = items.flatMap((row) => {
      const mapped = studioActionToCentralHcAction(row.actionType) ?? row.actionType;
      const hc = activeActionHc(mapped) ?? activeActionHc(row.actionType);
      if (hc == null) return [];
      return [{ ...row, creditCost: hc, isFree: hc === 0 }];
    });
  }

  if (category?.trim()) {
    items = items.filter((row) => row.category === category.trim());
  }

  return NextResponse.json(
    { ok: true, items },
    {
      status: 200,
      headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300" },
    }
  );
}
