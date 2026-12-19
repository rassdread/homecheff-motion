import { NextResponse } from "next/server";
import { openTikTokMediaStream, readTikTokMediaGrant } from "@/server/tiktok/media-grant";

export const dynamic = "force-dynamic";

async function serve(token: string, includeBody: boolean) {
  const grant = await readTikTokMediaGrant(token);
  if (!grant) {
    return NextResponse.json({ error: "Not found.", code: "media_grant_invalid" }, { status: 404 });
  }
  const media = await openTikTokMediaStream(grant);
  if (!media) {
    return NextResponse.json({ error: "Not found.", code: "media_missing" }, { status: 404 });
  }
  const headers = {
    "Content-Type": media.contentType || "video/mp4",
    "Content-Length": String(media.bytes),
    "Cache-Control": "private, no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "none",
  };
  if (!includeBody) {
    return new NextResponse(null, { status: 200, headers });
  }
  return new NextResponse(media.stream as unknown as BodyInit, { status: 200, headers });
}

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  return serve(token, true);
}

export async function HEAD(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  return serve(token, false);
}
