/**
 * Image providers for Studio.
 * Prices are the published rates read on 18 December 2026.
 * No call in this module contacts a provider.
 */

export type ImageCapability =
  | "generate"
  | "edit"
  | "semantic-mask"
  | "hard-mask"
  | "multi-reference"
  | "character-reference"
  | "product-reference"
  | "background"
  | "remove-object"
  | "add-object"
  | "transparent-png"
  | "analyze";

export type ImageModelRecord = {
  provider: "openai" | "gemini";
  id: string;
  label: string;
  onThisAccount: boolean;
  capabilities: ImageCapability[];
  hardMask: boolean;
  maxReferences: number | null;
  outputUsd1k: number | null;
  thinkingUsdPerMillion: number | null;
  inputUsdPerMillion: number | null;
  note: string;
};

/** Models returned by a free models.list call on 18 December 2026. */
export const GEMINI_ACCOUNT_IMAGE_MODELS = [
  "gemini-2.5-flash-image",
  "gemini-3-pro-image-preview",
  "gemini-3-pro-image",
  "nano-banana-pro-preview",
  "gemini-3.1-flash-image-preview",
  "gemini-3.1-flash-image",
  "gemini-3.1-flash-lite-image",
  "gemini-nano-banana-2.1",
  "gemini-nano-banana-3",
] as const;

/**
 * Prepared trial model. Not an automatic winner.
 * Official pricing page: native alpha, layer decomposition, object segmentation.
 * The image guide's mask is a sentence, not a pixel lock.
 */
export const PREPARED_GEMINI_MODEL = "gemini-nano-banana-3";

export const IMAGE_MODELS: ImageModelRecord[] = [
  {
    provider: "openai",
    id: "gpt-image-2.6-sunburst",
    label: "OpenAI gpt-image-2.6-sunburst",
    onThisAccount: true,
    capabilities: ["generate", "edit", "semantic-mask", "multi-reference", "character-reference", "product-reference", "background", "remove-object", "add-object"],
    hardMask: false,
    maxReferences: 16,
    outputUsd1k: null,
    thinkingUsdPerMillion: null,
    inputUsdPerMillion: null,
    note: "Het masker is volgens de OpenAI-gids promptsturing. input_fidelity gaat niet mee bij gpt-image-2. Eerdere tuinbewerkingen kostten $0,0638 tot $0,0889.",
  },
  {
    provider: "gemini",
    id: "gemini-nano-banana-3",
    label: "Gemini Nano Banana 3",
    onThisAccount: true,
    capabilities: ["generate", "edit", "semantic-mask", "multi-reference", "character-reference", "product-reference", "background", "remove-object", "add-object", "transparent-png"],
    hardMask: false,
    maxReferences: 14,
    outputUsd1k: 0.0336,
    thinkingUsdPerMillion: 7.5,
    inputUsdPerMillion: 1.5,
    note: "1K-beeld is 1120 uitvoertokens à $30 per miljoen, $0,0336. 2K is $0,0504. Thinking is $7,50 per miljoen als dat aanstaat. Een pixelmasker als harde grens staat niet in de gids.",
  },
  {
    provider: "gemini",
    id: "gemini-nano-banana-2.1",
    label: "Gemini Nano Banana 2.1",
    onThisAccount: true,
    capabilities: ["generate", "edit", "semantic-mask", "multi-reference", "character-reference"],
    hardMask: false,
    maxReferences: 14,
    outputUsd1k: 0.0336,
    thinkingUsdPerMillion: 7.5,
    inputUsdPerMillion: 1.5,
    note: "Zelfde 1K-prijs als Nano Banana 3. Geen 8K in de prijstabel.",
  },
  {
    provider: "gemini",
    id: "gemini-3-pro-image",
    label: "Gemini Nano Banana Pro",
    onThisAccount: true,
    capabilities: ["generate", "edit", "semantic-mask", "multi-reference", "character-reference", "product-reference"],
    hardMask: false,
    maxReferences: 14,
    outputUsd1k: 0.134,
    thinkingUsdPerMillion: 12,
    inputUsdPerMillion: 2,
    note: "1K en 2K zijn $0,134 per beeld. Invoerbeeld is gepubliceerd als 560 tokens, $0,0011.",
  },
  {
    provider: "gemini",
    id: "gemini-3.1-flash-image",
    label: "Gemini Nano Banana 2",
    onThisAccount: true,
    capabilities: ["generate", "edit", "semantic-mask", "multi-reference", "character-reference"],
    hardMask: false,
    maxReferences: 14,
    outputUsd1k: 0.067,
    thinkingUsdPerMillion: 3,
    inputUsdPerMillion: 0.5,
    note: "Tot 10 objectbeelden en 4 personagebeelden volgens de beeldgids.",
  },
];

export type PreparedEdit = {
  id: string;
  customerLine: string;
  source: string;
  mask: string;
  keeps: string[];
  changes: string[];
  geminiUsd1k: number;
  geminiCeilingUsd: number;
  openaiHistoricalUsd: number | null;
  sent: false;
};

const GEMINI_1K = 0.0336;
const GEMINI_2K = 0.0504;
const OPENAI_MEASURED = 0.0803;

export const PREPARED_EDITS: PreparedEdit[] = [
  {
    id: "hair",
    customerLine: "Haal dat gekleurde koksmutsje uit zijn haar. Laat de rest gewoon hetzelfde.",
    source: "scene-garden-water-repair",
    mask: "hair",
    keeps: ["gezicht", "kleding", "borstlogo", "tuin", "CHEFF-muts"],
    changes: ["haaraccessoire"],
    geminiUsd1k: GEMINI_1K,
    geminiCeilingUsd: GEMINI_2K,
    openaiHistoricalUsd: 0.0638,
    sent: false,
  },
  {
    id: "plants",
    customerLine: "Het moeten echt vijf grote wietplanten zijn, ongeveer tot zijn borst of schouders.",
    source: "scene-garden-water-repair",
    mask: "plants",
    keeps: ["personages", "kleding", "gieter", "schutting"],
    changes: ["vijf planten", "hoogte"],
    geminiUsd1k: GEMINI_1K,
    geminiCeilingUsd: GEMINI_2K,
    openaiHistoricalUsd: 0.0638,
    sent: false,
  },
  {
    id: "meeting",
    customerLine: "Laat die dame erbij komen, maar laat de tuin en de rest precies hetzelfde.",
    source: "scene-garden-meet-repair",
    mask: "meeting",
    keeps: ["tuin", "vijf planten", "kleding", "gieter"],
    changes: ["DESIGNER"],
    geminiUsd1k: GEMINI_1K,
    geminiCeilingUsd: GEMINI_2K,
    openaiHistoricalUsd: 0.0889,
    sent: false,
  },
  {
    id: "product",
    customerLine: "Laat dat paarse boompje wat duidelijker zien bij de gezamenlijke foto.",
    source: "scene-group-products",
    mask: "product",
    keeps: ["productfoto", "personages"],
    changes: ["zichtbaarheid paars boompje"],
    geminiUsd1k: GEMINI_1K,
    geminiCeilingUsd: GEMINI_2K,
    openaiHistoricalUsd: null,
    sent: false,
  },
  {
    id: "shoes",
    customerLine: "Geef hem andere schoenen en laat de rest hetzelfde.",
    source: "scene-garden-water-repair",
    mask: "shoes",
    keeps: ["identiteit", "kleding", "tuin", "andere personages"],
    changes: ["schoenen"],
    geminiUsd1k: GEMINI_1K,
    geminiCeilingUsd: GEMINI_2K,
    openaiHistoricalUsd: null,
    sent: false,
  },
];

export function comparisonBudget() {
  const geminiOne = PREPARED_EDITS[0];
  const garden = PREPARED_EDITS.filter((item) => item.id === "hair" || item.id === "plants" || item.id === "meeting");
  const sum = (items: PreparedEdit[], field: "geminiUsd1k" | "geminiCeilingUsd") =>
    Math.round(items.reduce((total, item) => total + item[field], 0) * 10000) / 10000;
  return {
    sent: false as const,
    geminiOneUsd: geminiOne.geminiUsd1k,
    geminiOneCeilingUsd: geminiOne.geminiCeilingUsd,
    geminiThreeGardenUsd: sum(garden, "geminiUsd1k"),
    geminiThreeGardenCeilingUsd: sum(garden, "geminiCeilingUsd"),
    geminiFiveUsd: sum(PREPARED_EDITS, "geminiUsd1k"),
    geminiFiveCeilingUsd: sum(PREPARED_EDITS, "geminiCeilingUsd"),
    openaiFiveHistoricalUsd: Math.round(OPENAI_MEASURED * 5 * 10000) / 10000,
    fullComparisonCeilingUsd: Math.round((sum(PREPARED_EDITS, "geminiCeilingUsd") + 0.12 * 5) * 10000) / 10000,
    inputImages: "Invoerbeelden van Nano Banana 3 staan op $1,50 per miljoen tokens. Het aantal tokens per foto is niet gepubliceerd.",
    thinking: "Thinking kost $7,50 per miljoen tokens als de opdracht dat aanzet. De voorbereide opdracht zet het niet aan.",
    productionCostUsd: 0.94877,
    researchSeparately: true,
  };
}

/** No measured approved result yet, so neither provider is chosen. */
export function chooseImageProvider(): { provider: null; reason: string; sent: false } {
  return {
    provider: null,
    reason: "Er is nog geen goedgekeurd Gemini-resultaat naast een OpenAI-resultaat van dezelfde opdracht.",
    sent: false,
  };
}

export function buildGeminiEditBody(input: { model: string; prompt: string; aspectRatio: "2:3" }): {
  endpoint: string;
  model: string;
  sent: false;
  searchGrounding: false;
  hardMask: false;
  prompt: string;
} {
  return {
    endpoint: "https://generativelanguage.googleapis.com/v1beta/interactions",
    model: input.model,
    sent: false,
    searchGrounding: false,
    hardMask: false,
    prompt: input.prompt,
  };
}
