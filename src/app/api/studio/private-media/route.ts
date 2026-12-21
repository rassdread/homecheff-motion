import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { decideMediaAccess } from "@/lib/studio-private-media";

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const url = new URL(request.url);
  const ownerId = url.searchParams.get("ownerId");
  const projectId = url.searchParams.get("projectId");
  const decision = decideMediaAccess({
    ownerId,
    requesterId: user.id,
    projectId,
    requestedProjectId: projectId,
  });
  if (!decision.allowed) {
    return NextResponse.json({ error: "Geen toegang tot dit bestand.", reason: decision.reason }, { status: 403 });
  }
  return NextResponse.json({
    ok: true,
    reason: decision.reason,
    migration: "Bestaande publieke blob-URL's blijven staan tot een afzonderlijk goedgekeurde migratie.",
  });
}
