import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { streamCharacterMedia } from "@/server/studio/customer-asset-media";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

async function handle(request: Request, context: Ctx): Promise<Response> {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const { id } = await context.params;
  const url = new URL(request.url);
  return streamCharacterMedia({
    viewer: user,
    characterId: id,
    kind: url.searchParams.get("kind")?.trim() || "portrait",
    lang: url.searchParams.get("lang"),
    refId: url.searchParams.get("refId"),
    range: request.headers.get("range"),
    download: url.searchParams.get("download") === "1",
    thumb: url.searchParams.get("variant") === "thumb",
  });
}

export async function GET(request: Request, context: Ctx) {
  return handle(request, context);
}

export async function HEAD(request: Request, context: Ctx) {
  const headers = new Headers(request.headers);
  headers.set("range", "bytes=0-0");
  const response = await handle(new Request(request.url, { method: "GET", headers }), context);
  return new Response(null, { status: response.status, headers: response.headers });
}
