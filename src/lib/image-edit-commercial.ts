/**
 * Reference-edit price from the OpenAI image guide fetched on 2026-12-16.
 * Token totals for a 1024x1536 Sunburst edit are not on that page.
 * The live intro catalog prices a customer edit from the published high-portrait output.
 */

import { activeActionHc } from "@/lib/studio-production-price-catalog";

export const IMAGE_EDIT_PRICE_SOURCE = {
  fetchedOn: "2026-12-16",
  url: "https://developers.openai.com/api/docs/guides/image-generation",
  configuredModel: "gpt-image-1",
  configuredModelShutdown: "2026-10-23",
  recommendedModel: "gpt-image-2.6-sunburst",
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
  mapping: "aligned" | "pending";
  reservationAction: "image_generation" | "image_edit";
};

/** A source image is an edit. It is not reserved as image_generation. */
export function decideImageCommercial(input: { hasSourceImage: boolean }): ImageCommercialDecision {
  if (!input.hasSourceImage) {
    return {
      technicalOperation: "images.generations",
      quotedAction: "image_generation",
      quotedHc: activeActionHc("image_generation"),
      executable: true,
      mapping: "aligned",
      reservationAction: "image_generation",
    };
  }
  const quotedHc = activeActionHc("image_edit");
  if (quotedHc == null) {
    return {
      technicalOperation: "images.edits",
      quotedAction: "image_edit",
      quotedHc: null,
      executable: false,
      mapping: "pending",
      reservationAction: "image_edit",
    };
  }
  return {
    technicalOperation: "images.edits",
    quotedAction: "image_edit",
    quotedHc,
    executable: true,
    mapping: "aligned",
    reservationAction: "image_edit",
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
