/**
 * Follow-up quotes for the existing AI director.
 * Prices come from the central catalog. A chat turn never starts paid work.
 */

import { classifyChatDirectorIntent } from "@/lib/studio-chat-director";
import { activeActionHc } from "@/lib/studio-production-price-catalog";
import { officialVoiceIdForSpeaker } from "@/lib/studio-character-voice-binding";

export type VoiceReusePlan = {
  intent: "reuse_voice";
  voiceId: string | null;
  speaker: string | null;
  reuseExistingAudio: boolean;
  regenerateVoice: boolean;
  hc: number;
  replyNl: string;
};

export type SceneReplacementQuote = {
  intent: "scene_scope";
  scene: number | null;
  needsImage: boolean;
  needsMotion: boolean;
  needsAudio: boolean;
  needsLipsync: boolean;
  reuseOtherScenes: true;
  lines: Array<{ action: string; hc: number }>;
  hc: number;
  replyNl: string;
};

function speakerFromMessage(message: string): string | null {
  const text = message.toLocaleLowerCase("nl");
  if (/\bcheff\b/.test(text)) return "cheff";
  if (/\bdesigner\b/.test(text)) return "designer";
  if (/\brasta\b/.test(text)) return "rasta";
  if (/\bsergio\b/.test(text)) return "sergio";
  return null;
}

export function requestsVoiceReuse(message: string): boolean {
  return classifyChatDirectorIntent(message) === "reuse_voice"
    || /zelfde stem|dezelfde stem|stem als in (mijn |de )?vorige/.test(message.toLocaleLowerCase("nl"));
}

export function planVoiceReuse(input: {
  message: string;
  spokenTextChanged?: boolean;
  existingAudioAvailable?: boolean;
  rememberedVoiceId?: string | null;
}): VoiceReusePlan {
  const speaker = speakerFromMessage(input.message);
  const voiceId = input.rememberedVoiceId?.trim() || officialVoiceIdForSpeaker(speaker);
  const sameText = input.spokenTextChanged !== true;
  const reuseExistingAudio = sameText && input.existingAudioAvailable === true;
  const regenerateVoice = !reuseExistingAudio;
  const voiceHc = activeActionHc("voice_generation") ?? 8;
  const hc = regenerateVoice ? voiceHc : 0;
  const voiceLabel = voiceId ? `voice-ID ${voiceId}` : "de bestaande personagestem";
  const replyNl = reuseExistingAudio
    ? `Ik hergebruik de bestaande audio en ${voiceLabel}. Dit blijft 0 HC.`
    : `Ik behoud ${voiceLabel}. Nieuwe gesproken tekst kost ${hc} HC en start pas na jouw expliciete goedkeuring.`;
  return {
    intent: "reuse_voice",
    voiceId,
    speaker,
    reuseExistingAudio,
    regenerateVoice,
    hc,
    replyNl,
  };
}

export function quoteSceneReplacement(message: string): SceneReplacementQuote {
  const text = message.toLocaleLowerCase("nl");
  const sceneMatch = text.match(/sc[eè]ne\s*(\d+)/);
  const scene = sceneMatch ? Number(sceneMatch[1]) : null;
  const audioOnly = /alleen (de )?(audio|stem|muziek|geluid)/.test(text);
  const imageOnly = /alleen (het )?(beeld|plaat|foto)/.test(text);
  const lipsyncOnly = /alleen (de )?lipsync/.test(text);
  const needsLipsync = lipsyncOnly || /lipsync|pratend/.test(text);
  const needsAudio = audioOnly || /stem|voice|spraak|audio/.test(text) || needsLipsync;
  const needsImage = !audioOnly && !lipsyncOnly;
  const needsMotion = !audioOnly && !imageOnly && !lipsyncOnly;
  const lines: Array<{ action: string; hc: number }> = [];
  if (needsImage) lines.push({ action: "scene_repair_image", hc: activeActionHc("scene_repair_image") ?? 8 });
  if (needsMotion) lines.push({ action: "scene_repair_motion_5s_1080p", hc: activeActionHc("scene_repair_motion_5s_1080p") ?? 82 });
  if (needsAudio && !needsLipsync) lines.push({ action: "voice_generation", hc: activeActionHc("voice_generation") ?? 8 });
  if (needsLipsync) lines.push({ action: "lipsync_repair_5s", hc: activeActionHc("lipsync_repair_5s") ?? 20 });
  const hc = lines.reduce((sum, line) => sum + line.hc, 0);
  const parts = [
    needsImage ? "beeld" : null,
    needsMotion ? "motion" : null,
    needsAudio ? "audio" : null,
    needsLipsync ? "lipsync" : null,
  ].filter(Boolean);
  const sceneLabel = scene ? `scène ${scene}` : "de genoemde scène";
  return {
    intent: "scene_scope",
    scene,
    needsImage,
    needsMotion,
    needsAudio,
    needsLipsync,
    reuseOtherScenes: true,
    lines,
    hc,
    replyNl: `Ik vervang alleen ${sceneLabel}: ${parts.join(", ")}. Andere scènes en audiotracks blijven staan. Verwachte kosten: ${hc} HC. Ik start pas na jouw expliciete goedkeuring. Als later een extra stap nodig blijkt, vraag ik opnieuw toestemming.`,
  };
}
