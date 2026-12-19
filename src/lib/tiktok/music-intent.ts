import type { TikTokTrendingTrack } from "@/lib/tiktok/cml";
import { filterTracksByStyle, trackMatchesQuery } from "@/lib/tiktok/music-search";

export type TikTokMusicIntent = {
  matched: boolean;
  wantsTrending: boolean;
  wantsPreview: boolean;
  wantsRestore: boolean;
  keepVoiceAndSfx: boolean;
  countryCode: string;
  dateRange: "1DAY" | "7DAY" | "30DAY" | "90DAY";
  genre: string;
  mood: string | null;
  business: string | null;
  pickIndex: number | null;
  measuredTrend: boolean;
  query: string;
  style: string | null;
  season: string | null;
};

const TRENDING = /(trending|populair|viraal|viral|tiktok[- ]trend|nu trending|nu viraal)/i;
const SEARCH = /(zoek|search|muziek|nummer|song|track|vibe|music)/i;
const PREVIEW = /(horen|beluister|preview|laat mij eerst|populairste fragment)/i;
const RESTORE = /(vorige muziek|terugzetten|oorspronkelijke muziek|eerdere muziek)/i;
const KEEP = /(stemmen en geluidseffecten|dialoog.*hetzelfde|geluidseffecten hetzelfde)/i;

export function readTikTokMusicIntent(message: string): TikTokMusicIntent {
  const text = message.toLocaleLowerCase("nl");
  const wantsTrending = TRENDING.test(text) || (/tiktok/.test(text) && /(muziek|nummer|geluid|sound)/.test(text));
  const countryCode = /internationaal|wereld|global|all countries/.test(text) ? "ALL" : "NL";
  const dateRange = /vandaag|today/.test(text) ? "1DAY" : /maand|month/.test(text) ? "30DAY" : /90/.test(text) ? "90DAY" : "7DAY";
  let genre = "ALL";
  let season: string | null = null;
  let style: string | null = null;
  if (/kerst|christmas|feestdag|holiday/.test(text)) {
    genre = "HOLIDAY_MUSIC";
    season = "christmas";
  } else if (/instrumentaal|instrumental/.test(text)) genre = "INSTRUMENTAL_HIP_HOP";
  else if (/cinematic|cinematisch|soundtrack/.test(text)) {
    genre = "SOUNDTRACK";
    style = "cinematic";
  } else if (/dance|dans/.test(text)) {
    genre = "DANCE_POP";
    style = "dance";
  } else if (/romantisch|romantic|liefde|love/.test(text)) {
    genre = "R&B/SOUL";
    style = "romantic";
  } else if (/rustig|calm|zacht/.test(text)) genre = "EASY_LISTENING";
  else if (/spannend|jumpscare|horror/.test(text)) genre = "SOUNDTRACK";
  if (/reggae/.test(text)) style = "reggae";
  if (/grappig|comedy|lol|humor/.test(text)) style = "comedy";
  const business = /bakker/.test(text) ? "bakkerij" : /restaurant/.test(text) ? "restaurant" : /kapsalon|kapper/.test(text) ? "kapsalon" : /product/.test(text) ? "product" : null;
  const pick = /tweede|die 2|nummer 2/.test(text) ? 1 : /derde|die 3|nummer 3/.test(text) ? 2 : /eerste|die 1|nummer 1/.test(text) ? 0 : null;
  const musicTalk = /(muziek|nummer|song|track|sound|geluid|vibe|music|zoek|search)/.test(text);
  const wantsSearch = musicTalk && (SEARCH.test(text) || Boolean(style) || Boolean(season) || Boolean(business) || /nederland|populair|deze week/.test(text));
  return {
    matched: wantsTrending || wantsSearch || PREVIEW.test(text) || RESTORE.test(text) || KEEP.test(text) || pick != null,
    wantsTrending: wantsTrending || wantsSearch,
    wantsPreview: PREVIEW.test(text),
    wantsRestore: RESTORE.test(text),
    keepVoiceAndSfx: KEEP.test(text),
    countryCode,
    dateRange,
    genre,
    mood: /rustig/.test(text) ? "rustig" : /spannend/.test(text) ? "spannend" : /grappig/.test(text) ? "grappig" : /reggae/.test(text) ? "reggae" : null,
    business,
    pickIndex: pick,
    measuredTrend: wantsTrending,
    query: message,
    style,
    season,
  };
}

export function recommendTikTokTracks(input: {
  tracks: TikTokTrendingTrack[];
  intent: TikTokMusicIntent;
  videoDurationSec?: number | null;
  limit?: number;
}): Array<TikTokTrendingTrack & { reason: string; measured: boolean }> {
  const limit = input.limit ?? 3;
  let pool = input.tracks;
  if (input.intent.style) {
    const styled = filterTracksByStyle(pool, input.intent.style);
    if (styled.length > 0) pool = styled;
  }
  if (input.intent.season === "christmas") {
    const seasonal = pool.filter((track) => track.genres.includes("HOLIDAY_MUSIC") || trackMatchesQuery(track, "kerst christmas holiday reggae"));
    if (seasonal.length > 0) pool = seasonal;
  }
  const scored = pool.map((track) => {
    let score = 100 - track.rankPosition;
    const reasons = [`Gemeten positie ${track.rankPosition} in ${input.intent.countryCode === "NL" ? "Nederland" : "de gekozen regio"}`];
    if (input.intent.genre !== "ALL" && track.genres.includes(input.intent.genre)) {
      score += 12;
      reasons.push(`genre ${input.intent.genre}`);
    }
    if (input.intent.mood === "rustig" && track.genres.some((genre) => /EASY|CHILL|LO-FI|AMBIENT|BGM/.test(genre))) {
      score += 8;
      reasons.push("past bij een rustige productsfeer");
    }
    if (input.intent.mood === "spannend" && track.genres.some((genre) => /SOUNDTRACK|EPIC|AMBIENT/.test(genre))) {
      score += 8;
      reasons.push("past bij een spannende sfeer");
    }
    if (input.intent.style === "reggae") {
      score += 10;
      reasons.push("reggae-vibe in titel, artiest of genre");
    }
    const clip = track.trendingSongClip?.duration ?? track.duration;
    if (input.videoDurationSec && clip && clip >= Math.min(input.videoDurationSec, 8)) {
      score += 4;
      reasons.push("fragmentduur is bruikbaar voor deze video");
    }
    return { track, score, reasons };
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => ({
      ...item.track,
      measured: true,
      reason: `${item.reasons.join("; ")}. Dit is een gemeten trend, aangevuld met een creatieve aanbeveling.`,
    }));
}
