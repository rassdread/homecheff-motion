/**
 * A customer sentence becomes one image instruction.
 * Names, clothes and places come from that sentence and the selected project.
 */

import { createHash } from "node:crypto";
import { planCustomerTurn } from "@/lib/studio-2-customer-ai";
import type { StoredLook } from "@/lib/studio-2-character";

export type CharacterStyle = "stylized-3d-mascot" | "photoreal-person";

export type CustomerImageDraft = {
  characterName: string;
  style: CharacterStyle;
  clothing: string | null;
  shoes: string | null;
  hair: string | null;
  mood: string | null;
  location: string | null;
  keep: string[];
  reuseLook: string | null;
  soundCue: string | null;
  intent: string;
};

const STYLE_RULE = "The place, furniture, plants, tools and products stay photoreal. A fictional mascot stays a stylized 3D cartoon. A real person stays photoreal. Do not spread either look onto the other. No text, subtitle, logo or end card.";

export function productionContentHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

export function reuseNamedLook(message: string, looks: StoredLook[]): StoredLook | null {
  const folded = message.toLocaleLowerCase("nl");
  if (!/(weer|zelfde|vorige|gebruik)/.test(folded)) return null;
  return looks.find((look) => folded.includes(look.name.toLocaleLowerCase("nl"))) ?? null;
}

export function readCustomerImageDraft(message: string, characterName: string, style: CharacterStyle, looks: StoredLook[] = []): CustomerImageDraft {
  const turn = planCustomerTurn({ message });
  const value = (setting: string) => {
    const patch = turn.patches.find((item) => item.setting === setting);
    return typeof patch?.value === "string" ? patch.value : null;
  };
  const folded = message.toLocaleLowerCase("nl");
  const reused = reuseNamedLook(message, looks);
  const clothing = reused ? reused.clothing : (value("outfit") ?? (/ander shirt/.test(folded) ? "ander shirt" : null));
  const shoes = /schoen|sneakers|hakken|laarzen/.test(folded) && !/(hoor|dichterbij|geluid)/.test(folded)
    ? (value("outfit") ?? "andere schoenen")
    : null;
  const location = /winkel|bakkerij|salon|keuken|tuin|atelier/.exec(folded)?.[0] ?? null;
  const mood = /vrolijk/.test(folded) ? "vrolijker" : /grappig/.test(folded) ? "grappig" : null;
  const keep = /hetzelfde behalve|alles hetzelfde|rest/.test(folded) ? ["identiteit", "overige instellingen"] : ["identiteit"];
  const soundCue = /deurbel/.test(folded)
    ? "geluid vóór de persoon zichtbaar is"
    : /muziek.*stop/.test(folded)
      ? "muziek stopt op het genoemde moment"
      : /dichterbij/.test(folded)
        ? "geluid komt dichterbij"
        : null;
  return {
    characterName,
    style,
    clothing,
    shoes: reused ? null : shoes,
    hair: reused ? reused.hair : value("kapsel"),
    mood,
    location: /achtergrond/.test(folded) ? "andere achtergrond" : location,
    keep,
    reuseLook: reused?.name ?? null,
    soundCue,
    intent: turn.summary,
  };
}

export function buildImagePrompt(draft: CustomerImageDraft): string {
  if (draft.reuseLook) {
    return `Reuse the approved plate “${draft.reuseLook}” of ${draft.characterName}. Do not generate a new person. ${STYLE_RULE}`;
  }
  const lines = [
    `One plate of the same ${draft.style === "stylized-3d-mascot" ? "stylized 3D mascot" : "photoreal person"} ${draft.characterName}. Keep the identity.`,
    draft.clothing ? `Clothing: ${draft.clothing}.` : "Keep the current clothing.",
    draft.shoes ? `Shoes: ${draft.shoes}.` : null,
    draft.hair ? `Hair: ${draft.hair}.` : null,
    draft.mood ? `Mood: ${draft.mood}.` : null,
    draft.location ? `Location: ${draft.location}.` : "Keep the current background.",
    draft.keep.length ? `Keep: ${draft.keep.join(", ")}.` : null,
    STYLE_RULE,
  ];
  return lines.filter(Boolean).join(" ");
}

export function draftNeedsNewImage(draft: CustomerImageDraft): boolean {
  return draft.reuseLook == null && (draft.clothing != null || draft.shoes != null || draft.hair != null || draft.mood != null || draft.location != null);
}

export type GenericBeat = { id: string; seconds: number; place: string; sound: string | null };

/** A short customer sentence becomes parts and a timeline. No provider call and no price decision. */
export function planGenericProduction(message: string, draft: CustomerImageDraft): { parts: string[]; beats: GenericBeat[]; prompt: string } {
  const folded = message.toLocaleLowerCase("nl");
  const place = draft.location ?? "huidige locatie";
  const parts = [draftNeedsNewImage(draft) ? "nieuw-beeld" : "hergebruik-beeld"];
  const beats: GenericBeat[] = [];
  if (draft.soundCue) {
    parts.push("geluid");
    beats.push({ id: "geluid-eerst", seconds: 2, place, sound: draft.soundCue });
  }
  if (/rondlopen|filmpje|lopen|presenteren/.test(folded)) {
    parts.push("beweging");
    beats.push({ id: "beeld", seconds: 4, place, sound: null });
  }
  if (/vertellen|promoten|aanbieding|prijs|vrijdag/.test(folded)) {
    parts.push("stem", "tekst");
    beats.push({ id: "spraak", seconds: 6, place, sound: null });
  }
  if (beats.length === 0) beats.push({ id: "plaat", seconds: 0, place, sound: null });
  return { parts, beats, prompt: buildImagePrompt(draft) };
}
