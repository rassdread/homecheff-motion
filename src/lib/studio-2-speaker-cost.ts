/**
 * Provider arithmetic for one five-second scene.
 * These are measured Vidu credits, not a customer price.
 */

import { q3Turbo1080Quote, viduLipsyncQuote } from "@/lib/comedy-cinematic-budget";

export type SpeakerSceneQuote = {
  label: string;
  motionCredits: number;
  lipsyncCredits: number;
  credits: number;
  usd: number;
  customerHc: null;
};

function scene(label: string, motions: number, speakers: number): SpeakerSceneQuote {
  const motion = q3Turbo1080Quote(5);
  const lipsync = viduLipsyncQuote(5);
  const motionCredits = motion.credits * motions;
  const lipsyncCredits = lipsync.credits * speakers;
  const credits = motionCredits + lipsyncCredits;
  return {
    label,
    motionCredits,
    lipsyncCredits,
    credits,
    usd: Math.round((motion.usd * motions + lipsync.usd * speakers) * 10000) / 10000,
    customerHc: null,
  };
}

export function fiveSecondSpeakerQuotes(): SpeakerSceneQuote[] {
  return [
    scene("Eén sprekend personage", 1, 1),
    scene("Twee losse close-ups", 2, 2),
    scene("Eén gezamenlijke beweging en twee lipsyncs", 1, 2),
    scene("Eén gezamenlijke beweging en drie lipsyncs", 1, 3),
  ];
}

export function episodeProviderUsd(episodes: number, sceneQuote: SpeakerSceneQuote): { usd: number; unknown: string[] } {
  return {
    usd: Math.round(sceneQuote.usd * episodes * 10000) / 10000,
    unknown: ["personagevoorbereiding", "segmentatie", "opslag", "stem als die nog niet bestaat"],
  };
}
