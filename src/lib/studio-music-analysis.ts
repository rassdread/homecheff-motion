import { clipSeconds, type SelectedMusic } from "@/lib/studio-selected-music";
import { musicRightsFor } from "@/lib/studio-music-rights";

export type MusicFactKind = "official" | "measured" | "estimated" | "unknown";

export type MusicFact = {
  id: string;
  label: string;
  value: string | number | null;
  kind: MusicFactKind;
};

export type MusicAnalysis = {
  facts: MusicFact[];
  bpm: null;
  beats: [];
  chorusTimecode: null;
  previewAnalysisAllowed: boolean;
  manualMarkersAllowed: true;
};

export function analyzeSelectedMusic(music: SelectedMusic, locale: "nl" | "en" = "nl"): MusicAnalysis {
  const rights = musicRightsFor(music.source);
  const seconds = clipSeconds(music);
  const facts: MusicFact[] = [
    {
      id: "duration",
      label: locale === "en" ? "Fragment duration" : "Fragmentduur",
      value: seconds,
      kind: seconds != null ? "official" : "unknown",
    },
    {
      id: "genre",
      label: locale === "en" ? "Genre" : "Genre",
      value: music.genre,
      kind: music.genre ? "official" : "unknown",
    },
    {
      id: "rank",
      label: locale === "en" ? "Trending position" : "Trendingpositie",
      value: music.rankPosition,
      kind: music.rankPosition != null ? "official" : "unknown",
    },
    {
      id: "mood",
      label: locale === "en" ? "Mood" : "Sfeer",
      value: music.genre ? estimatedMood(music.genre, locale) : null,
      kind: music.genre ? "estimated" : "unknown",
    },
    {
      id: "bpm",
      label: "BPM",
      value: null,
      kind: "unknown",
    },
    {
      id: "beats",
      label: locale === "en" ? "Beat timestamps" : "Beat-tijdcodes",
      value: null,
      kind: "unknown",
    },
    {
      id: "chorus",
      label: locale === "en" ? "Chorus" : "Refrein",
      value: null,
      kind: "unknown",
    },
  ];
  return {
    facts,
    bpm: null,
    beats: [],
    chorusTimecode: null,
    previewAnalysisAllowed: rights.analysis.localAudioMeasurement,
    manualMarkersAllowed: true,
  };
}

function estimatedMood(genre: string, locale: "nl" | "en"): string {
  const value = genre.toUpperCase();
  if (value.includes("HOLIDAY") || value.includes("CHRISTMAS")) return locale === "en" ? "festive" : "feestelijk";
  if (value.includes("REGGAE")) return locale === "en" ? "warm and relaxed" : "warm en ontspannen";
  if (value.includes("COMEDY")) return locale === "en" ? "light" : "luchtig";
  return locale === "en" ? "follows the listed genre" : "volgt het vermelde genre";
}
