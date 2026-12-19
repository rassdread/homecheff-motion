import { TIKTOK_TRENDING_URL, sanitizeTikTokError } from "@/lib/tiktok/config";
import { encodeTikTokGenre, type TikTokDateRange } from "@/lib/tiktok/genres";

export type TikTokSongClip = {
  songClipId: string;
  previewUrl: string | null;
  duration: number | null;
};

export type TikTokTrendingTrack = {
  commercialMusicId: string;
  title: string;
  artist: string;
  duration: number | null;
  thumbnailUrl: string | null;
  previewUrl: string | null;
  genres: string[];
  rankPosition: number;
  rankChange: number | null;
  rankChangeDays: number | null;
  isNewEntry: boolean;
  trendingHistory: Array<{ date: string; rank: number | null }>;
  fullDurationSongClip: TikTokSongClip | null;
  trendingSongClip: TikTokSongClip | null;
};

export type TikTokTrendingResult = {
  ok: boolean;
  httpStatus: number;
  errorCode: string | null;
  tracks: TikTokTrendingTrack[];
  countryCode: string;
  genre: string;
  dateRange: TikTokDateRange;
};

function validClipId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === "-1" || trimmed === "0") return null;
  return trimmed;
}

function parseClip(raw: unknown): TikTokSongClip | null {
  if (!raw || typeof raw !== "object") return null;
  const clip = raw as { song_clip_id?: unknown; preview_url?: unknown; duration?: unknown };
  const songClipId = validClipId(clip.song_clip_id);
  if (!songClipId) return null;
  return {
    songClipId,
    previewUrl: typeof clip.preview_url === "string" ? clip.preview_url : null,
    duration: typeof clip.duration === "number" ? clip.duration : null,
  };
}

function historySorted(history: Array<{ date: string; rank: number | null }>): Array<{ date: string; rank: number | null }> {
  return history.slice().sort((a, b) => b.date.localeCompare(a.date));
}

export function rankChangeFromHistory(
  history: Array<{ date: string; rank: number | null }>,
  current: number,
  lookbackDays = 7,
): { change: number | null; days: number | null; isNew: boolean } {
  const sorted = historySorted(history);
  if (sorted.length === 0) return { change: null, days: null, isNew: false };
  const latest = sorted[0];
  const older = sorted[Math.min(lookbackDays, sorted.length - 1)] ?? sorted[sorted.length - 1];
  if (!older) return { change: null, days: null, isNew: false };
  const days = Math.max(1, sorted.findIndex((item) => item.date === older.date));
  if (older.rank == null && current > 0) {
    return { change: null, days: days || lookbackDays, isNew: true };
  }
  if (older.rank == null) return { change: null, days: null, isNew: false };
  void latest;
  return { change: older.rank - current, days: days || lookbackDays, isNew: false };
}

export function parseTrendingTracks(list: unknown): TikTokTrendingTrack[] {
  if (!Array.isArray(list)) return [];
  const tracks: TikTokTrendingTrack[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const trendingSongClip = parseClip(row.trending_song_clip);
    const fullDurationSongClip = parseClip(row.full_duration_song_clip);
    if (!trendingSongClip && !fullDurationSongClip) continue;
    const historyRaw = Array.isArray(row.trending_history) ? row.trending_history : [];
    const trendingHistory = historyRaw.flatMap((entry) => {
      if (!entry || typeof entry !== "object") return [];
      const point = entry as { date?: unknown; rank_position_daily?: unknown };
      if (typeof point.date !== "string") return [];
      const rank = point.rank_position_daily === "NULL" || point.rank_position_daily == null
        ? null
        : Number(point.rank_position_daily);
      return [{ date: point.date, rank: Number.isFinite(rank) ? rank : null }];
    });
    const rankPosition = Number(row.rank_position);
    const resolvedRank = Number.isFinite(rankPosition) ? rankPosition : tracks.length + 1;
    const movement = rankChangeFromHistory(trendingHistory, resolvedRank, 7);
    tracks.push({
      commercialMusicId: String(row.commercial_music_id ?? ""),
      title: String(row.commercial_music_name ?? ""),
      artist: String(row.artist ?? ""),
      duration: typeof row.duration === "number" && row.duration > 0 ? row.duration : null,
      thumbnailUrl: typeof row.thumbnail_url === "string" ? row.thumbnail_url : null,
      previewUrl: typeof row.preview_url === "string" ? row.preview_url : trendingSongClip?.previewUrl ?? fullDurationSongClip?.previewUrl ?? null,
      genres: Array.isArray(row.genres) ? row.genres.filter((genre): genre is string => typeof genre === "string") : [],
      rankPosition: resolvedRank,
      rankChange: movement.change,
      rankChangeDays: movement.days,
      isNewEntry: movement.isNew,
      trendingHistory,
      fullDurationSongClip,
      trendingSongClip,
    });
  }
  return tracks;
}

export async function fetchTrendingTracks(input: {
  clientAccessToken: string;
  countryCode?: string;
  genre?: string;
  dateRange?: TikTokDateRange;
}): Promise<TikTokTrendingResult> {
  const countryCode = input.countryCode || "NL";
  const genre = input.genre || "ALL";
  const dateRange = input.dateRange || "7DAY";
  const url = `${TIKTOK_TRENDING_URL}?country_code=${encodeURIComponent(countryCode)}&genre=${encodeTikTokGenre(genre)}&date_range=${encodeURIComponent(dateRange)}`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${input.clientAccessToken}` },
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => ({}))) as {
    data?: { list?: unknown };
    error?: { code?: string; message?: string };
  };
  const errorCode = payload.error?.code && payload.error.code !== "ok" ? payload.error.code : null;
  return {
    ok: response.ok && !errorCode,
    httpStatus: response.status,
    errorCode: errorCode ? sanitizeTikTokError({ code: errorCode, status: response.status }).code : null,
    tracks: errorCode ? [] : parseTrendingTracks(payload.data?.list),
    countryCode,
    genre,
    dateRange,
  };
}

export function fastestRisers(tracks: TikTokTrendingTrack[]): TikTokTrendingTrack[] {
  return tracks
    .filter((track) => track.isNewEntry || (track.rankChange != null && track.rankChange > 0))
    .slice()
    .sort((a, b) => {
      if (a.isNewEntry !== b.isNewEntry) return a.isNewEntry ? -1 : 1;
      return (b.rankChange ?? 0) - (a.rankChange ?? 0);
    });
}

export function applyLookback(tracks: TikTokTrendingTrack[], lookbackDays: number): TikTokTrendingTrack[] {
  return tracks.map((track) => {
    const movement = rankChangeFromHistory(track.trendingHistory, track.rankPosition, lookbackDays);
    return { ...track, rankChange: movement.change, rankChangeDays: movement.days, isNewEntry: movement.isNew };
  });
}

export function tracksFittingVideo(tracks: TikTokTrendingTrack[], videoDurationSec: number): TikTokTrendingTrack[] {
  return tracks.slice().sort((a, b) => {
    const durationA = a.trendingSongClip?.duration ?? a.duration ?? 0;
    const durationB = b.trendingSongClip?.duration ?? b.duration ?? 0;
    const fitA = durationA >= videoDurationSec ? 0 : 1;
    const fitB = durationB >= videoDurationSec ? 0 : 1;
    if (fitA !== fitB) return fitA - fitB;
    return a.rankPosition - b.rankPosition;
  });
}
