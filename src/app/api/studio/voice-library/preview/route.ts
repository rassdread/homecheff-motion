import { NextResponse } from "next/server";
import { fetchElevenLabsSharedVoices } from "@/lib/studio-voice-shared-catalog";
import {
  isDirectlyPlayablePreviewUrl,
  isElevenLabsPreviewApiUrl,
} from "@/lib/studio-voice-preview-url";
import { requireActiveUser } from "@/server/auth/permissions";

const VOICE_ID = /^[A-Za-z0-9]{10,40}$/;

async function resolvePreviewUrl(apiKey: string, voiceId: string): Promise<string> {
  const shared = await fetch(`https://api.elevenlabs.io/v1/shared-voices/${voiceId}`, {
    headers: { "xi-api-key": apiKey },
    cache: "no-store",
  });
  if (shared.ok) {
    const body = (await shared.json()) as { preview_url?: unknown };
    if (typeof body.preview_url === "string" && body.preview_url.trim()) {
      return body.preview_url.trim();
    }
  }

  const searched = await fetchElevenLabsSharedVoices(apiKey, {
    search: voiceId,
    maxVoices: 5,
    pageSize: 5,
  });
  const match = searched.voices.find((voice) => voice.id === voiceId);
  return match?.previewUrl?.trim() ?? "";
}

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) {
    return user;
  }

  const voiceId = new URL(request.url).searchParams.get("voiceId")?.trim() ?? "";
  if (!VOICE_ID.test(voiceId)) {
    return NextResponse.json({ error: "VOICE_ID_REQUIRED" }, { status: 400 });
  }

  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({ error: "VOICE_LIBRARY_UNAVAILABLE" }, { status: 503 });
  }

  const previewUrl = await resolvePreviewUrl(apiKey, voiceId);
  if (isDirectlyPlayablePreviewUrl(previewUrl)) {
    return NextResponse.redirect(previewUrl, 302);
  }
  if (!isElevenLabsPreviewApiUrl(previewUrl)) {
    return NextResponse.json({ error: "VOICE_PREVIEW_UNAVAILABLE" }, { status: 404 });
  }

  const audio = await fetch(previewUrl, { cache: "no-store" });
  if (!audio.ok || !(audio.headers.get("content-type") ?? "").includes("audio")) {
    return NextResponse.json({ error: "VOICE_PREVIEW_UNAVAILABLE" }, { status: 502 });
  }
  return new NextResponse(await audio.arrayBuffer(), {
    headers: {
      "content-type": "audio/mpeg",
      "cache-control": "private, max-age=3600",
    },
  });
}
