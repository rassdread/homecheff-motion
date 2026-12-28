/**
 * Live shot plan for the agreed affiliate smoke-transformation commercial.
 * Two start-end fragments join invisibly while all three characters are fully covered by smoke.
 */

import { isAffiliateFilmBrief } from "@/lib/studio-affiliate-film-budget";
import type { EventSfxCue } from "@/lib/studio-event-sfx";
import type { LiveShot } from "@/lib/studio-live-shot-plan";

export const AFFILIATE_LIVE_TITLE = "HomeCheff affiliatefilm";

type NamedCharacter = { id: string; name: string };

function folded(value: string): string {
  return value.toLocaleLowerCase("nl");
}

export function isAffiliateSmokeFilmBrief(text: string): boolean {
  const value = folded(text);
  return isAffiliateFilmBrief(value) && /(rook|smoke|eva|transformatieplek|verdwijnen volledig)/.test(value);
}

function pickCharacter(characters: NamedCharacter[], key: "cheff" | "designer" | "rasta", realistic: boolean): string {
  const matches = characters.filter((item) => folded(item.name).includes(key));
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

export function planAffiliateLiveShots(characters: NamedCharacter[] = []): {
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

  const shots: LiveShot[] = [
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
      prompt: [
        "Vertical 9:16 cinematic still.",
        "The original mascots CHEFF, DESIGNER and RASTA walk together toward a mysterious energy source.",
        "Keep adult human scale and the canonical clothing of each mascot.",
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
      speech: "We zijn écht! Maar hoe gaan we geld verdienen?",
      subtitle: "We zijn écht! Maar hoe gaan we geld verdienen?",
      lipsync: true,
      offScreen: false,
      characters: humans,
      locationId: "affiliate-energy",
      prompt: [
        "Vertical 9:16 cinematic still.",
        "Photorealistic RASTA speaks. Photorealistic CHEFF and DESIGNER listen with closed mouths.",
        "One mouth moves later in lipsync. Keep canonical clothing.",
        noPortal,
      ].join(" "),
    },
    {
      id: "affiliate-eva",
      seconds: 5,
      speaker: eva,
      speech: "Je verdient commissie bij iedere geldige betaalde aankoop, niet bij een klik of aanmelding alleen.",
      subtitle: "Commissie alleen bij een geldige betaalde aankoop.",
      lipsync: true,
      offScreen: false,
      characters: [eva, cheffReal],
      locationId: "affiliate-website",
      prompt: [
        "Vertical 9:16 cinematic still.",
        "Eva, an adult Dutch woman, explains the HomeCheff affiliate programme beside a real website view.",
        "No guaranteed income. No fake dashboard. Photorealistic CHEFF listens with a closed mouth.",
        "After this shot the real uploaded website and the official end card follow in montage.",
      ].join(" "),
    },
  ];

  const sfxCues: EventSfxCue[] = [
    {
      id: "affiliate-smoke-burst",
      kind: "reveal",
      shotId: "affiliate-walk-smoke",
      label: "Rook, lichtflitsen en vonken",
      family: "custom",
      pitch: "mid",
      afterSpeech: false,
      offsetSeconds: 3.2,
      durationSeconds: 1.8,
      volume: 0.86,
    },
    {
      id: "affiliate-reveal-whoosh",
      kind: "scene_change",
      shotId: "affiliate-smoke-reveal",
      label: "Rook trekt op",
      family: "whoosh",
      pitch: "low",
      afterSpeech: false,
      offsetSeconds: 1.4,
      durationSeconds: 1.2,
      volume: 0.7,
    },
  ];

  return { title: AFFILIATE_LIVE_TITLE, shots, sfxCues };
}
