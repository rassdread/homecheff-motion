/**
 * Follow-up commands change only the requested layer.
 * Approved pictures, locks and voices stay unless the customer asks otherwise.
 */

import { classifyChatDirectorIntent } from "@/lib/studio-chat-director";

export type FollowUpReusePlan = {
  intent: string;
  regeneratePictures: boolean;
  regenerateVoice: boolean;
  regenerateMotion: boolean;
  reuseApprovedMedia: boolean;
  changesOriginalCharacter: boolean;
  paidGenerationRequired: boolean;
};

const PICTURE_INTENTS = new Set(["scene_scope", "clothing", "background"]);
const VOICE_INTENTS = new Set(["reuse_voice", "language_version"]);

export function planFollowUpReuse(message: string): FollowUpReusePlan {
  const intent = classifyChatDirectorIntent(message);
  const quieter = /muziek.{0,24}(zachter|harder)|(zachter|harder).{0,24}muziek|ondertitel|eindkaart langer|zelfde kleding|zelfde cheff|alleen de achtergrond|stemexpressie/i.test(message);
  const variant = /realistische variant|stijlvariant|realistische versie/i.test(message);
  if (variant) {
    return {
      intent: "character_variant",
      regeneratePictures: false,
      regenerateVoice: false,
      regenerateMotion: false,
      reuseApprovedMedia: true,
      changesOriginalCharacter: false,
      paidGenerationRequired: false,
    };
  }
  if (intent === "music_volume" || intent === "subtitles" || intent === "logo" || quieter) {
    return {
      intent,
      regeneratePictures: false,
      regenerateVoice: false,
      regenerateMotion: false,
      reuseApprovedMedia: true,
      changesOriginalCharacter: false,
      paidGenerationRequired: false,
    };
  }
  return {
    intent,
    regeneratePictures: PICTURE_INTENTS.has(intent),
    regenerateVoice: VOICE_INTENTS.has(intent),
    regenerateMotion: false,
    reuseApprovedMedia: true,
    changesOriginalCharacter: false,
    paidGenerationRequired: PICTURE_INTENTS.has(intent),
  };
}
