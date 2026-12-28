/**
 * Fills director planning inputs from the signed-in customer's own memory.
 * A chat turn never starts paid generation.
 */

import { officialVoiceBinding, officialVoiceIdForSpeaker } from "@/lib/studio-character-voice-binding";
import { requestsVoiceReuse } from "@/lib/studio-director-followup";
import { loadDirectorMemory } from "@/server/studio/director-memory";

export async function presentForDirectorPlan(
  ownerId: string,
  message: string,
  present?: Record<string, unknown> | null,
): Promise<Record<string, unknown>> {
  const next: Record<string, unknown> = { ...(present ?? {}) };
  if (!requestsVoiceReuse(message)) return next;
  const memory = await loadDirectorMemory(ownerId);
  if (memory.voices.length > 0) next.audio = true;
  if (typeof next.voiceId !== "string" || !next.voiceId.trim()) {
    const rememberedCharacter = memory.characters.find((character) => /cheff|designer|rasta|sergio/i.test(character.name))
      ?? memory.characters[0];
    next.voiceId = officialVoiceBinding(rememberedCharacter?.id ?? "")?.voiceId
      ?? officialVoiceIdForSpeaker(rememberedCharacter?.name)
      ?? rememberedCharacter?.voiceId
      ?? null;
  }
  return next;
}
