/**
 * Sanitized body for Vidu start-end. The adapter sends this object.
 * There is no supported negative-prompt field on this route.
 */

export const VIDU_START_END_PROMPT_FALLBACK =
  "Smooth cinematic transition between the two frames, natural motion, no harsh cuts.";

export type ViduStartEndRequestBody = {
  model: string;
  images: [string, string];
  prompt: string;
  duration: number;
  resolution: string;
  audio: false;
  off_peak: false;
};

export function buildViduStartEndRequestBody(input: {
  model: string;
  startImageUrl: string;
  endImageUrl: string;
  prompt?: string | null;
  duration: number;
  resolution: string;
}): ViduStartEndRequestBody {
  return {
    model: input.model,
    images: [input.startImageUrl, input.endImageUrl],
    prompt: input.prompt?.trim() || VIDU_START_END_PROMPT_FALLBACK,
    duration: input.duration,
    resolution: input.resolution,
    audio: false,
    off_peak: false,
  };
}
