import { NextResponse } from "next/server";
import { requireAdmin } from "@/server/auth/permissions";
import { loadProviderCostDashboard } from "@/server/admin/provider-cost-dashboard";

export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requireAdmin();
  if (gate instanceof NextResponse) return gate;
  const dashboard = await loadProviderCostDashboard();
  return NextResponse.json({ ok: true, dashboard });
}
