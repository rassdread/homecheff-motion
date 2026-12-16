/**
 * Reference-edit price from the OpenAI image guide fetched on 2026-12-16.
 * Token totals for a 1024x1536 Sunburst edit are not on that page.
 * This module does not put a price in the customer catalog.
 */

export const IMAGE_EDIT_PRICE_SOURCE = {
  fetchedOn: "2026-12-16",
  url: "https://developers.openai.com/api/docs/guides/image-generation",
  configuredModel: "gpt-image-1",
  configuredModelShutdown: "2026-10-23",
  recommendedModel: "gpt-image-2.5-sunburst",
  endpoint: "POST /v1/images/edits",
  imageInputUsdPerMillion: 8,
  imageOutputUsdPerMillion: 30,
  textInputUsdPerMillion: 5,
  publishedSquareOutputTokens: 824,
  publishedSquareOutputUsd: 0.02472,
  publishedGptImage2HighPortraitOutputUsd: 0.165,
  historicalGptImage1HighPortraitOutputUsd: 0.25,
} as const;

export type ImageCommercialDecision = {
  technicalOperation: "images.generations" | "images.edits";
  quotedAction: "image_generation" | "image_edit";
  quotedHc: number | null;
  executable: boolean;
  mapping: "aligned" | "misclassified";
};

/** A source image means the provider call is an edit, even when the live quote still says image_generation. */
export function decideImageCommercial(input: { hasSourceImage: boolean }): ImageCommercialDecision {
  if (!input.hasSourceImage) {
    return {
      technicalOperation: "images.generations",
      quotedAction: "image_generation",
      quotedHc: 12,
      executable: true,
      mapping: "aligned",
    };
  }
  return {
    technicalOperation: "images.edits",
    quotedAction: "image_generation",
    quotedHc: 12,
    executable: false,
    mapping: "misclassified",
  };
}

/** Net euro left from one sold HC after inclusive VAT and a card fee on the whole pack. */
export function netEurPerHc(input: {
  packEur: number;
  packHc: number;
  vatRate: number;
  cardPercent: number;
  cardFixedEur: number;
}): number {
  const vat = input.packEur * input.vatRate / (1 + input.vatRate);
  const card = input.packEur * input.cardPercent + input.cardFixedEur;
  return (input.packEur - vat - card) / input.packHc;
}

/** HC so provider cost is the stated share of net revenue. Rounds up. */
export function hcForContribution(input: {
  providerUsd: number;
  usdToEur: number;
  netEurPerHc: number;
  contributionMargin: number;
}): number {
  const providerEur = input.providerUsd * input.usdToEur;
  const requiredNet = providerEur / (1 - input.contributionMargin);
  return Math.ceil(requiredNet / input.netEurPerHc);
}
