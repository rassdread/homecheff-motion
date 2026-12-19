/**
 * Shared shape for a prepared episode.
 * A second episode keeps the visual rules and does not invent a script.
 * Nothing here is sent to a provider. The storyboard lives in studio-2-lamp-storyboard.
 */

import type { CustomerIntent } from "@/lib/studio-2-customer-intent";

export type EpisodePayload = {
  provider: string;
  endpoint: string;
  model: string;
  resolution: string;
  seconds: number;
  audio: boolean;
  faces: number;
  sent: false;
  shotId: string;
  action: "motion" | "lipsync" | "speech";
};

export type EpisodePreparation = {
  title: string;
  script: Array<{ speaker: string; text: string }>;
  shots: Array<{
    id: string;
    title: string;
    seconds: number;
    camera: string;
    gaze: string;
    speech: string | null;
    lipsync: "none" | "one-face";
    reuse: boolean;
  }>;
  matched: string[];
  reused: string[];
  generations: string[];
  continuity: string[];
  payloads: EpisodePayload[];
  costNote: string;
};

export function isSecondEpisodeRequest(intent: Pick<CustomerIntent, "requestText" | "parts">): boolean {
  const text = intent.requestText.toLocaleLowerCase("nl");
  return /tweede aflevering|second episode/.test(text);
}

export function separateStemsRequired(input: { hasSpeech: boolean; hasMusic: boolean }): boolean {
  return input.hasSpeech && input.hasMusic;
}

/** A sequel reuses the named material. The joke stays a question, not a written line. */
export function prepareSecondEpisode(intent: Pick<CustomerIntent, "locale" | "requestText">, names: string[]): EpisodePreparation {
  const nl = intent.locale !== "en";
  const matched = names.filter((name) => /^(cheff|rasta|sergio|designer|tuin)$/i.test(name));
  return {
    title: nl ? "Tweede aflevering" : "Second episode",
    script: [],
    shots: [],
    matched,
    reused: matched,
    generations: [],
    continuity: [
      nl
        ? "Sergio's donkerblauwe jeans en zwarte zolen blijven een visuele regel, geen zin."
        : "Sergio's dark blue jeans and black soles stay a visual rule, not a line.",
    ],
    payloads: [],
    costNote: nl ? "Er is niets verzonden." : "Nothing was sent.",
  };
}
