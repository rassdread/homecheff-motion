/**
 * Offline body for the documented reference-to-video call.
 * Live execution stays off. This module does not read API keys or call Vidu.
 *
 * Official contract checked 2026-12-15:
 * https://platform.vidu.com/docs/api-reference/video-models/vidu-q2/reference-to-video
 * https://platform.vidu.com/docs/overview/pricing
 */

export const VIDU_REFERENCE_ENDPOINT = "POST /ent/v2/reference2video";
export const VIDU_REFERENCE_MODEL = "viduq2";
export const VIDU_REFERENCE_MAX_IMAGES = 7;

export type ReferenceRole =
  | "identity"
  | "face"
  | "body"
  | "hair"
  | "clothing"
  | "accessory"
  | "product"
  | "location"
  | "style";

export type ReferenceInput = {
  url: string;
  role: ReferenceRole;
  characterId?: string | null;
};

export type ViduReferenceRequest = {
  live: false;
  endpoint: typeof VIDU_REFERENCE_ENDPOINT;
  body: {
    model: typeof VIDU_REFERENCE_MODEL;
    images: string[];
    prompt: string;
    duration: number;
    resolution: "720p";
    audio: false;
  };
  unsupported: string[];
};

export function reference2VideoLiveEnabled(): boolean {
  return false;
}

/** Q2 image-to-video and start-end, 720p. First second 8, second second 10, then 10 per second. */
export function documentedQ2Turbo720Credits(seconds: number): number | null {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 10) return null;
  let credits = 8;
  if (seconds >= 2) credits += 10;
  if (seconds > 2) credits += 10 * (seconds - 2);
  return credits;
}

/** Q2 reference-to-video, 720p. First second 25, then 5 per additional second. */
export function documentedQ2Reference720Credits(seconds: number): number | null {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 10) return null;
  return 25 + 5 * (seconds - 1);
}

export function documentedCreditUsd(credits: number): number {
  return Math.round(credits * 0.005 * 1000) / 1000;
}

export function buildViduReferenceToVideoRequest(input: {
  references: ReferenceInput[];
  action: string;
  duration?: number;
}): ViduReferenceRequest {
  const duration = input.duration ?? 5;
  const usable = input.references.filter((ref) => ref.url.trim().startsWith("http"));
  const kept = usable.slice(0, VIDU_REFERENCE_MAX_IMAGES);
  const overflow = usable.slice(VIDU_REFERENCE_MAX_IMAGES);
  const unsupported = [
    ...overflow.map((ref) => `${ref.role} exceeds the documented limit of ${VIDU_REFERENCE_MAX_IMAGES} images`),
  ];
  const prompt = [
    input.action.trim(),
    ...kept.map((ref, index) => {
      const who = ref.characterId ? ` for character ${ref.characterId}` : "";
      return `@${index + 1} is the ${ref.role} reference${who}. Do not treat it as a different person.`;
    }),
    "The provider has no separate clothing, hair or accessory field. Role text does not prove a visual lock.",
  ]
    .filter(Boolean)
    .join("\n");
  return {
    live: false,
    endpoint: VIDU_REFERENCE_ENDPOINT,
    body: {
      model: VIDU_REFERENCE_MODEL,
      images: kept.map((ref) => ref.url),
      prompt,
      duration,
      resolution: "720p",
      audio: false,
    },
    unsupported,
  };
}
