/**
 * Two prepared image edits. This module does not call a provider.
 * Prices reuse the measured 1536×2304 quality-max output of the three masters
 * and the same tile rule as the Sergio face edit.
 */

import { IMAGE_EDIT_USD_PER_TOKEN } from "@/lib/internal-reference-edit";
import {
  SERGIO_FACE_OUTPUT_TOKENS,
  SERGIO_FACE_QUALITY,
  SERGIO_FACE_SIZE,
  estimateEditTextTokens,
  imageEditInputTokens,
} from "@/lib/sergio-face-reference";
import { LIVE_IMAGE_MODEL } from "@/lib/openai-image-generation";
import { BODY_BUILD_LOCK } from "@/lib/motion-identity-lock";

export type PreparedImage = {
  file: string;
  width: number;
  height: number;
  sends: boolean;
  role: string;
};

export type PreparedImageEdit = {
  id: "sergio-back-plate" | "group-plate";
  endpoint: "POST /v1/images/edits";
  model: string;
  size: string;
  quality: string;
  executable: false;
  prompt: string;
  images: PreparedImage[];
  textTokens: number;
  imageInputTokens: number;
  outputTokens: number;
  outputUsd: number;
  imageInputUsd: number;
  textUsd: number;
  estimatedUsd: number;
  outputCostIsMeasured: true;
  note: string;
};

const SERGIO_BACK_PROMPT = [
  "Create one photorealistic oblique rear view of the same real adult man, about forty-five degrees from behind, so the back of the head, one ear and a sliver of cheek are visible.",
  "Keep his build, groomed curly hair and dark polo.",
  "The first image is the approved front portrait. It locks his identity, hair and dark polo.",
  "The wall photograph locks his full-body build and the same dark polo.",
  "The profile photograph locks the side of the hair and the jaw. Do not copy the sunglasses.",
  "There is no rear photograph. Do not invent a different haircut, a hoodie, a cartoon, another person, or a slimmer body.",
  "Garden background, even daylight, no text and no watermark.",
  BODY_BUILD_LOCK,
].join(" ");

const GROUP_PROMPT = [
  "Compose one vertical garden portrait with three people.",
  "Put the Rasta character from his neutral master on the left, the photorealistic man from his master in the center, and CHEFF from his neutral master on the right.",
  "Keep each identity and costume. Rasta keeps chest-length dreadlocks, the olive long-sleeve shirt, white undershirt, navy trousers and white sneakers, with no chef hat and no chef symbol.",
  "The man keeps his real face, curly hair and the dark polo with two white stripes on the collar and on each sleeve from the wall photograph. His jeans are dark blue, not grey. His shoes and soles are black, not white.",
  "He stands upright, shoulders quietly back and chin slightly raised, with a relaxed controlled face and a subtle asymmetrical smirk. No visible teeth and no wide smile.",
  "CHEFF keeps the white toque, white shirt, green tie, green apron and white gloves.",
  "The Erasmus photograph only shows how three figures can stand together. Do not copy its left-right order, its white polo, its sunglasses, its campus or its logos.",
  "The garden photograph is only the location. Do not copy its clothing, faces, hand-held plants or gestures.",
  "Closed mouths. No text, no watermark and no extra people.",
  "Keep each person's body build from the full-body reference. A head-and-shoulders portrait does not replace that build.",
  BODY_BUILD_LOCK,
].join(" ");

const SERGIO_BACK_IMAGES: PreparedImage[] = [
  {
    file: "sergio-face-master.png",
    width: 1536,
    height: 2304,
    sends: true,
    role: "Goedgekeurde identiteit, kapsel en donkere polo. Vooraanzicht.",
  },
  {
    file: "sergio-wall-full.jpg",
    width: 576,
    height: 1024,
    sends: true,
    role: "Lichaamsbouw en dezelfde donkere polo op een hele foto.",
  },
  {
    file: "sergio-coast-profile.jpg",
    width: 788,
    height: 1024,
    sends: true,
    role: "Zijkant van haar en kaak. De zonnebril gaat niet mee.",
  },
  {
    file: "sergio-indoor-full.jpg",
    width: 576,
    height: 1024,
    sends: false,
    role: "Blijft bewaard. Dit is een t-shirt en een korte broek, niet de polo.",
  },
  {
    file: "sergio-bridge-full.jpg",
    width: 450,
    height: 660,
    sends: false,
    role: "Blijft bewaard. Wit shirt en andere personen.",
  },
];

const GROUP_IMAGES: PreparedImage[] = [
  {
    file: "f4n-rasta-master.png",
    width: 1536,
    height: 2304,
    sends: true,
    role: "Rasta links. Kostuum en gezicht van de neutrale master.",
  },
  {
    file: "sergio-face-master.png",
    width: 1536,
    height: 2304,
    sends: true,
    role: "Sergio in het midden, fotorealistisch. Gezicht en polo.",
  },
  {
    file: "sergio-wall-full.jpg",
    width: 576,
    height: 1024,
    sends: true,
    role: "Sergio's lichaamsbouw en polo met dubbele witte biezen. De broek van deze productie is donkerblauw, niet grijs. Zwarte schoenen met zwarte zool.",
  },
  {
    file: "f4n-cheff-master.png",
    width: 1536,
    height: 2304,
    sends: true,
    role: "CHEFF rechts. Kostuum en gezicht van de neutrale master.",
  },
  {
    file: "journey-erasmus.jpg",
    width: 576,
    height: 1024,
    sends: true,
    role: "Alleen de onderlinge afstand van drie figuren. Op die foto staat de chef links; die volgorde gaat niet mee.",
  },
  {
    file: "f4l-garden.png",
    width: 782,
    height: 1174,
    sends: true,
    role: "Alleen de tuin. De oude kleding, de bos en het gebaar gaan niet mee.",
  },
];

function round6(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function prepare(id: PreparedImageEdit["id"], prompt: string, images: PreparedImage[], note: string): PreparedImageEdit {
  const sent = images.filter((image) => image.sends);
  const imageInputTokens = sent.reduce((sum, image) => sum + imageEditInputTokens(image.width, image.height), 0);
  const textTokens = estimateEditTextTokens(prompt);
  const outputTokens = SERGIO_FACE_OUTPUT_TOKENS;
  const outputUsd = round6(outputTokens * IMAGE_EDIT_USD_PER_TOKEN.imageOutput);
  const imageInputUsd = round6(imageInputTokens * IMAGE_EDIT_USD_PER_TOKEN.imageInput);
  const textUsd = round6(textTokens * IMAGE_EDIT_USD_PER_TOKEN.textInput);
  return {
    id,
    endpoint: "POST /v1/images/edits",
    model: LIVE_IMAGE_MODEL,
    size: SERGIO_FACE_SIZE,
    quality: SERGIO_FACE_QUALITY,
    executable: false,
    prompt,
    images,
    textTokens,
    imageInputTokens,
    outputTokens,
    outputUsd,
    imageInputUsd,
    textUsd,
    estimatedUsd: round6(outputUsd + imageInputUsd + textUsd),
    outputCostIsMeasured: true,
    note,
  };
}

export function preparedImageEdits(): PreparedImageEdit[] {
  return [
    prepare(
      "sergio-back-plate",
      SERGIO_BACK_PROMPT,
      SERGIO_BACK_IMAGES,
      "Er is geen echte rugfoto. De schuine rug wordt uit het voor-, zij- en lichaamsbeeld afgeleid. De uitvoerkosten zijn de gemeten 8508 beelduitvoertokens van de drie masters op 1536×2304, kwaliteit max. De invoerbeelden volgen dezelfde tegelregel. Bij Sergio week de factuur (5728) af van de optelsom van de bewaarde afmetingen (5339), dus dit blijft een verwachting.",
    ),
    prepare(
      "group-plate",
      GROUP_PROMPT,
      GROUP_IMAGES,
      "De Erasmus-foto zet de chef links en een ander tuinfiguur rechts. Deze plaat zet Rasta links en CHEFF rechts. De tuinplaat toont de oude kleding en telt alleen als locatie.",
    ),
  ];
}

export function preparedImageEdit(id: PreparedImageEdit["id"]): PreparedImageEdit {
  const edit = preparedImageEdits().find((item) => item.id === id);
  if (!edit) throw new Error(id);
  return edit;
}
