export type SearchableTikTokTrack = {
  title: string;
  artist: string;
  genres: string[];
  rankPosition: number;
  commercialMusicId: string;
};

export function normalizeMusicQuery(value: string): string {
  return value.toLocaleLowerCase("nl").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const rows = a.length + 1;
  const cols = b.length + 1;
  const matrix = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let i = 0; i < rows; i += 1) matrix[i]![0] = i;
  for (let j = 0; j < cols; j += 1) matrix[0]![j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i]![j] = Math.min(
        (matrix[i - 1]![j] ?? 0) + 1,
        (matrix[i]![j - 1] ?? 0) + 1,
        (matrix[i - 1]![j - 1] ?? 0) + cost,
      );
    }
  }
  return matrix[a.length]![b.length] ?? Math.max(a.length, b.length);
}

function allowedDistance(token: string): number {
  if (token.length <= 3) return 0;
  if (token.length <= 6) return 1;
  return 2;
}

function tokenMatchesHaystack(haystack: string, token: string): boolean {
  if (!token) return true;
  if (haystack.includes(token)) return true;
  const words = haystack.split(/[^a-z0-9]+/).filter(Boolean);
  const limit = allowedDistance(token);
  return words.some((word) => word[0] === token[0] && Math.abs(word.length - token.length) <= limit && levenshtein(word, token) <= limit);
}

const QUERY_SYNONYMS: Record<string, string[]> = {
  kerst: ["kerst", "christmas", "holiday", "xmas"],
  christmas: ["christmas", "kerst", "holiday", "xmas"],
  xmas: ["xmas", "christmas", "kerst", "holiday"],
  feestdag: ["feestdag", "holiday", "christmas", "kerst"],
  holiday: ["holiday", "christmas", "kerst"],
};

function queryTokens(query: string): string[][] {
  return normalizeMusicQuery(query).split(/\s+/).filter(Boolean).map((token) => QUERY_SYNONYMS[token] ?? [token]);
}

export function trackMatchesQuery(track: SearchableTikTokTrack, query: string): boolean {
  const groups = queryTokens(query);
  if (groups.length === 0) return true;
  const haystack = normalizeMusicQuery(`${track.title} ${track.artist} ${track.genres.join(" ")}`);
  return groups.every((options) => options.some((part) => tokenMatchesHaystack(haystack, part)));
}

export function filterTracksByQuery<T extends SearchableTikTokTrack>(tracks: T[], query: string): T[] {
  return tracks.filter((track) => trackMatchesQuery(track, query));
}

const STYLE_TERMS: Record<string, string[]> = {
  comedy: ["comedy", "funny", "grappig", "lol", "humor", "joke", "meme"],
  reggae: ["reggae", "dancehall", "ska", "dub"],
  romantic: ["love", "romance", "romantic", "romantisch", "heart", "amour", "liefde"],
  christmas: ["christmas", "kerst", "xmas", "noel", "holiday", "santa", "jingle", "sinterklaas"],
  cinematic: ["cinematic", "soundtrack", "score", "epic", "film"],
  dance: ["dance", "dans", "club"],
};

export function trackMatchesStyle(track: SearchableTikTokTrack, style: keyof typeof STYLE_TERMS | string): boolean {
  const terms = STYLE_TERMS[style] ?? [style];
  const haystack = normalizeMusicQuery(`${track.title} ${track.artist} ${track.genres.join(" ")}`);
  return terms.some((term) => haystack.includes(normalizeMusicQuery(term)));
}

export function filterTracksByStyle<T extends SearchableTikTokTrack>(tracks: T[], style: string): T[] {
  return tracks.filter((track) => trackMatchesStyle(track, style));
}

export function mergeUniqueTracks<T extends SearchableTikTokTrack>(primary: T[], extra: T[]): T[] {
  const seen = new Set(primary.map((track) => track.commercialMusicId || `${track.rankPosition}-${track.title}`));
  const merged = [...primary];
  for (const track of extra) {
    const key = track.commercialMusicId || `${track.rankPosition}-${track.title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(track);
  }
  return merged;
}

export function extraGenresForSearch(query: string): string[] {
  const needle = normalizeMusicQuery(query);
  if (!needle) return [];
  const extra = new Set<string>(["ALL", "HOLIDAY_MUSIC", "POP", "REGGAE"]);
  if (/(kerst|christmas|xmas|holiday|feestdag|jingle)/.test(needle)) extra.add("HOLIDAY_MUSIC");
  if (/reggae/.test(needle)) extra.add("REGGAE");
  if (/jazz/.test(needle)) extra.add("JAZZ");
  if (/(hiphop|hip hop|rap)/.test(needle)) extra.add("HIP_HOP/RAP");
  if (/(dance|dans)/.test(needle)) extra.add("DANCE_POP");
  if (/house/.test(needle)) extra.add("HOUSE");
  if (/techno/.test(needle)) extra.add("TECHNO");
  if (/latin/.test(needle)) extra.add("LATIN");
  if (/(gospel)/.test(needle)) extra.add("GOSPEL");
  if (/(soul)/.test(needle)) extra.add("SOUL");
  if (/(funk)/.test(needle)) extra.add("FUNK");
  if (/(soundtrack|cinematic|cinematisch)/.test(needle)) extra.add("SOUNDTRACK");
  if (/(instrumentaal|instrumental)/.test(needle)) extra.add("INSTRUMENTAL_HIP_HOP");
  if (/(pop)/.test(needle)) extra.add("POP");
  if (/(comedy|funny|grappig|humor|meme)/.test(needle)) extra.add("HIP_HOP/RAP");
  return [...extra];
}

export function formatTrackDuration(full: number | null | undefined, clip: number | null | undefined, language: "nl" | "en"): string {
  const fullOk = typeof full === "number" && full > 0;
  const clipOk = typeof clip === "number" && clip > 0;
  if (fullOk && clipOk) {
    return language === "en" ? `${full}s · clip ${clip}s` : `${full}s · fragment ${clip}s`;
  }
  if (clipOk) {
    return language === "en" ? `Clip ${clip}s` : `Fragment ${clip}s`;
  }
  if (fullOk) {
    return `${full}s`;
  }
  return language === "en" ? "Duration unknown" : "Duur onbekend";
}

export function formatRankChange(change: number | null, isNew: boolean, language: "nl" | "en", periodLabel: string): string | null {
  if (isNew) return language === "en" ? `New · ${periodLabel}` : `Nieuw binnengekomen · ${periodLabel}`;
  if (change == null || change === 0) return null;
  if (change > 0) return language === "en" ? `↑ ${change} places · ${periodLabel}` : `↑ ${change} plaatsen · ${periodLabel}`;
  return language === "en" ? `↓ ${Math.abs(change)} places · ${periodLabel}` : `↓ ${Math.abs(change)} plaatsen · ${periodLabel}`;
}
