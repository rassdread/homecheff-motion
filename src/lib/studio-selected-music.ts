import { musicRightsFor, type MusicSourceKind } from "@/lib/studio-music-rights";

export const STUDIO_SELECTED_MUSIC_KEY = "hc-studio-selected-music";
export const STUDIO_MUSIC_CONCEPT_KEY = "hc-studio-music-concept";

export type SelectedMusic = {
  source: MusicSourceKind;
  title: string;
  artist: string;
  durationSeconds: number | null;
  clipDurationSeconds: number | null;
  thumbnailUrl: string | null;
  previewUrl: string | null;
  commercialMusicId: string | null;
  songClipId: string | null;
  clipKind: "trending" | "full" | null;
  rankPosition: number | null;
  countryCode: string | null;
  genre: string | null;
  dateRange: string | null;
  libraryAssetId: string | null;
  selectedAt: string;
};

export function clipSeconds(music: Pick<SelectedMusic, "clipDurationSeconds" | "durationSeconds">): number | null {
  const clip = music.clipDurationSeconds ?? music.durationSeconds;
  return typeof clip === "number" && clip > 0 ? clip : null;
}

export function musicCardPrompt(music: SelectedMusic, locale: "nl" | "en" = "nl"): string {
  const seconds = clipSeconds(music);
  if (locale === "en") {
    return seconds
      ? `You chose ${music.title}. The fragment lasts ${seconds} seconds. What do you want to make on this music?`
      : `You chose ${music.title}. What do you want to make on this music?`;
  }
  return seconds
    ? `Je hebt ${music.title} gekozen. Het fragment duurt ${seconds} seconden. Wat wil je op deze muziek maken?`
    : `Je hebt ${music.title} gekozen. Wat wil je op deze muziek maken?`;
}

export function parseSelectedMusic(raw: string | null): SelectedMusic | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as SelectedMusic;
    if (!value || typeof value.title !== "string" || typeof value.source !== "string") return null;
    return value;
  } catch {
    return null;
  }
}

export function selectedMusicFromTikTok(input: {
  title: string;
  artist: string;
  durationSeconds?: number | null;
  clipDurationSeconds?: number | null;
  thumbnailUrl?: string | null;
  previewUrl?: string | null;
  commercialMusicId?: string | null;
  songClipId?: string | null;
  clipKind?: "trending" | "full" | null;
  rankPosition?: number | null;
  countryCode?: string | null;
  genre?: string | null;
  dateRange?: string | null;
}): SelectedMusic {
  return {
    source: "tiktok_cml",
    title: input.title,
    artist: input.artist,
    durationSeconds: input.durationSeconds ?? null,
    clipDurationSeconds: input.clipDurationSeconds ?? input.durationSeconds ?? null,
    thumbnailUrl: input.thumbnailUrl ?? null,
    previewUrl: input.previewUrl ?? null,
    commercialMusicId: input.commercialMusicId ?? null,
    songClipId: input.songClipId ?? null,
    clipKind: input.clipKind ?? null,
    rankPosition: input.rankPosition ?? null,
    countryCode: input.countryCode ?? null,
    genre: input.genre ?? null,
    dateRange: input.dateRange ?? null,
    libraryAssetId: null,
    selectedAt: new Date().toISOString(),
  };
}

export function publicationPlatformsFor(music: SelectedMusic): string[] {
  return musicRightsFor(music.source).allowedPlatforms;
}

export function selectedMusicFromLibrary(input: {
  title: string;
  artist?: string;
  durationSeconds?: number | null;
  previewUrl?: string | null;
  libraryAssetId: string;
  source?: Extract<MusicSourceKind, "studio_library" | "own_upload" | "ai_generated">;
}): SelectedMusic {
  return {
    source: input.source ?? "studio_library",
    title: input.title,
    artist: input.artist ?? "",
    durationSeconds: input.durationSeconds ?? null,
    clipDurationSeconds: input.durationSeconds ?? null,
    thumbnailUrl: null,
    previewUrl: input.previewUrl ?? null,
    commercialMusicId: null,
    songClipId: null,
    clipKind: null,
    rankPosition: null,
    countryCode: null,
    genre: null,
    dateRange: null,
    libraryAssetId: input.libraryAssetId,
    selectedAt: new Date().toISOString(),
  };
}

export function rememberMusicConceptId(projectId: string | null): void {
  if (typeof window === "undefined") return;
  if (!projectId) {
    window.sessionStorage.removeItem(STUDIO_MUSIC_CONCEPT_KEY);
    window.localStorage.removeItem(STUDIO_MUSIC_CONCEPT_KEY);
    return;
  }
  window.sessionStorage.setItem(STUDIO_MUSIC_CONCEPT_KEY, projectId);
  window.localStorage.setItem(STUDIO_MUSIC_CONCEPT_KEY, projectId);
}

export function readRememberedMusicConceptId(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(STUDIO_MUSIC_CONCEPT_KEY)
    ?? window.localStorage.getItem(STUDIO_MUSIC_CONCEPT_KEY);
}

export function rememberSelectedMusic(music: SelectedMusic | null): void {
  if (typeof window === "undefined") return;
  if (!music) {
    window.sessionStorage.removeItem(STUDIO_SELECTED_MUSIC_KEY);
    window.localStorage.removeItem(STUDIO_SELECTED_MUSIC_KEY);
    return;
  }
  const raw = JSON.stringify(music);
  window.sessionStorage.setItem(STUDIO_SELECTED_MUSIC_KEY, raw);
  window.localStorage.setItem(STUDIO_SELECTED_MUSIC_KEY, raw);
}

export function readRememberedMusic(): SelectedMusic | null {
  if (typeof window === "undefined") return null;
  return parseSelectedMusic(window.sessionStorage.getItem(STUDIO_SELECTED_MUSIC_KEY))
    ?? parseSelectedMusic(window.localStorage.getItem(STUDIO_SELECTED_MUSIC_KEY));
}
