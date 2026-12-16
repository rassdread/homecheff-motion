import { canonicalPresetInstructionBlock } from "@/lib/motion-preset-engine-orchestrator";
import { getMotionActionPreset } from "@/lib/motion-action-presets";
import type { MotionActionPresetId } from "@/types/motion-action-presets";
import {
  characterGenerationReferences,
  describeCharacterGenerationReferences,
  type CharacterGenerationSource,
} from "@/lib/studio-character-generation-refs";
import { buildViduImageToVideoRequestBody, type ViduImageToVideoRequestBody } from "@/lib/vidu-image-to-video-request";
import { defaultLook, type StoredLook } from "@/lib/studio-2-character";
import { inferForwardRequirements, lipsyncAwareMotionLines } from "@/lib/forward-production-plan";

export type CharacterMotionSource = CharacterGenerationSource & {
  appearanceMemory?: string | null;
  defaultClothing?: string | null;
};

/**
 * Offline img2video body. One prepared plate is the only image.
 * Supporting photographs stay in the instruction and are not extra Vidu images.
 */
export function characterMotionInstruction(input: {
  characters: CharacterMotionSource[];
  productionClothing?: string | null;
  requestText?: string | null;
}): string {
  const references = characterGenerationReferences({ characters: input.characters });
  const looks = input.characters.map((character) => {
    const look = defaultLook(character.appearanceMemory ?? "");
    return lookLine(character, look);
  });
  const override = input.productionClothing?.trim()
    ? `This production only wears: ${input.productionClothing.trim()}. Do not change the saved default.`
    : "";
  return [
    describeCharacterGenerationReferences(references),
    ...looks,
    override,
    "Vidu img2video receives the prepared plate only. A clothing, hair or accessory photograph is not a second person and is not attached as another image.",
    lipsyncAwareMotionLines(inferForwardRequirements(input.requestText ?? "")),
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function buildCharacterImg2VideoRequest(input: {
  plateUrl: string;
  presetId: MotionActionPresetId;
  characters: CharacterMotionSource[];
  productionClothing?: string | null;
  requestText?: string | null;
  duration?: number;
}): ViduImageToVideoRequestBody {
  const prompt = [
    canonicalPresetInstructionBlock(getMotionActionPreset(input.presetId)),
    characterMotionInstruction(input),
  ]
    .filter(Boolean)
    .join("\n\n");
  return buildViduImageToVideoRequestBody({
    imageUrl: input.plateUrl,
    prompt,
    duration: input.duration ?? 5,
  });
}

function lookLine(character: CharacterMotionSource, look: StoredLook | null): string {
  const clothing = look?.clothing || character.defaultClothing?.trim() || "";
  const hair = look?.hair?.trim() ?? "";
  const accessories = look?.accessories?.trim() ?? "";
  return [
    `Stored preference for ${character.name}, not a measured visual lock.`,
    clothing ? `Clothing text: ${clothing}.` : "",
    hair ? `Hair text: ${hair}.` : "",
    accessories ? `Accessory text: ${accessories}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
