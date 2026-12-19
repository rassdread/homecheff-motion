/**
 * Two internal brand-master requests. Nothing here calls a provider or sets an HC price.
 * CHEFF and Rasta stay data for this production, not names in the general planner.
 */

import { LIVE_IMAGE_MODEL } from "@/lib/openai-image-generation";
import { decideImageCommercial } from "@/lib/image-edit-commercial";

/** Portrait inside the documented gpt-image-2.6 custom-size limits. Larger than 1024x1536. */
export const BRAND_MASTER_SIZE = "1536x2304";
export const BRAND_MASTER_QUALITY = "max";
/**
 * Permission ceiling for both calls together, not a measured price.
 * The portrait token count at this size and quality is not published.
 */
export const BRAND_MASTER_SPEND_CAP_USD = 2;

const CHEFF_PROMPT = [
  "Edit the attached CHEFF image into one neutral portrait.",
  "Keep the same cartoon identity: face shape, pale skin, large eyes, eyebrows, nose, ears, black hair and the full white chef hat.",
  "Keep the white shirt, green tie, green apron and white gloves.",
  "Remove any writing or logo from the apron.",
  "Use a friendly closed mouth with a slight smile, natural lips, no visible teeth, no tongue and no black mouth opening.",
  "The mouth belongs to the face. Do not paste a mouth on, pinch the lips, or compress the existing face.",
  "Front view, full chin, full hat with space above it, shoulders visible.",
  "Hands stay out of the face. No thumbs-up and no gesture.",
  "Plain even background, no text, no subtitles, no watermark and no second character.",
].join(" ");

const RASTA_PROMPT = [
  "Edit the attached Rasta image into one neutral portrait.",
  "Keep the same cartoon identity: skin tone, face shape, eyes, nose, eyebrows, beard and moustache.",
  "Use long natural dreadlocks that reach the chest and do not cover the eyes or the mouth.",
  "Keep the olive long-sleeve shirt, white shirt underneath, navy trousers and white sneakers.",
  "Remove the chef-hat pin, every chef hat, every mini chef hat and every chef symbol.",
  "Use a friendly closed mouth, natural lips against the beard, no visible teeth and no tongue.",
  "Front view, full chin, shoulders visible.",
  "Hands stay out of the face. No thumbs-up, no plants and no second character.",
  "Plain even background, no text, no subtitles and no watermark.",
].join(" ");

export type BrandMasterRequest = {
  characterId: "cheff" | "rasta";
  operation: "image_edit";
  model: string;
  endpoint: "POST /v1/images/edits";
  size: typeof BRAND_MASTER_SIZE;
  quality: typeof BRAND_MASTER_QUALITY;
  sourceFile: string;
  prompt: string;
  executable: false;
  customerHc: null;
  booksAsImageGeneration: false;
};

export function brandMasterRequests(): {
  cheff: BrandMasterRequest;
  rasta: BrandMasterRequest;
  spendCapUsd: number;
  outfitLocked: false;
  commercial: ReturnType<typeof decideImageCommercial>;
} {
  const commercial = decideImageCommercial({ hasSourceImage: true });
  const shared = {
    operation: "image_edit" as const,
    model: LIVE_IMAGE_MODEL,
    endpoint: "POST /v1/images/edits" as const,
    size: BRAND_MASTER_SIZE as typeof BRAND_MASTER_SIZE,
    quality: BRAND_MASTER_QUALITY as typeof BRAND_MASTER_QUALITY,
    executable: false as const,
    customerHc: null,
    booksAsImageGeneration: false as const,
  };
  return {
    outfitLocked: false,
    spendCapUsd: BRAND_MASTER_SPEND_CAP_USD,
    commercial,
    cheff: { ...shared, characterId: "cheff", sourceFile: "f4n-cheff-original.png", prompt: CHEFF_PROMPT },
    rasta: { ...shared, characterId: "rasta", sourceFile: "f4n-rasta-original.png", prompt: RASTA_PROMPT },
  };
}
