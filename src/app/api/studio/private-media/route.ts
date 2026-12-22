import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { decideMediaAccess } from "@/lib/studio-private-media";
import { prisma } from "@/lib/prisma";
import { assetMediaResponse, mediaResponse } from "@/app/api/studio/creative-production/route";

export async function HEAD(request: Request) {
  const response = await GET(request);
  return new Response(null, { status: response.status, headers: response.headers });
}

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const url = new URL(request.url);
  const projectId = url.searchParams.get("projectId")?.trim() ?? "";
  if (!projectId) {
    return NextResponse.json({ error: "Project ontbreekt.", reason: "wrong_project" }, { status: 400 });
  }
  const project = await prisma.animationProject.findFirst({
    where: { id: projectId },
    select: { id: true, ownerId: true },
  });
  const decision = decideMediaAccess({
    ownerId: project?.ownerId ?? null,
    requesterId: user.id,
    projectId: project?.id ?? null,
    requestedProjectId: projectId,
  });
  if (!decision.allowed) {
    return NextResponse.json({ error: "Geen toegang tot dit bestand.", reason: decision.reason }, { status: 403 });
  }
  const version = Number(url.searchParams.get("version") ?? "0");
  const asset = url.searchParams.get("asset");
  if (version > 0 && asset) return assetMediaResponse(request, projectId, version, asset, user.id);
  if (version > 0) return mediaResponse(request, projectId, version, user.id);
  return NextResponse.json({
    ok: true,
    reason: decision.reason,
    playback: `/api/studio/creative-production/media?projectId=${encodeURIComponent(projectId)}`,
    migration: "Bestaande publieke blob-URL's blijven staan tot een afzonderlijk goedgekeurde migratie.",
  });
}
