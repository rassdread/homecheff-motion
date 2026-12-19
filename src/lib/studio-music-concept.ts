import type { SelectedMusic } from "@/lib/studio-selected-music";
import type { MusicStoryboard } from "@/lib/studio-music-storyboard";

export const MUSIC_CONCEPT_PROMPT_PREFIX = "creative-preset:music-concept";

export type MusicConceptRecord = {
  kind: "music-concept";
  music: SelectedMusic;
  request: string;
  storyboard: MusicStoryboard;
  references: Array<{ kind: string; id: string; name?: string }>;
  variants?: Array<{ id: string; title: string; script: string[] }>;
  platforms?: string[];
  savedAt: string;
};

export function isMusicConceptPrompt(userPrompt: string | null | undefined): boolean {
  return Boolean(userPrompt?.startsWith(MUSIC_CONCEPT_PROMPT_PREFIX));
}

export function musicConceptPrompt(conceptId: string): string {
  return `${MUSIC_CONCEPT_PROMPT_PREFIX}:${conceptId}`;
}
