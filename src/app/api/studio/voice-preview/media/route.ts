import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { streamVoicePreviewMedia } from "@/server/studio/customer-asset-media";

export const runtime = "nodejs";

async function handle(request: Request): Promise<Response> {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const url = new URL(request.url);
  const voiceId = url.searchParams.get("voiceId")?.trim() ?? "";
  const hash = url.searchParams.get("hash")?.trim() ?? "";
  if (!voiceId || !hash) {
    return NextResponse.json({ error: "Dit bestand is niet beschikbaar." }, { status: 400 });
  }
  return streamVoicePreviewMedia({
    voiceId,
    hash,
    range: request.headers.get("range"),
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
