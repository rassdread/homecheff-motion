/**
 * Turns a customer sentence into one masked image edit.
 * Names and hair descriptions come from the project record, not from this file's rules.
 */

import { readContinuityRequest } from "@/lib/studio-2-continuity";

export const GEMINI_HARD_MASK = {
  model: "gemini-nano-banana-3",
  apiVersion: "v1beta",
  endpoint: "https://generativelanguage.googleapis.com/v1beta/interactions",
  documentedOn: "2026-12-18",
  nativeHardMask: true,
  thinkingCanBeDisabled: false,
  lowestThinkingLevel: "minimal",
  outputImageUsd1k: 0.0336,
  outputImageUsd2k: 0.0504,
  inputUsdPerMillion: 1.5,
  thinkingUsdPerMillion: 7.5,
  trialCeilingUsd: 0.1,
  researchCeilingUsd: 0.5,
} as const;

export type MaskedEditPlan = {
  projectId: string;
  subject: string;
  object: string;
  hair: string | null;
  preserve: string[];
  instruction: string;
  thinkingLevel: "minimal";
  searchGrounding: false;
  imageSize: null;
  estimateLowUsd: number;
  estimateHighUsd: number;
  withinTrialCeiling: boolean;
  sent: false;
};

export function planMaskedCustomerEdit(input: {
  message: string;
  projectId: string;
  cast: Array<{ name: string; kind: "woman" | "man" | "mascot" }>;
  characters: Record<string, { hair?: string; preserve?: string[] }>;
  scenePreserve: string[];
  objectDescription: string;
}): MaskedEditPlan | null {
  const reading = readContinuityRequest(input.message, input.cast, []);
  if (!reading || reading.method !== "masked-edit" || !reading.remove.includes("haaraccessoire")) return null;
  const named = input.cast.find((member) => input.message.toLocaleLowerCase("nl").includes(member.name.toLocaleLowerCase("nl")));
  const subject = named?.name ?? "the person";
  const character = input.characters[subject];
  const object = input.objectDescription;
  const preserve = [...(character?.preserve ?? []), ...input.scenePreserve];
  const hair = character?.hair ?? null;
  const instruction = [
    `Remove only ${object} from the hair of ${subject}.`,
    hair
      ? `Reconstruct the underlying ${hair}, matching the existing texture, direction, volume, lighting and shadows.`
      : "Reconstruct the underlying hair so it matches the surrounding hair.",
    "Preserve the person's identity and every surrounding element.",
    ...preserve.map((item) => `Keep ${item} unchanged.`),
    "Do not introduce new objects, decorations or accessories.",
    "Only modify the explicitly masked area.",
  ].join(" ");
  const estimateLowUsd = 0.04;
  const estimateHighUsd = 0.09;
  return {
    projectId: input.projectId,
    subject,
    object,
    hair,
    preserve,
    instruction,
    thinkingLevel: "minimal",
    searchGrounding: false,
    imageSize: null,
    estimateLowUsd,
    estimateHighUsd,
    withinTrialCeiling: estimateHighUsd <= GEMINI_HARD_MASK.trialCeilingUsd,
    sent: false,
  };
}

/**
 * The first response only stored a total. These bounds assume that total
 * includes one published image-token block and that the remainder is either
 * all input or all thinking. They are not an invoice.
 */
export function estimateUndividedGeminiTotal(totalTokens: number): {
  invoiceUsd: null;
  lowUsd: number;
  highUsd: number;
  assumption: string;
} {
  const imageTokens = totalTokens >= 1680 ? 1680 : 1120;
  const rest = Math.max(0, totalTokens - imageTokens);
  const imageUsd = imageTokens === 1680 ? 0.0504 : 0.0336;
  const lowUsd = Math.round((imageUsd + (rest * 1.5) / 1_000_000) * 10000) / 10000;
  const highUsd = Math.round((imageUsd + (rest * 7.5) / 1_000_000) * 10000) / 10000;
  return {
    invoiceUsd: null,
    lowUsd,
    highUsd,
    assumption: "Eén beeld telt als het gepubliceerde 1K- of 2K-tokenblok. De rest van het totaal is óf invoer óf thinking, niet allebei en niet tegen het beeldtarief.",
  };
}

export function geminiListPriceUsd(usage: {
  inputTokens?: number;
  outputTextTokens?: number;
  outputImageTokens?: number;
  thinkingTokens?: number;
}): { usd: number | null; unknown: string[] } {
  const unknown: string[] = [];
  if (usage.inputTokens == null) unknown.push("input");
  if (usage.outputImageTokens == null) unknown.push("image-output");
  if (usage.thinkingTokens == null && usage.outputTextTokens == null) unknown.push("thinking");
  if (unknown.length > 0) return { usd: null, unknown };
  const usd = ((usage.inputTokens ?? 0) * GEMINI_HARD_MASK.inputUsdPerMillion
    + ((usage.outputTextTokens ?? 0) + (usage.thinkingTokens ?? 0)) * GEMINI_HARD_MASK.thinkingUsdPerMillion
    + (usage.outputImageTokens ?? 0) * 30) / 1_000_000;
  return { usd: Math.round(usd * 100000) / 100000, unknown };
}

export const LAMP_MASKED_EDIT_CONTEXT = {
  projectId: "local-episode-onder-de-lampen",
  sourceSceneId: "garden-water-repair",
  cast: [
    { name: "DESIGNER", kind: "woman" as const },
    { name: "Rasta", kind: "man" as const },
    { name: "CHEFF", kind: "mascot" as const },
    { name: "Sergio", kind: "man" as const },
  ],
  characters: {
    Rasta: {
      hair: "natural dark dreadlocks",
      preserve: ["the small white emblem on the shirt"],
    },
    CHEFF: {
      preserve: ["the chef and his white chef hat"],
    },
  },
  scenePreserve: ["the face", "the clothes", "the garden", "the plants", "the watering can", "the lighting", "the shadows", "the camera"],
} as const;

export const PREPARED_LATER_GEMINI_TESTS = [
  {
    id: "plants",
    sent: false,
    method: "Aanbevolen methode B: één aparte afbeelding van vijf planten, daarna lokaal samengevoegd. Het toekomstige gebied is groter dan het huidige perk en stopt bij huid.",
    estimateUsd: "0.0336 tot 0.0504",
    risk: "Het model kan het aantal missen. Doorzichtigheid is nog niet bewezen. De gieter mag niet worden overschreven.",
  },
  {
    id: "meeting",
    sent: false,
    method: "De ontmoeting met drie personen is de betere basis om planten terug te zetten, omdat daar niemand ontbreekt.",
    estimateUsd: "0.0336 tot 0.0504",
    risk: "Een te groot masker kan opnieuw een personage vervangen.",
  },
  {
    id: "product",
    sent: false,
    method: "De originele productfoto blijft de bron. Een lokale plaatsing gaat voor een nieuwe generatie.",
    estimateUsd: "0.0336 tot 0.0504",
    risk: "Het model kan kralen, pot, mos of het strikje vervangen.",
  },
  {
    id: "shoes",
    sent: false,
    method: "Een apart testbeeld, alleen het schoenmasker.",
    estimateUsd: "0.0336 tot 0.0504",
    risk: "De zoom van de broek en een blad vallen deels in het huidige schoenmasker.",
  },
] as const;
