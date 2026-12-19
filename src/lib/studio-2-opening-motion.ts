/**
 * Preparation for the first moving shot. Nothing here calls Vidu.
 * The quote and the request body use the same model, resolution and duration.
 */

import { buildViduImageToVideoRequestBody } from "@/lib/vidu-image-to-video-request";
import { q3Turbo1080Quote } from "@/lib/studio-2-vidu-quote";

export const OPENING_CLIP_SECONDS = 6;
export const OPENING_CLIP_TRIM_SECONDS = 5.6;
export const OPENING_CLIP_LABEL = "Accepteer de eerste animatie van zes seconden";

export const OPENING_CLIP_PROMPT = [
  "0 to 1 second: Rasta calmly waters the front plant. CHEFF watches happily. Water and leaves move naturally.",
  "1 to 3 seconds: DESIGNER stays offscreen. Rasta reacts only with his eyes to approaching heels.",
  "3 to 4 seconds: Rasta stops watering and tips the can back upright. The water stream thins and stops.",
  "4 to 5.6 seconds: Rasta turns his head to the right. CHEFF follows his look a moment later.",
  "Both look toward the terrace on the right. No talking mouths, no new people, no missing plants, no clothing or identity change, no camera cut.",
  "The garden stays photographic. Only the characters are stylized 3D.",
].join(" ");

export function openingClipPreparation(imageUrl = "/api/studio/approved-opening?file=terrace-result.png") {
  const request = buildViduImageToVideoRequestBody({
    imageUrl,
    prompt: OPENING_CLIP_PROMPT,
    duration: OPENING_CLIP_SECONDS,
  });
  const quote = q3Turbo1080Quote(OPENING_CLIP_SECONDS);
  return {
    sent: false as const,
    endpoint: "POST /ent/v2/img2video",
    request,
    credits: quote.credits,
    usd: quote.usd,
    startAspect: "9:16",
    startPixels: "1530×2720",
    aspectField: false,
    expectedOutput: "1080×1920",
    trimToSeconds: OPENING_CLIP_TRIM_SECONDS,
    settingsMatch: request.model === "viduq3-turbo" && request.resolution === "1080p" && request.duration === OPENING_CLIP_SECONDS && request.audio === false,
  };
}
