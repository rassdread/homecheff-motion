import { NextResponse } from "next/server";
import { requireTikTokInternalUser } from "@/server/tiktok/access";
import { applyLookback, fastestRisers, tracksFittingVideo } from "@/lib/tiktok/cml";
import { searchTrendingCatalog, tiktokCatalogApiRequestCount } from "@/lib/tiktok/catalog";
import { tiktokConfigReady } from "@/lib/tiktok/config";
import { isSupportedCountry, isSupportedDateRange, isSupportedGenre, type TikTokDateRange } from "@/lib/tiktok/genres";
import { readTikTokMusicIntent, recommendTikTokTracks } from "@/lib/tiktok/music-intent";
import { mergeUniqueTracks } from "@/lib/tiktok/music-search";

function lookbackDays(dateRange: TikTokDateRange): number {
  if (dateRange === "1DAY") return 1;
  if (dateRange === "30DAY") return 30;
  if (dateRange === "90DAY") return 90;
  return 7;
}

export async function GET(request: Request) {
  const user = await requireTikTokInternalUser();
  if (user instanceof NextResponse) return user;
  if (!tiktokConfigReady()) {
    return NextResponse.json({ ok: false, errorCode: "tiktok_not_configured", tracks: [] }, { status: 503 });
  }
  const url = new URL(request.url);
  const intentMessage = url.searchParams.get("q");
  const intent = intentMessage ? readTikTokMusicIntent(intentMessage) : null;
  const countryCode = (url.searchParams.get("country_code") || intent?.countryCode || "NL").toUpperCase();
  const genre = url.searchParams.get("genre") || intent?.genre || "ALL";
  const dateRangeRaw = url.searchParams.get("date_range") || intent?.dateRange || "7DAY";
  const view = url.searchParams.get("view") || "list";
  const search = url.searchParams.get("search") || "";
  if (!isSupportedCountry(countryCode)) {
    return NextResponse.json({ ok: false, errorCode: "invalid_params", tracks: [] }, { status: 400 });
  }
  if (!isSupportedGenre(genre) && genre !== "ALL") {
    return NextResponse.json({ ok: false, errorCode: "invalid_params", tracks: [] }, { status: 400 });
  }
  if (!isSupportedDateRange(dateRangeRaw)) {
    return NextResponse.json({ ok: false, errorCode: "invalid_params", tracks: [] }, { status: 400 });
  }
  try {
    const intentQuery = intent?.style === "comedy"
      ? "comedy"
      : intent?.style === "reggae"
        ? "reggae"
        : intent?.season === "christmas"
          ? "christmas"
          : "";
    const result = await searchTrendingCatalog({
      countryCode,
      genre,
      dateRange: dateRangeRaw,
      query: search,
    });
    let catalogTracks = result.tracks;
    let searchedGenres = result.searchedGenres;
    if (!search && intentQuery) {
      const extra = await searchTrendingCatalog({
        countryCode,
        genre: "ALL",
        dateRange: dateRangeRaw,
        query: intentQuery,
      });
      catalogTracks = mergeUniqueTracks(catalogTracks, extra.tracks);
      searchedGenres = [...new Set([...(searchedGenres ?? []), ...(extra.searchedGenres ?? [])])];
    }
    const lookedBack = applyLookback(catalogTracks, lookbackDays(dateRangeRaw));
    const videoDurationSec = Number(url.searchParams.get("video_duration") || "46");
    const tracks = view === "risers"
      ? fastestRisers(lookedBack)
      : view === "fit"
        ? tracksFittingVideo(lookedBack, Number.isFinite(videoDurationSec) ? videoDurationSec : 46)
        : lookedBack;
    const suggestions = intent?.wantsTrending
      ? recommendTikTokTracks({ tracks: lookedBack, intent, videoDurationSec, limit: 5 })
      : [];
    return NextResponse.json({
      ok: result.ok,
      httpStatus: result.httpStatus,
      errorCode: result.errorCode,
      countryCode: result.countryCode,
      genre: result.genre,
      dateRange: result.dateRange,
      view,
      search,
      searchedGenres,
      cached: result.cached,
      composedInternational: result.composedInternational === true,
      sourceCountries: result.sourceCountries ?? [],
      tracks,
      suggestions,
      measured: true,
      source: "tiktok-cml",
      apiRequestCount: tiktokCatalogApiRequestCount(),
    }, { status: result.ok ? 200 : result.httpStatus || 502 });
  } catch (error) {
    const err = error as { httpStatus?: number; errorCode?: string };
    return NextResponse.json({
      ok: false,
      httpStatus: err.httpStatus ?? 502,
      errorCode: err.errorCode || "trending_unavailable",
      tracks: [],
      suggestions: [],
    }, { status: 502 });
  }
}
