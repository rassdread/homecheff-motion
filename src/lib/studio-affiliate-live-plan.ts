/**
 * Live shot plan for the agreed affiliate smoke-transformation commercial.
 * Two start-end fragments join invisibly while all three characters are fully covered by smoke.
 */

import { isAffiliateFilmBrief } from "@/lib/studio-affiliate-film-budget";
import { affiliateFloorContacts, placeContactFootsteps } from "@/lib/studio-contact-sfx";
import type { EventSfxCue } from "@/lib/studio-event-sfx";
import type { LiveShot } from "@/lib/studio-live-shot-plan";
import { joinedSpeech } from "@/lib/studio-live-speech-turns";

export const AFFILIATE_LIVE_TITLE = "HomeCheff affiliatefilm";

type NamedCharacter = { id: string; name: string };

function folded(value: string): string {
  return value.toLocaleLowerCase("nl");
}

export function isAffiliateSmokeFilmBrief(text: string): boolean {
  const value = folded(text);
  return isAffiliateFilmBrief(value) && /(rook|smoke|eva|transformatieplek|verdwijnen volledig)/.test(value);
}

export function isAffiliateTransformationOnlyRequest(messages: string[]): boolean {
  const last = folded(messages.at(-1) ?? "");
  if (!last) return false;
  const startsTransformation = /start nu de gezamenlijke rooktransformatie|alleen de gezamenlijke rooktransformatie|start nu de rooktransformatie/.test(last);
  const holdsDialogue = /na beoordeling|nog geen dialoog|dialogen en eva/.test(last);
  return startsTransformation || (/rooktransformatie/.test(last) && holdsDialogue);
}

function mentionsCharacter(name: string, key: "cheff" | "designer" | "rasta"): boolean {
  const value = folded(name);
  if (key === "cheff") return /(^|[^a-z])cheff([^a-z]|$)/.test(value);
  return value.includes(key);
}

function pickCharacter(characters: NamedCharacter[], key: "cheff" | "designer" | "rasta", realistic: boolean): string {
  const matches = characters.filter((item) => mentionsCharacter(item.name, key));
  const preferred = matches.find((item) => realistic === /realist|fotorealist/.test(folded(item.name)));
  if (preferred) return preferred.name;
  if (realistic) {
    const original = matches.find((item) => !/realist|fotorealist/.test(folded(item.name)));
    const base = key === "rasta" ? "Rasta" : key === "designer" ? "DESIGNER" : "CHEFF";
    return original ? `${base} Realistisch` : `${base} Realistisch`;
  }
  return matches[0]?.name ?? (key === "rasta" ? "HomeCheff - The Journey - Rasta Entrepreneur" : key === "designer" ? "HomeCheff - The Journey - DESIGNER" : "HomeCheff - The Journey - CHEFF");
}

function pickEva(characters: NamedCharacter[]): string {
  return characters.find((item) => /\beva\b/.test(folded(item.name)))?.name ?? "Eva";
}

export function planAffiliateLiveShots(characters: NamedCharacter[] = [], options?: { transformationOnly?: boolean }): {
  title: string;
  shots: LiveShot[];
  sfxCues: EventSfxCue[];
} {
  const cheff = pickCharacter(characters, "cheff", false);
  const designer = pickCharacter(characters, "designer", false);
  const rasta = pickCharacter(characters, "rasta", false);
  const cheffReal = pickCharacter(characters, "cheff", true);
  const designerReal = pickCharacter(characters, "designer", true);
  const rastaReal = pickCharacter(characters, "rasta", true);
  const eva = pickEva(characters);
  const mascots = [cheff, designer, rasta];
  const humans = [cheffReal, designerReal, rastaReal];
  const noPortal = "No portal, no energy arch, no magic passage, no door and no complex camera orbit.";
  const smokeCover = "Thick cinematic smoke, light flashes and sparks fully cover CHEFF, DESIGNER and RASTA. Nobody remains visible.";

  const preTurns = [
    { speaker: designer, speech: "Hoe zou het zijn om écht mens te zijn?", subtitle: "Hoe zou het zijn om écht mens te zijn?" },
    { speaker: rasta, speech: "Zullen we het ontdekken?", subtitle: "Zullen we het ontdekken?" },
    { speaker: cheff, speech: "Kom, we gaan!", subtitle: "Kom, we gaan!" },
  ];
  const postTurns = [
    { speaker: rastaReal, speech: "Wauw! Maar hoe gaan we nu geld verdienen?", subtitle: "Wauw! Maar hoe gaan we nu geld verdienen?" },
    { speaker: cheffReal, speech: "Eva?", subtitle: "Eva?" },
  ];
  const shots: LiveShot[] = [
    {
      id: "affiliate-pre-dialogue",
      seconds: 5,
      speaker: designer,
      speech: joinedSpeech(preTurns),
      subtitle: preTurns.map((turn) => turn.subtitle).join(" "),
      speechTurns: preTurns,
      lipsync: true,
      offScreen: false,
      plateEdit: true,
      characters: mascots,
      locationId: "affiliate-energy",
      prompt: [
        "Vertical 9:16 cinematic still.",
        "The original mascots CHEFF, DESIGNER and RASTA stand together near a mysterious energy source.",
        "They look at each other and react in turn. DESIGNER is curious, RASTA is eager, CHEFF is ready to go.",
        "Natural expressions: curiosity, wonder and light tension. No oversized permanent smile.",
        "Keep adult human scale and the canonical clothing of each mascot.",
        "Source motion keeps every mouth closed, including the visible speaker. Lipsync adds the spoken mouth later.",
        "Listeners keep closed mouths and may react.",
        noPortal,
      ].join(" "),
    },
    {
      id: "affiliate-walk-smoke",
      seconds: 5,
      speaker: null,
      speech: null,
      subtitle: null,
      lipsync: false,
      offScreen: true,
      characters: mascots,
      endCharacters: mascots,
      motionMode: "start_end",
      continuityGroup: "affiliate-smoke",
      locationId: "affiliate-energy",
      plateReuseFrom: options?.transformationOnly ? undefined : "affiliate-pre-dialogue",
      prompt: [
        "Vertical 9:16 cinematic still.",
        "The original mascots CHEFF, DESIGNER and RASTA walk together toward a mysterious energy source.",
        "Keep adult human scale and the canonical clothing of each mascot.",
        "Natural walking expressions. No oversized permanent smile.",
        "Nobody speaks. Mouths stay closed.",
        noPortal,
      ].join(" "),
      endPrompt: [
        "Vertical 9:16 cinematic still.",
        smokeCover,
        "The join to the next fragment must be invisible because the frame is fully covered.",
        noPortal,
      ].join(" "),
    },
    {
      id: "affiliate-smoke-reveal",
      seconds: 5,
      speaker: null,
      speech: null,
      subtitle: null,
      lipsync: false,
      offScreen: true,
      characters: mascots,
      endCharacters: humans,
      motionMode: "start_end",
      continuityGroup: "affiliate-smoke",
      locationId: "affiliate-energy",
      prompt: [
        "Vertical 9:16 cinematic still.",
        smokeCover,
        "Continue from the fully covered smoke frame.",
        "Keep adult human scale and the canonical clothing of each character.",
        noPortal,
      ].join(" "),
      endPrompt: [
        "Vertical 9:16 cinematic still.",
        "The smoke clears. CHEFF, DESIGNER and RASTA emerge together as photorealistic people.",
        "Reuse CHEFF Realistisch, DESIGNER Realistisch and RASTA Realistisch.",
        "Keep canonical clothing, adult proportions and readable faces. Mouths closed.",
        noPortal,
      ].join(" "),
    },
    {
      id: "affiliate-dialogue",
      seconds: 5,
      speaker: rastaReal,
      speech: joinedSpeech(postTurns),
      subtitle: postTurns.map((turn) => turn.subtitle).join(" "),
      speechTurns: postTurns,
      lipsync: true,
      offScreen: false,
      characters: humans,
      locationId: "affiliate-energy",
      prompt: [
        "Vertical 9:16 cinematic still.",
        "Photorealistic CHEFF, DESIGNER and RASTA look surprised at themselves and at each other.",
        "Photorealistic RASTA asks how they will earn money. Photorealistic CHEFF then looks for Eva.",
        "Natural surprise, no oversized permanent smile. Keep canonical clothing and adult human scale.",
        "Source motion keeps every mouth closed, including the visible speaker. Lipsync adds the spoken mouth later.",
        "Listeners keep closed mouths and may react.",
        noPortal,
      ].join(" "),
    },
    {
      id: "affiliate-eva-website",
      seconds: 7,
      speaker: eva,
      speech: "Word HomeCheff-affiliate. Deel onze video's met je persoonlijke link en verdien commissie bij betaald gebruik dat meetelt.",
      subtitle: "Word HomeCheff-affiliate. Deel onze video's met je persoonlijke link en verdien commissie bij betaald gebruik dat meetelt.",
      lipsync: false,
      offScreen: true,
      localPicture: true,
      characters: [],
      locationId: "affiliate-website",
      prompt: [
        "Vertical 9:16.",
        "Real HomeCheff affiliate website: registration, personal link and sharing. Adult human scale.",
        "Eva explains off-screen. No fake dashboard. No guaranteed income.",
      ].join(" "),
    },
  ];

  const contactSteps = placeContactFootsteps(affiliateFloorContacts());
  const sfxCues: EventSfxCue[] = options?.transformationOnly
    ? [
      ...contactSteps.filter((cue) => cue.shotId === "affiliate-walk-smoke" || cue.shotId === "affiliate-smoke-reveal"),
      {
        id: "affiliate-energy-charge",
        kind: "surprise",
        shotId: "affiliate-walk-smoke",
        label: "Rising electrical energy discharge with crackling sparks, cinematic, no voice",
        family: "custom",
        pitch: "high",
        afterSpeech: false,
        offsetSeconds: 2.5,
        durationSeconds: 1.4,
        volume: 0.58,
      },
      {
        id: "affiliate-smoke-burst",
        kind: "reveal",
        shotId: "affiliate-walk-smoke",
        label: "Powerful smoke burst, light flashes and transformation impact, cinematic, no voice",
        family: "custom",
        pitch: "low",
        afterSpeech: false,
        offsetSeconds: 3.3,
        durationSeconds: 1.7,
        volume: 0.62,
      },
      {
        id: "affiliate-smoke-whoosh",
        kind: "scene_change",
        shotId: "affiliate-smoke-reveal",
        label: "Rookovergang",
        family: "whoosh",
        pitch: "low",
        afterSpeech: false,
        offsetSeconds: 0.1,
        durationSeconds: 1.1,
        volume: 0.84,
      },
      {
        id: "affiliate-reveal-whoosh",
        kind: "scene_change",
        shotId: "affiliate-smoke-reveal",
        label: "Rook trekt op",
        family: "whoosh",
        pitch: "mid",
        afterSpeech: false,
        offsetSeconds: 1.3,
        durationSeconds: 1.2,
        volume: 0.86,
      },
    ]
    : [
      ...contactSteps,
      {
        id: "affiliate-energy-charge",
        kind: "surprise",
        shotId: "affiliate-walk-smoke",
        label: "Rising electrical energy discharge with crackling sparks, cinematic, no voice",
        family: "custom",
        pitch: "high",
        afterSpeech: false,
        offsetSeconds: 2.5,
        durationSeconds: 1.4,
        volume: 0.58,
      },
      {
        id: "affiliate-smoke-burst",
        kind: "reveal",
        shotId: "affiliate-walk-smoke",
        label: "Powerful smoke burst, light flashes and transformation impact, cinematic, no voice",
        family: "custom",
        pitch: "low",
        afterSpeech: false,
        offsetSeconds: 3.3,
        durationSeconds: 1.7,
        volume: 0.62,
      },
      {
        id: "affiliate-smoke-whoosh",
        kind: "scene_change",
        shotId: "affiliate-smoke-reveal",
        label: "Rookovergang",
        family: "whoosh",
        pitch: "low",
        afterSpeech: false,
        offsetSeconds: 0.1,
        durationSeconds: 1.1,
        volume: 0.84,
      },
      {
        id: "affiliate-reveal-whoosh",
        kind: "scene_change",
        shotId: "affiliate-smoke-reveal",
        label: "Rook trekt op",
        family: "whoosh",
        pitch: "mid",
        afterSpeech: false,
        offsetSeconds: 1.3,
        durationSeconds: 1.2,
        volume: 0.86,
      },
    ];

  return {
    title: AFFILIATE_LIVE_TITLE,
    shots: options?.transformationOnly ? shots.filter((shot) => shot.id === "affiliate-walk-smoke" || shot.id === "affiliate-smoke-reveal") : shots,
    sfxCues,
  };
}
