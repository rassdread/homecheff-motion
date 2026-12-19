/**
 * One prepared photoreal face edit for Sergio.
 * Same edits route as the CHEFF and Rasta masters. This module does not call a provider.
 */

import { decideImageCommercial } from "@/lib/image-edit-commercial";
import { IMAGE_EDIT_USD_PER_TOKEN } from "@/lib/internal-reference-edit";
import { LIVE_IMAGE_MODEL, openAiImageEditSupportsInputFidelity, openAiImageEditSupportsMultiReference } from "@/lib/openai-image-generation";

/** The CHEFF edit billed 726 prompt characters as 176 text tokens. */
const MEASURED_EDIT_CHARS_PER_TEXT_TOKEN = 726 / 176;
/** Measured output of one 1536×2304 quality-max edit. */
export const SERGIO_FACE_OUTPUT_TOKENS = 8508;

export const SERGIO_FACE_SIZE = "1536x2304";
export const SERGIO_FACE_QUALITY = "max";

const PROMPT = [
  "Create one photorealistic head-and-shoulders portrait of the same real adult man, ready for a professional promotional film.",
  "The first photograph is only the anatomical face lock: exact proportions, eyes, nose, lips, mouth corners, skin texture and age, with a relaxed closed mouth.",
  "Do not copy that photograph's hoodie, chair, room, warm evening light, loose curls or informal beard.",
  "Take the groomed curly hair, trimmed beard and professional appearance from the later photographs.",
  "The shirt is only the dark polo from the plain-wall photograph.",
  "The bridge photograph is a body crop with the head and every other person removed. Use it only for build, and do not copy its white shirt.",
  "Sunglasses, visible teeth, other people and wide-angle distortion are not part of the result.",
  "Keep his real age and skin. Do not beautify, rejuvenate, smooth the skin, slim the face or turn him into a cartoon or mascot.",
  "Front view, even light, plain background, full chin, mouth unobstructed and large enough for later lip sync.",
  "No text, no watermark, no street, no mascot and no second person.",
].join(" ");

export type SergioFaceSource = {
  file: string;
  role: "primary" | "supporting" | "held";
  width: number;
  height: number;
  sends: boolean;
  reason: string;
};

const SOURCES: SergioFaceSource[] = [
  {
    file: "sergio-face-close.jpg",
    role: "primary",
    width: 768,
    height: 1024,
    sends: true,
    reason: "Anatomische lock: ogen, neus, lippen, mondhoeken, verhoudingen en gesloten mond. Hoodie, achtergrond, avondlicht en informele haar- en baardstijl gaan niet mee.",
  },
  {
    file: "sergio-wall-full.jpg",
    role: "supporting",
    width: 576,
    height: 1024,
    sends: true,
    reason: "Verzorgde uitstraling, geknipt haar, bijgehouden baard en nette kleding. Het gezicht is te klein voor de anatomie.",
  },
  {
    file: "sergio-indoor-full.jpg",
    role: "supporting",
    width: 576,
    height: 1024,
    sends: true,
    reason: "Tweede frontale foto zonder zonnebril. Bevestigt ogen, haar en baard. De mond is een lichte glimlach en wordt niet overgenomen.",
  },
  {
    file: "sergio-coast-white.jpg",
    role: "supporting",
    width: 1024,
    height: 768,
    sends: true,
    reason: "Dichtstbijzijnde frontale haar, neus, mond en baard. De zonnebril dekt de ogen en gaat niet mee.",
  },
  {
    file: "sergio-coast-profile.jpg",
    role: "supporting",
    width: 788,
    height: 1024,
    sends: true,
    reason: "Driekwart voor kaak, neus en haarlijn. De zonnebril gaat niet mee.",
  },
  {
    file: "sergio-mountain-green.jpg",
    role: "supporting",
    width: 768,
    height: 1024,
    sends: true,
    reason: "Extra haar- en baardstructuur van dichtbij. Gekanteld en met zonnebril.",
  },
  {
    file: "sergio-harbor-full.jpg",
    role: "supporting",
    width: 1024,
    height: 768,
    sends: true,
    reason: "Buitenhuid en schouders. De lach met tanden en de zonnebril gaan niet mee.",
  },
  {
    file: "sergio-bridge-full.jpg",
    role: "supporting",
    width: 450,
    height: 660,
    sends: true,
    reason: "Alleen de lichaamsbouw. Het hoofd en de andere personen zijn uit de meegestuurde uitsnede gehaald. Het witte shirt gaat niet mee. Het origineel blijft heel.",
  },
  {
    file: "sergio-indoor-close.jpg",
    role: "held",
    width: 768,
    height: 1024,
    sends: false,
    reason: "Blijft bewaard, maar gaat niet mee. De brede lens vervormt het gezicht en er staat een tweede persoon op.",
  },
];

export function imageEditInputTokens(width: number, height: number): number {
  return Math.ceil(width / 32) * Math.ceil(height / 32);
}

export function estimateEditTextTokens(prompt: string): number {
  return Math.ceil(prompt.length / MEASURED_EDIT_CHARS_PER_TEXT_TOKEN);
}

export function sergioFaceReferenceRequest() {
  const sent = SOURCES.filter((source) => source.sends);
  const imageInputTokens = sent.reduce((sum, source) => sum + imageEditInputTokens(source.width, source.height), 0);
  const textTokens = estimateEditTextTokens(PROMPT);
  const usd =
    textTokens * IMAGE_EDIT_USD_PER_TOKEN.textInput +
    imageInputTokens * IMAGE_EDIT_USD_PER_TOKEN.imageInput +
    SERGIO_FACE_OUTPUT_TOKENS * IMAGE_EDIT_USD_PER_TOKEN.imageOutput;
  return {
    operation: "image_edit" as const,
    model: LIVE_IMAGE_MODEL,
    endpoint: "POST /v1/images/edits" as const,
    size: SERGIO_FACE_SIZE,
    quality: SERGIO_FACE_QUALITY,
    prompt: PROMPT,
    sources: SOURCES,
    sentFiles: sent.map((source) => source.file),
    journeyAttached: false as const,
    inputFidelity: openAiImageEditSupportsInputFidelity(LIVE_IMAGE_MODEL) ? "high" : null,
    multiReference: openAiImageEditSupportsMultiReference(LIVE_IMAGE_MODEL),
    executable: false as const,
    customerHc: null,
    commercial: decideImageCommercial({ hasSourceImage: true }),
    outputTokens: SERGIO_FACE_OUTPUT_TOKENS,
    imageInputTokens,
    textTokens,
    estimatedUsd: usd,
    outputCostIsMeasured: true as const,
    textCostIsEstimate: true as const,
    gaps: [
      "Het verzorgde kapsel en de bijgehouden baard staan scherper op de kleinere foto's en op foto's met een zonnebril.",
      "De close-up heeft warmer avondlicht. De route kan die belichting mengen met de muurfoto.",
      "Deze route ondersteunt geen extra invoergetrouwheid op gpt-image-2.6. Huid kan gladder uitvallen dan op de close-up.",
    ],
  };
}
