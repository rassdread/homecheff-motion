import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { loadDirectorMemory } from "@/server/studio/director-memory";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const memory = await loadDirectorMemory(user.id);
  return NextResponse.json({ ok: true, memory, providerCalls: 0, hcReserved: 0, hcConsumed: 0 });
}
