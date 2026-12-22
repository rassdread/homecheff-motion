/**
 * Generic multi-scene planning for the live customer route.
 * Story capability does not depend on episode-specific keywords.
 */

import { spokenTextForbidden } from "@/lib/studio-live-production-gate";
import type { LiveShot } from "@/lib/studio-live-shot-plan";
import { clothingPrompt, parseCustomerClothingInstruction, selectOutfit } from "@/lib/studio-live-clothing";
import { applyLiveConversationDirection } from "@/lib/studio-live-conversation-director";
import { applyLockedObjectPrompts, inferLockedObjects } from "@/lib/studio-live-object-continuity";
import { isCommercialSpeaker } from "@/lib/studio-homecheff-brand-voice";

export type GenericPlanCharacter = { id: string; name: string };

function clampSeconds(value: number): number {
  return Math.min(16, Math.max(2, Math.round(value)));
}

function parseDialogueLine(line: string): { speaker: string | null; speech: string | null } {
  const match = line.match(/^\s*([A-Za-zÀ-ÿ0-9 _-]{2,32})\s*:\s*(.+)$/);
  if (!match) return { speaker: null, speech: line.trim() || null };
  return { speaker: match[1]!.trim(), speech: match[2]!.trim() };
}

export function planGenericLiveShots(input: {
  messages: string[];
  title?: string | null;
  characters?: GenericPlanCharacter[];
}): { title: string; shots: LiveShot[] } {
  const text = input.messages.join("\n").trim() || "Korte verticale video";
  const known = input.characters ?? [];
  const lines = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const spoken = lines.filter((line) => /:/.test(line) || line.length > 12);
  const source = spoken.length >= 2 ? spoken : [text];
  const clothingInstruction = parseCustomerClothingInstruction(text);
  const shots = source.slice(0, 12).map((line, index) => {
    const parsed = parseDialogueLine(line);
    if (parsed.speech && spokenTextForbidden(parsed.speech)) throw new Error("FORBIDDEN_SPOKEN_WORD");
    const visible = known.filter((character) => line.toLocaleLowerCase("nl").includes(character.name.toLocaleLowerCase("nl"))).map((character) => character.name);
    const clothing = clothingPrompt(visible.map((name) => selectOutfit(name, {
      location: /buiten|straat|outdoor|street/.test(line.toLocaleLowerCase("nl")) ? "outdoor" : "indoor",
      occasion: text,
      activity: line,
      customerInstruction: text,
      brandedClothing: clothingInstruction.brandedClothing,
    })).filter((choice): choice is NonNullable<typeof choice> => Boolean(choice)));
    const speakerKnown = parsed.speaker ? known.find((character) => character.name.toLocaleLowerCase("nl") === parsed.speaker!.toLocaleLowerCase("nl")) : null;
    const speakerVisible = Boolean(parsed.speaker && (visible.includes(parsed.speaker) || speakerKnown));
    const offScreen = !parsed.speaker || isCommercialSpeaker(parsed.speaker) || /voice-over|commercial/i.test(parsed.speaker);
    const characters = visible.length
      ? visible
      : speakerKnown
        ? [speakerKnown.name]
        : [];
    const outdoor = /buiten|straat|winkelstraat|outdoor|street|plein/i.test(line);
    return {
      id: `scene-${index + 1}`,
      seconds: clampSeconds(parsed.speech ? Math.max(3, Math.ceil(parsed.speech.length / 14)) : 4),
      speaker: parsed.speaker,
      speech: parsed.speech,
      subtitle: parsed.speech,
      lipsync: Boolean(parsed.speech) && !offScreen && speakerVisible && !isCommercialSpeaker(parsed.speaker),
      offScreen,
      characters,
      locationId: outdoor ? `outdoor-${index + 1}` : `scene-location-${index + 1}`,
      prompt: [
        "Vertical 9:16 commercial still.",
        line,
        outdoor
          ? "New outdoor location. Do not reuse the previous indoor room. Adult believable scale, readable faces, no miniature props, no invented logos."
          : "Adult believable scale, keep this scene's own location, readable faces, no miniature props, no invented logos.",
        characters.length ? `Visible characters: ${characters.join(", ")}.` : "Use only the selected customer references.",
        parsed.speaker && !offScreen ? `Speaker ${parsed.speaker} is visible. Source motion keeps every mouth closed. Lipsync adds the spoken mouth later. Close the mouth after the last syllable. Other visible people listen with closed mouths.` : "No visible speaking mouth.",
        clothing,
        "A profession does not automatically mean workwear. Clothing follows location, occasion, season, activity and the customer instruction.",
      ].join(" "),
    } satisfies LiveShot;
  });
  return {
    title: (input.title || text).slice(0, 80),
    shots: applyLockedObjectPrompts(
      applyLiveConversationDirection(shots, known.map((character) => character.name)),
      inferLockedObjects(text),
    ),
  };
}

export function silentCharacterMustNotLipsync(shot: { speaker: string | null; lipsync: boolean; characters: string[] }): boolean {
  if (!shot.lipsync) return true;
  return Boolean(shot.speaker && shot.characters.includes(shot.speaker));
}
