import { requestClientAccessToken } from "@/lib/tiktok/api";
import { fetchTrendingTracks, type TikTokTrendingResult, type TikTokTrendingTrack } from "@/lib/tiktok/cml";
import { readTikTokConfig } from "@/lib/tiktok/config";
import { TIKTOK_COUNTRIES, type TikTokDateRange } from "@/lib/tiktok/genres";
import { extraGenresForSearch, filterTracksByQuery, mergeUniqueTracks } from "@/lib/tiktok/music-search";

export const TIKTOK_INTERNATIONAL_SOURCE_COUNTRIES = TIKTOK_COUNTRIES
  .map((item) => item.id)
  .filter((id) => id !== "ALL");

export type TikTokCatalogResult = TikTokTrendingResult & {
  composedInternational?: boolean;
  sourceCountries?: string[];
};

type CacheEntry = {
  expiresAt: number;
  result: TikTokCatalogResult;
};

export function mergeInternationalCountryLists(
  lists: Array<{ countryCode: string; tracks: TikTokTrendingTrack[] }>,
): { tracks: TikTokTrendingTrack[]; sourceCountries: string[] } {
  let merged: TikTokTrendingTrack[] = [];
  const sourceCountries: string[] = [];
  for (const list of lists) {
    if (list.tracks.length === 0) continue;
    sourceCountries.push(list.countryCode);
    merged = mergeUniqueTracks(merged, list.tracks);
  }
  return {
    tracks: merged.map((track, index) => ({ ...track, rankPosition: index + 1 })),
    sourceCountries,
  };
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const RATE_LIMIT = 50;
const RATE_WINDOW_MS = 60_000;

const cache = new Map<string, CacheEntry>();
const requestTimes: number[] = [];
let cachedToken: { value: string; expiresAt: number } | null = null;
let apiRequestCount = 0;

function cacheKey(countryCode: string, genre: string, dateRange: string): string {
  return `${countryCode}|${genre}|${dateRange}`;
}

function pruneRateWindow(now = Date.now()) {
  while (requestTimes.length > 0 && now - (requestTimes[0] ?? 0) > RATE_WINDOW_MS) {
    requestTimes.shift();
  }
}

export function tiktokCatalogApiRequestCount(): number {
  return apiRequestCount;
}

export function resetTikTokCatalogCacheForTests() {
  cache.clear();
  requestTimes.length = 0;
  cachedToken = null;
  apiRequestCount = 0;
}

async function clientToken() {
  if (cachedToken && cachedToken.expiresAt - Date.now() > 60_000) return cachedToken.value;
  const result = await requestClientAccessToken(readTikTokConfig());
  apiRequestCount += 1;
  if (!result.ok || !result.accessToken) {
    throw Object.assign(new Error(result.errorCode || "client_token_failed"), { httpStatus: result.httpStatus, errorCode: result.errorCode });
  }
  cachedToken = { value: result.accessToken, expiresAt: Date.now() + ((result.expiresIn ?? 7200) * 1000) };
  return result.accessToken;
}

async function waitForRateSlot() {
  pruneRateWindow();
  if (requestTimes.length < RATE_LIMIT) return;
  const waitMs = RATE_WINDOW_MS - (Date.now() - (requestTimes[0] ?? Date.now())) + 25;
  await new Promise((resolve) => setTimeout(resolve, Math.max(waitMs, 25)));
  pruneRateWindow();
}

async function fetchCountryCatalog(input: {
  countryCode: string;
  genre: string;
  dateRange: TikTokDateRange;
}): Promise<TikTokCatalogResult> {
  await waitForRateSlot();
  const token = await clientToken();
  requestTimes.push(Date.now());
  apiRequestCount += 1;
  return fetchTrendingTracks({
    clientAccessToken: token,
    countryCode: input.countryCode,
    genre: input.genre,
    dateRange: input.dateRange,
  });
}

async function composeInternationalCatalog(input: {
  genre: string;
  dateRange: TikTokDateRange;
}): Promise<TikTokCatalogResult & { cached: boolean }> {
  const lists: Array<{ countryCode: string; tracks: TikTokTrendingTrack[] }> = [];
  let anyOk = false;
  let allCached = true;
  let last: (TikTokCatalogResult & { cached: boolean }) | null = null;
  for (const countryCode of TIKTOK_INTERNATIONAL_SOURCE_COUNTRIES) {
    const result = await getCachedTrendingTracks({
      countryCode,
      genre: input.genre,
      dateRange: input.dateRange,
    });
    last = result;
    allCached = allCached && result.cached;
    if (result.ok) {
      anyOk = true;
      lists.push({ countryCode, tracks: result.tracks });
    }
  }
  const composed = mergeInternationalCountryLists(lists);
  return {
    ok: anyOk,
    httpStatus: anyOk ? 200 : (last?.httpStatus ?? 502),
    errorCode: anyOk ? null : (last?.errorCode ?? "trending_unavailable"),
    tracks: composed.tracks,
    countryCode: "ALL",
    genre: input.genre,
    dateRange: input.dateRange,
    composedInternational: true,
    sourceCountries: composed.sourceCountries,
    cached: allCached,
  };
}

export async function getCachedTrendingTracks(input: {
  countryCode: string;
  genre: string;
  dateRange: TikTokDateRange;
}): Promise<TikTokCatalogResult & { cached: boolean }> {
  const key = cacheKey(input.countryCode, input.genre, input.dateRange);
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return { ...hit.result, cached: true };
  }
  const result = await fetchCountryCatalog(input);
  if (input.countryCode === "ALL" && result.tracks.length === 0) {
    const composed = await composeInternationalCatalog({
      genre: input.genre,
      dateRange: input.dateRange,
    });
    if (composed.ok) {
      cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, result: composed });
    }
    return composed;
  }
  if (result.ok) {
    cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, result });
  }
  return { ...result, cached: false };
}

export async function searchTrendingCatalog(input: {
  countryCode: string;
  genre: string;
  dateRange: TikTokDateRange;
  query?: string;
}): Promise<TikTokCatalogResult & { cached: boolean; searchedGenres: string[] }> {
  const query = input.query?.trim() ?? "";
  const genres = [input.genre];
  if (query) {
    for (const genre of extraGenresForSearch(query)) {
      if (!genres.includes(genre)) genres.push(genre);
    }
    if (input.genre !== "ALL" && !genres.includes("ALL")) genres.push("ALL");
  }
  const searchedGenres = genres.slice(0, 6);
  let merged: TikTokTrendingTrack[] = [];
  let last: TikTokCatalogResult & { cached: boolean } | null = null;
  let allCached = true;
  let composedInternational = false;
  const sourceCountries = new Set<string>();
  for (const genre of searchedGenres) {
    const result = await getCachedTrendingTracks({
      countryCode: input.countryCode,
      genre,
      dateRange: input.dateRange,
    });
    last = result;
    allCached = allCached && result.cached;
    composedInternational = composedInternational || result.composedInternational === true;
    for (const country of result.sourceCountries ?? []) sourceCountries.add(country);
    merged = mergeUniqueTracks(merged, result.tracks);
    if (!result.ok && genre === input.genre) {
      return { ...result, searchedGenres };
    }
  }
  const tracks = query ? filterTracksByQuery(merged, query) : merged;
  return {
    ok: last?.ok ?? false,
    httpStatus: last?.httpStatus ?? 502,
    errorCode: last?.errorCode ?? null,
    tracks,
    countryCode: input.countryCode,
    genre: input.genre,
    dateRange: input.dateRange,
    cached: allCached,
    searchedGenres,
    composedInternational,
    sourceCountries: [...sourceCountries],
  };
}
