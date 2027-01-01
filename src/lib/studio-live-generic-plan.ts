/**
 * Generic multi-scene planning for the live customer route.
 * Story capability does not depend on episode-specific keywords.
 */

import { spokenTextForbidden } from "@/lib/studio-live-production-gate";
import type { LiveShot } from "@/lib/studio-live-shot-plan";
import { clothingPrompt, parseCustomerClothingInstruction, selectOutfit } from "@/lib/studio-live-clothing";
import { buildCharacterProductionLock, canonicalCharacterName, characterLockPrompt } from "@/lib/studio-character-production-lock";
import { normalizeHomeCheffSpelling } from "@/lib/studio-brand-spelling";
import { applyLiveConversationDirection } from "@/lib/studio-live-conversation-director";
import { applyLockedObjectPrompts, inferLockedObjects } from "@/lib/studio-live-object-continuity";
import { isCommercialSpeaker } from "@/lib/studio-homecheff-brand-voice";
import { proposalCharactersFromLibrary, requestedVisualStyle, selectSceneCharacters, selectVisualCharacter } from "@/lib/studio-character-variant-selection";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import { perfumeCommercialShots } from "@/lib/studio-2-customer-direction";

export type GenericPlanCharacter = { id: string; name: string };

const MAX_LIVE_SHOTS = 16;
const MAX_SHOT_SECONDS = 16;
const PREFERRED_SHOT_SECONDS = 8;

function clampSeconds(value: number): number {
  return Math.min(MAX_SHOT_SECONDS, Math.max(2, Math.round(value)));
}

function splitSeconds(total: number, count: number): number[] {
  const shots = Math.max(1, count);
  const capped = Math.min(Math.max(2, Math.round(total)), shots * MAX_SHOT_SECONDS);
  const base = Math.floor(capped / shots);
  let remainder = capped - base * shots;
  return Array.from({ length: shots }, () => {
    const value = base + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;
    return clampSeconds(value);
  });
}

function plannedProductionSeconds(text: string, seconds: number | null): number | null {
  if (seconds != null && Number.isFinite(seconds)) return Math.round(seconds);
  if (/\b(?:commercial|reclame(?:video|film)?|muziekvideo|music video|muziekclip)\b/i.test(text)) return 15;
  if (/\b(?:verhaal|story|kortfilm)\b/i.test(text)) return 30;
  return null;
}

function parseDialogueLine(line: string): { speaker: string | null; speech: string | null } {
  const match = line.match(/^\s*([A-Za-zÀ-ÿ0-9 _-]{2,32})\s*:\s*(.+)$/);
  if (!match) {
    const instruction = /^(maak|wil|graag)\b/i.test(line) || /commercial|seconden|fotorealist|eindkaart/i.test(line);
    return { speaker: null, speech: instruction ? null : (line.trim() || null) };
  }
  return { speaker: match[1]!.trim(), speech: match[2]!.trim() };
}

function requestedSceneCount(text: string): number | null {
  const words: Record<string, number> = {
    twee: 2, two: 2, drie: 3, three: 3, vier: 4, four: 4, vijf: 5, five: 5,
    zes: 6, six: 6, zeven: 7, seven: 7, acht: 8, eight: 8,
  };
  const match = text.match(/\b(\d+|twee|drie|vier|vijf|zes|zeven|acht|two|three|four|five|six|seven|eight)\b.{0,40}\bsc[eè]nes?\b/i);
  if (match) {
    const count = words[match[1]!.toLowerCase()] ?? Number(match[1]);
    return Number.isInteger(count) && count >= 2 && count <= MAX_LIVE_SHOTS ? count : null;
  }
  const products = text.match(/\b(\d+|twee|drie|vier|two|three|four)\b.{0,48}\bproduct/i);
  if (!products) return null;
  const count = words[products[1]!.toLowerCase()] ?? Number(products[1]);
  return Number.isInteger(count) && count >= 2 && count <= MAX_LIVE_SHOTS ? count : null;
}

function commercialSceneLines(text: string, characters: GenericPlanCharacter[], count: number): string[] {
  const named = selectVisualCharacter({ text, library: characters });
  const garden = /groenten|tuin|vegetable/i.test(text);
  const product = /product|productfoto|webshop|ondernemer|sneaker|burger|parfum|vaas/i.test(text) && !garden;
  if (product) {
    const lines = [
      "Eerste product: onthulling met herkenbare vorm, kleur en materiaal. Geen extra personage tenzij genoemd.",
      "Tweede product: eigen filmische detailshots. Houd het product herkenbaar.",
      "Derde product: eigen presentatie. Verander vorm, kleur of materiaal niet.",
      "Vierde product: eigen ambachtelijke onthulling.",
      /eindkaart|logo|homecheff studio/i.test(text)
        ? "Eindkaart op een effen achtergrond. Teken geen logo en geen merktekst. Het officiële HomeCheff-logo komt later als grafische laag."
        : "Afsluitend productbeeld zonder verzonnen merktekst.",
    ];
    while (lines.length < count) lines.push("Volgend product in een eigen herkenbare presentatie.");
    return lines.slice(0, count);
  }
  const lead = named?.name ?? (garden ? characters[0]?.name ?? null : null);
  const wantsSpeech = /stem|lipsync|praat|zegt/i.test(text);
  const lines = [
    lead && wantsSpeech ? `${lead}: Dit komt vers uit eigen tuin.` : `${lead ?? "Het personage"} toont verse groenten uit eigen tuin.`,
    lead && wantsSpeech ? `${lead}: HomeCheff brengt het naar jouw keuken.` : `${lead ?? "Het personage"} laat het product van dichtbij zien.`,
    /eindkaart|logo/i.test(text)
      ? "Eindkaart op een effen achtergrond. Teken geen logo en geen merktekst. Het officiële HomeCheff-logo komt later als grafische laag."
      : `${lead ?? "Het personage"} sluit de commercial af.`,
  ];
  while (lines.length < count) {
    lines.push(`${lead ?? "Het personage"} zet dezelfde commercial herkenbaar voort.`);
  }
  return lines.slice(0, count);
}

export function planGenericLiveShots(input: {
  messages: string[];
  title?: string | null;
  characters?: GenericPlanCharacter[];
}): { title: string; shots: LiveShot[] } {
  const text = input.messages.join("\n").trim() || "Korte verticale video";
  const known = input.characters ?? [];
  const intent = readCustomerIntent(text);
  if (intent.perfumeCommercial && !intent.parts.includes("dialogue") && !intent.parts.includes("speak")) {
    const designer = proposalCharactersFromLibrary(text, known).find((character) => canonicalCharacterName(character.name) === "DESIGNER");
    const shots = perfumeCommercialShots(intent).map((shot): LiveShot => {
      const characters = shot.id === "perfume-presenter" && designer ? [designer.name] : [];
      return {
        id: shot.id,
        seconds: shot.seconds,
        speaker: null,
        speech: null,
        subtitle: null,
        lipsync: false,
        offScreen: false,
        characters,
        plateEdit: characters.length > 0,
        locationId: "perfume-studio",
        prompt: [
          `${intent.aspect} luxury perfume commercial. One consistent bottle and label across shots; no invented brand marks.`,
          `${shot.title}. ${shot.gaze}`,
          characters.length ? `${designer!.name} only. Preserve the existing identity, hair and outfit from the reference. No extra people.` : "Product close-up with no faces.",
          "Restrained camera motion and a dark, clean studio backdrop. No smoke, dialogue or generated titles.",
        ].join(" "),
      };
    });
    return { title: input.title?.trim() || (intent.locale === "nl" ? "Parfumcommercial" : "Perfume commercial"), shots };
  }
  const lines = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const spoken = lines.filter((line) => /:/.test(line) || line.length > 12);
  const dialogue = lines.filter((line) => /:/.test(line));
  const sceneCount = requestedSceneCount(text);
  const targetSeconds = plannedProductionSeconds(text, intent.seconds);
  const singleScene = intent.singleScene || intent.exclusions.includes("cuts");
  const durationScenes = targetSeconds && !singleScene
    ? Math.min(MAX_LIVE_SHOTS, Math.max(sceneCount ?? 0, Math.ceil(targetSeconds / PREFERRED_SHOT_SECONDS), targetSeconds > 8 ? 2 : 1))
    : sceneCount;
  const source = sceneCount && sceneCount > 1
    ? commercialSceneLines(text, known, sceneCount)
    : durationScenes && durationScenes > 1
      ? (dialogue.length >= 2 ? dialogue : commercialSceneLines(text, known, durationScenes))
      : spoken.length >= 2
        ? spoken
        : [text];
  const clothingInstruction = parseCustomerClothingInstruction(text);
  const lockedOutfitIds = new Map<string, string>();
  const shots = source.slice(0, MAX_LIVE_SHOTS).map((line, index) => {
    const parsed = parseDialogueLine(line);
    if (intent.exclusions.includes("speech")) {
      parsed.speech = null;
      parsed.speaker = null;
    }
    if (parsed.speech) parsed.speech = normalizeHomeCheffSpelling(parsed.speech);
    if (parsed.speech && spokenTextForbidden(parsed.speech)) throw new Error("FORBIDDEN_SPOKEN_WORD");
    const endCard = /eindkaart|effen achtergrond/i.test(line);
    const selected = selectSceneCharacters({ text, line, library: known, endCard });
    const visibleOnLine = known.filter((character) => line.toLocaleLowerCase("nl").includes(character.name.toLocaleLowerCase("nl"))).map((character) => character.name);
    const visible = selected.length ? selected.map((character) => character.name) : visibleOnLine;
    const transformation = requestedVisualStyle(text) === "transformation";
    const sceneCast = transformation && !endCard
      ? selectSceneCharacters({
        text: index === 0 ? `${text} mascotte` : `${text} fotorealistisch`,
        line,
        library: known,
        endCard: false,
      }).map((character) => character.name)
      : visible;
    const outdoor = !endCard && /buiten|straat|winkelstraat|outdoor|street|plein|tuin|garden|moestuin/i.test(`${line}\n${text}`);
    const clothingChoices = sceneCast.map((name) => selectOutfit(name, {
      location: outdoor ? "outdoor" : "indoor",
      occasion: text,
      activity: clothingInstruction.otherOutfit ? line : text,
      customerInstruction: text,
      brandedClothing: clothingInstruction.brandedClothing,
      previousOutfitId: clothingInstruction.otherOutfit ? null : lockedOutfitIds.get(canonicalCharacterName(name)) ?? null,
    })).filter((choice): choice is NonNullable<typeof choice> => Boolean(choice));
    for (const choice of clothingChoices) lockedOutfitIds.set(canonicalCharacterName(choice.characterName), choice.outfitId);
    const clothing = [
      clothingPrompt(clothingChoices),
      characterLockPrompt(sceneCast.map((name) => buildCharacterProductionLock({
        character: { id: name, name },
        customerInstruction: text,
        previousOutfitId: lockedOutfitIds.get(canonicalCharacterName(name)) ?? null,
        location: outdoor ? "outdoor" : "indoor",
      }))),
    ].join(" ");
    const speakerKnown = parsed.speaker ? known.find((character) => character.name.toLocaleLowerCase("nl") === parsed.speaker!.toLocaleLowerCase("nl")) : null;
    const speakerVisible = Boolean(parsed.speaker && (sceneCast.includes(parsed.speaker) || speakerKnown));
    const offScreen = !parsed.speaker || isCommercialSpeaker(parsed.speaker) || /voice-over|commercial/i.test(parsed.speaker);
    const characters = sceneCast.length
      ? sceneCast
      : speakerKnown
        ? [speakerKnown.name]
        : [];
    return {
      id: `scene-${index + 1}`,
      seconds: clampSeconds(sceneCount && sceneCount > 1 ? Math.max(4, Math.round(15 / sceneCount)) : parsed.speech ? Math.max(3, Math.ceil(parsed.speech.length / 14)) : 4),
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
          ? /tuin|garden|moestuin/i.test(text)
            ? "Outdoor home vegetable garden in natural daylight. Fresh vegetables from the garden. No indoor studio wall, no extra people. Adult believable scale, readable faces, no miniature props, no invented logos."
            : "New outdoor location. Do not reuse the previous indoor room. Adult believable scale, readable faces, no miniature props, no invented logos."
          : "Adult believable scale, keep this scene's own location, readable faces, no miniature props, no invented logos.",
        characters.length ? `Visible characters: ${characters.join(", ")}. Only these people. No extra people and no bystanders.` : "Use only the selected customer references.",
        parsed.speaker && !offScreen ? `Speaker ${parsed.speaker} is visible. Source motion keeps every mouth closed. Lipsync adds the spoken mouth later. Close the mouth after the last syllable. Other visible people listen with closed mouths.` : "No visible speaking mouth. Keep the mouth fully closed for the entire shot. Do not talk, smile-speak, or form syllables.",
        endCard
          ? "Keep the mouth fully closed for the entire shot. Do not talk, smile-speak, or form syllables. Do not draw a logo or brand wordmark."
          : "",
        clothing,
        "A profession does not automatically mean workwear. Clothing follows location, occasion, season, activity and the customer instruction.",
      ].filter(Boolean).join(" "),
    } satisfies LiveShot;
  });
  const directed = applyLockedObjectPrompts(
    applyLiveConversationDirection(shots, known.map((character) => character.name)),
    inferLockedObjects(text),
  );
  const timed = targetSeconds
    ? directed.map((shot, index, all) => {
      const slice = splitSeconds(targetSeconds, all.length)[index] ?? shot.seconds;
      const spokenNeed = shot.speech ? Math.max(3, Math.ceil(shot.speech.length / 14)) : 0;
      return { ...shot, seconds: clampSeconds(Math.max(slice, spokenNeed)) };
    })
    : directed;
  return {
    title: (input.title || text).slice(0, 80),
    shots: timed,
  };
}

export function silentCharacterMustNotLipsync(shot: { speaker: string | null; lipsync: boolean; characters: string[] }): boolean {
  if (!shot.lipsync) return true;
  return Boolean(shot.speaker && shot.characters.includes(shot.speaker));
}
