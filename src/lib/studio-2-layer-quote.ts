/**
 * Cost quote for one Gemini layer split of the existing opening.
 * Prices are the published Gemini Nano Banana 3 rates.
 * Nothing here contacts a provider.
 */

export const PHASE_BUDGET_USD = 0.75;
export const CONFIRM_LABEL = "Bevestig deze beeldproef — maximaal $0,75";
export const DEVELOPMENT_ACCEPT_LABEL = "Accepteer het variabele kostenrisico voor deze ene lokale proef";
export const POT_ACCEPT_LABEL = "Accepteer één potcorrectie met variabele thinkingkosten";
export const TERRACE_ACCEPT_LABEL = "Accepteer één bestratingscorrectie met variabele thinkingkosten";
export const DEVELOPMENT_OWNER_EMAIL = "steve@homecheff.eu";
export const DEVELOPMENT_PROJECT_ID = "local-episode-onder-de-lampen";
export const MEASURED_INPUT_TOKENS = 1373;
const OUTPUT_USD_1K = 0.0336;

export type LayerQuote = {
  method: "layer-decomposition";
  provider: "gemini";
  model: "gemini-nano-banana-3";
  apiVersion: "v1beta";
  imageSize: "1K";
  aspectRatio: "9:16";
  thinkingLevel: "minimal";
  requests: 1;
  inputTokens: number;
  inputUsd: number;
  outputImagesMin: 3;
  outputImagesMax: 6;
  outputUsdMin: number;
  outputUsdMax: number;
  knownMaximumUsd: number;
  thinkingUpperBoundUsd: null;
  hardGuarantee: false;
  budgetUsd: 0.75;
  sendAllowed: boolean;
  reason: string;
};

/**
 * Image output is capped at 6 published 1K images.
 * Input was counted on 18 December 2026: 1100 image tokens and 273 text tokens.
 * Thinking cannot be hard-capped: this model rejects max_output_tokens.
 */
export function layerDecompositionQuote(inputTokens = MEASURED_INPUT_TOKENS): LayerQuote {
  const inputUsd = round((inputTokens * 1.5) / 1_000_000);
  const outputUsdMax = round(6 * OUTPUT_USD_1K);
  const knownMaximumUsd = round(inputUsd + outputUsdMax);
  return {
    method: "layer-decomposition",
    provider: "gemini",
    model: "gemini-nano-banana-3",
    apiVersion: "v1beta",
    imageSize: "1K",
    aspectRatio: "9:16",
    thinkingLevel: "minimal",
    requests: 1,
    inputTokens,
    inputUsd,
    outputImagesMin: 3,
    outputImagesMax: 6,
    outputUsdMin: round(3 * OUTPUT_USD_1K),
    outputUsdMax,
    knownMaximumUsd,
    thinkingUpperBoundUsd: null,
    hardGuarantee: false,
    budgetUsd: PHASE_BUDGET_USD,
    sendAllowed: false,
    reason: "Invoer is gemeten. Zes lagen op 1K kosten maximaal $0,2016 aan beeld. Thinking kan dit model niet hard afkappen, dus de aanvraag vertrekt niet.",
  };
}

/** Local owner exception. A normal customer and the commercial quote stay blocked. */
export function developmentExceptionAllowed(input: {
  localFixture: boolean;
  localDatabase: boolean;
  localHost: boolean;
  ownerEmail: string;
  projectId: string;
  label: string;
}): boolean {
  return input.localFixture
    && input.localDatabase
    && input.localHost
    && input.ownerEmail === DEVELOPMENT_OWNER_EMAIL
    && input.projectId === DEVELOPMENT_PROJECT_ID
    && input.label === DEVELOPMENT_ACCEPT_LABEL;
}

export function layerDecompositionPayload(prompt: string) {
  return {
    model: "gemini-nano-banana-3",
    response_modalities: ["image"],
    response_format: {
      type: "image",
      mime_type: "image/png",
      aspect_ratio: "9:16",
      image_size: "1K",
    },
    generation_config: { thinking_level: "minimal" },
    prompt,
  };
}

export const LAMP_LAYER_PROMPT = [
  "Decompose this existing 9:16 photograph into 4 separate full-canvas registered PNG layers.",
  "Keep every element at its exact original pixel coordinates and scale. Do not re-center, enlarge, or crop any layer.",
  "Layer 1 is the clean fully inpainted photorealistic Dutch backyard with the people, cannabis plants, pots, watering can and water removed. Keep the existing lawn, fence, trees, hydrangeas and daylight. Do not invent a new path or new plants.",
  "Remove the two mascot characters, every cannabis plant, every plant pot, the watering can, and the water stream from that background and fill those areas naturally.",
  "Layer 2 is only the dreadlocked mascot in his existing watering pose, including both shoes, both hands, his clothing, his dreadlocks, and the metal watering can he is holding, on a transparent background.",
  "Layer 3 is only the chef mascot, full body, hat, apron, and shoes, on a transparent background.",
  "Layer 4 is only the cannabis plants and their pots, kept for review and not for the new scene, on a transparent background.",
  "The world stays photorealistic. Only the two mascots stay stylized 3D characters.",
  "Do not add a hair clip, printed words, or extra plants.",
].join(" ");

/** Keeps model-output images. Thought steps are not treated as scene layers. */
export function collectModelOutputImages(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  const steps = (value as { steps?: unknown }).steps;
  if (!Array.isArray(steps)) return collectProviderImages(value);
  const found: string[] = [];
  for (const step of steps) {
    if (!step || typeof step !== "object") continue;
    const type = (step as { type?: unknown }).type;
    if (typeof type === "string" && type !== "model_output") continue;
    found.push(...collectProviderImages(step));
  }
  return found;
}

export function collectProviderImages(value: unknown): string[] {
  const found: string[] = [];
  walk(value, found);
  return found;
}

function walk(value: unknown, found: string[]): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) walk(item, found);
    return;
  }
  const record = value as Record<string, unknown>;
  const data = record.data;
  const mime = String(record.mime_type ?? record.mimeType ?? "");
  if (typeof data === "string" && data.length > 8 && mime.startsWith("image/")) found.push(data);
  for (const entry of Object.values(record)) {
    if (entry && typeof entry === "object") walk(entry, found);
  }
}

export function trialLedger(quote: LayerQuote, actualUsd: number | null) {
  const reservedUsd = actualUsd ?? quote.knownMaximumUsd;
  return {
    estimatedProviderUsd: quote.knownMaximumUsd,
    maximumKnownProviderUsd: quote.knownMaximumUsd,
    actualProviderUsd: actualUsd,
    reservedUsd,
    remainingUsd: round(quote.budgetUsd - reservedUsd),
    technicalRepairUsd: 0,
    creativeChangeUsd: 0,
    oneTimeReferenceUsd: reservedUsd,
    reused: ["bestaande opening"],
    customerHc: 0,
    marginUsd: null,
  };
}

function round(value: number): number {
  return Math.round(value * 10000) / 10000;
}
