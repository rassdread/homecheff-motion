/**
 * Internal brand-master request. Nothing here calls a provider or sets an HC price.
 * CHEFF and Rasta are data for this production, not names inside the general planner.
 */

import { LIVE_IMAGE_MODEL } from "@/lib/openai-image-generation";
import { decideImageCommercial } from "@/lib/image-edit-commercial";

export const BRAND_MASTER_SIZE = "1024x1536";
export const BRAND_MASTER_QUALITY = "high";

const CHEFF_PROMPT = [
  "Edit the attached CHEFF portrait into one neutral close-up.",
  "Keep the same cartoon identity: face shape, pale skin, large eyes, eyebrows, nose, ears, black hair, and the white chef hat.",
  "Keep the white chef shirt, green neckwear, green apron and white gloves.",
  "Use a relaxed closed mouth, natural lip corners, no visible teeth and no tongue.",
  "The expression stays friendly. It is not angry, sad or blank.",
  "Front view, full chin visible, even light, plain background.",
  "No subtitles, no text, no watermark, no second character.",
].join(" ");

const RASTA_PROMPT = [
  "Edit the attached Rasta portrait into one neutral close-up.",
  "Keep the same cartoon identity: skin tone, face shape, eyes, nose, beard, moustache and long dreadlocks.",
  "Keep the olive shirt, white undershirt, navy trousers and white shoes from the clothing reference.",
  "Remove every chef hat, mini chef hat, chef-hat pin and other chef symbol.",
  "Use a relaxed closed mouth, natural lip corners, no visible teeth and no tongue.",
  "The expression stays friendly. It is not angry, sad or blank.",
  "Front view, full chin visible, even light, plain background.",
  "The plants are not part of this person.",
  "No subtitles, no text, no watermark, no second character.",
].join(" ");

export type BrandMasterRequest = {
  characterId: "cheff" | "rasta";
  operation: "image_edit";
  model: string;
  endpoint: "POST /v1/images/edits";
  size: typeof BRAND_MASTER_SIZE;
  quality: typeof BRAND_MASTER_QUALITY;
  sourceFile: string;
  clothingFile: string | null;
  prompt: string;
  executable: false;
  customerHc: null;
  booksAsImageGeneration: false;
};

export function brandMasterRequests(): {
  cheff: BrandMasterRequest;
  rasta: BrandMasterRequest;
  outfitLocked: false;
  commercial: ReturnType<typeof decideImageCommercial>;
} {
  const commercial = decideImageCommercial({ hasSourceImage: true });
  return {
    outfitLocked: false,
    commercial,
    cheff: {
      characterId: "cheff",
      operation: "image_edit",
      model: LIVE_IMAGE_MODEL,
      endpoint: "POST /v1/images/edits",
      size: BRAND_MASTER_SIZE,
      quality: BRAND_MASTER_QUALITY,
      sourceFile: "f4m-cheff-face.png",
      clothingFile: "f4l-garden.png",
      prompt: CHEFF_PROMPT,
      executable: false,
      customerHc: null,
      booksAsImageGeneration: false,
    },
    rasta: {
      characterId: "rasta",
      operation: "image_edit",
      model: LIVE_IMAGE_MODEL,
      endpoint: "POST /v1/images/edits",
      size: BRAND_MASTER_SIZE,
      quality: BRAND_MASTER_QUALITY,
      sourceFile: "f4m-rasta-face.png",
      clothingFile: "f4m-rasta-outfit.png",
      prompt: RASTA_PROMPT,
      executable: false,
      customerHc: null,
      booksAsImageGeneration: false,
    },
  };
}
