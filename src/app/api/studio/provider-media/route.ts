import { NextResponse } from "next/server";
import { readSignedProviderMediaUrl } from "@/lib/studio-provider-media";
import { downloadStudioMedia } from "@/lib/vercel-blob-config";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const privateUrl = readSignedProviderMediaUrl({
    encodedUrl: url.searchParams.get("u"),
    expiresAt: url.searchParams.get("exp"),
    signature: url.searchParams.get("sig"),
  });
  if (!privateUrl) {
    return NextResponse.json({ error: "Dit bestand is niet beschikbaar." }, { status: 401 });
  }
  const media = await downloadStudioMedia(privateUrl);
  if (!media.ok) {
    return NextResponse.json({ error: "Dit bestand is niet beschikbaar." }, { status: 404 });
  }
  const headers = new Headers();
  headers.set("Content-Type", media.headers.get("content-type") || "image/png");
  headers.set("Cache-Control", "private, max-age=60");
  return new Response(media.body, { status: 200, headers });
}
