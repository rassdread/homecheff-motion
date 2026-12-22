import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { streamOwnedMedia } from "@/server/studio/owned-media";

export const runtime = "nodejs";

async function handle(request: Request): Promise<Response> {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const url = new URL(request.url);
  const projectId = url.searchParams.get("projectId")?.trim() ?? "";
  const kind = url.searchParams.get("kind")?.trim() ?? "";
  const id = url.searchParams.get("id")?.trim() ?? "";
  if (!projectId || !kind || !id) {
    return NextResponse.json({ error: "Dit bestand is niet beschikbaar." }, { status: 400 });
  }
  return streamOwnedMedia({
    ownerId: user.id,
    projectId,
    kind,
    id,
    range: request.headers.get("range"),
    download: url.searchParams.get("download") === "1",
  });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function HEAD(request: Request) {
  const headers = new Headers(request.headers);
  headers.set("range", "bytes=0-0");
  const response = await handle(new Request(request.url, { method: "GET", headers }));
  return new Response(null, { status: response.status, headers: response.headers });
}
