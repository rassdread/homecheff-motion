import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireActiveUser } from "@/server/auth/permissions";
import { fetchHomecheffOwnerCatalog } from "@/lib/studio-px4-homecheff-catalog";
import { isHomeCheffOwnerEmail } from "@/lib/studio-homecheff-brand-voice";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const linked = await prisma.user.findUnique({
    where: { id: user.id },
    select: { centralUserId: true, email: true, role: true },
  });
  const centralUserId = linked?.centralUserId?.trim() ?? "";
  if (!centralUserId) return NextResponse.json({ ok: false, reason: "unresolved", items: [] });
  const url = new URL(request.url);
  const query = url.searchParams.get("q") ?? "";
  const wantsPromo = url.searchParams.get("scope") === "promo";
  const adminPromo = wantsPromo && (linked?.role === "admin" || isHomeCheffOwnerEmail(linked?.email));
  const result = await fetchHomecheffOwnerCatalog({ centralUserId, query, adminPromo });
  if (!result.ok) return NextResponse.json({ ok: false, reason: result.reason, items: [] });
  return NextResponse.json({ ok: true, items: result.items });
}
