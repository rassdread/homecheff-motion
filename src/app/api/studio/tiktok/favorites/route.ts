import { NextResponse } from "next/server";
import { requireTikTokInternalUser } from "@/server/tiktok/access";
import { readTikTokFavoriteStore, saveTikTokFavorites, type TikTokFavoriteRecord } from "@/server/tiktok/store";

function asTrack(value: unknown): TikTokFavoriteRecord | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<TikTokFavoriteRecord>;
  if (typeof row.commercialMusicId !== "string" || !row.commercialMusicId) return null;
  return {
    commercialMusicId: row.commercialMusicId,
    title: typeof row.title === "string" ? row.title : "Onbekend nummer",
    artist: typeof row.artist === "string" ? row.artist : "Onbekende artiest",
    duration: typeof row.duration === "number" ? row.duration : null,
    thumbnailUrl: typeof row.thumbnailUrl === "string" ? row.thumbnailUrl : null,
    previewUrl: typeof row.previewUrl === "string" ? row.previewUrl : null,
    genres: Array.isArray(row.genres) ? row.genres.filter((genre): genre is string => typeof genre === "string") : [],
    rankPosition: typeof row.rankPosition === "number" ? row.rankPosition : 0,
    rankChange: typeof row.rankChange === "number" ? row.rankChange : null,
    rankChangeDays: typeof row.rankChangeDays === "number" ? row.rankChangeDays : null,
    isNewEntry: row.isNewEntry === true,
    trendingHistory: Array.isArray(row.trendingHistory) ? row.trendingHistory : [],
    fullDurationSongClip: row.fullDurationSongClip ?? null,
    trendingSongClip: row.trendingSongClip ?? null,
  };
}

export async function GET() {
  const user = await requireTikTokInternalUser();
  if (user instanceof NextResponse) return user;
  const stored = await readTikTokFavoriteStore(user.id);
  return NextResponse.json({ ok: true, favorites: stored.ids, tracks: stored.tracks });
}

export async function POST(request: Request) {
  const user = await requireTikTokInternalUser();
  if (user instanceof NextResponse) return user;
  const body = (await request.json().catch(() => null)) as { favorites?: unknown; toggleId?: unknown; track?: unknown } | null;
  const current = await readTikTokFavoriteStore(user.id);
  let next = current.ids;
  let tracks = current.tracks;
  const snapshot = asTrack(body?.track);
  if (typeof body?.toggleId === "string" && body.toggleId) {
    next = current.ids.includes(body.toggleId) ? current.ids.filter((id) => id !== body.toggleId) : [...current.ids, body.toggleId];
    tracks = current.tracks.filter((track) => track.commercialMusicId !== body.toggleId);
    if (!current.ids.includes(body.toggleId) && snapshot) tracks = [...tracks, snapshot];
  } else if (Array.isArray(body?.favorites)) {
    next = body.favorites.filter((item): item is string => typeof item === "string");
    tracks = current.tracks.filter((track) => next.includes(track.commercialMusicId));
  }
  const favorites = await saveTikTokFavorites(user.id, next, undefined, tracks);
  const stored = await readTikTokFavoriteStore(user.id);
  return NextResponse.json({ ok: true, favorites, tracks: stored.tracks });
}
