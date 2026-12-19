import { NextResponse } from "next/server";
import { requireTikTokInternalUser } from "@/server/tiktok/access";
import type { TikTokMusicChoice } from "@/lib/tiktok/export-policy";
import { readTikTokMusicChoice, saveTikTokMusicChoice } from "@/server/tiktok/store";

export async function GET(request: Request) {
  const user = await requireTikTokInternalUser();
  if (user instanceof NextResponse) return user;
  const projectId = new URL(request.url).searchParams.get("projectId") || "default";
  const choice = await readTikTokMusicChoice(user.id, projectId);
  return NextResponse.json({ ok: true, choice });
}

export async function POST(request: Request) {
  const user = await requireTikTokInternalUser();
  if (user instanceof NextResponse) return user;
  const body = (await request.json().catch(() => null)) as { projectId?: string; choice?: TikTokMusicChoice | null } | null;
  const projectId = body?.projectId || "default";
  if (body?.choice && (!body.choice.songClipId || body.choice.songClipId === "-1")) {
    return NextResponse.json({ ok: false, errorCode: "invalid_song_clip_id" }, { status: 400 });
  }
  await saveTikTokMusicChoice(user.id, projectId, body?.choice ?? null);
  return NextResponse.json({ ok: true, choice: body?.choice ?? null });
}
