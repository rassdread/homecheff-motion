/**
 * Client-safe detection. A generative request is not a slideshow and not a reuse job.
 */

import { requestsExistingMediaOnly } from "@/lib/studio-reuse-media-request";

export function requestsGenerativeProduction(text: string): boolean {
  if (requestsExistingMediaOnly(text)) return false;
  const value = text.toLowerCase();
  return (
    value.includes("lipsync") ||
    value.includes("lip-sync") ||
    value.includes("lip sync") ||
    value.includes("vidu") ||
    value.includes("animatie") ||
    value.includes("animation") ||
    value.includes("animeren") ||
    value.includes("motion") ||
    value.includes("nieuwe stem") ||
    value.includes("genereer een stem") ||
    value.includes("generate a voice") ||
    value.includes("new voice")
  );
}

export function isComedyPreparationPrompt(text: string): boolean {
  const value = text.toLowerCase();
  return (
    value.includes("comedy") ||
    value.includes("komedie") ||
    value.includes("the journey") ||
    value.includes("blowen") ||
    value.includes("not blown") ||
    value.includes("zelf gekweekt")
  );
}
