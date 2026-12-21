/**
 * Episode 3 concept version 9.
 * Version 8 plates stay the last rendered pictures.
 * Desired outfits are not reported as rendered.
 */

import { clothingPrompt, episode3ChristmasVisitChoices } from "@/lib/studio-live-clothing";
import { pickDistinctOutfits } from "@/lib/studio-digital-wardrobe";
import { missingReferenceBlocksInvention, planFlashback } from "@/lib/studio-live-flashback";
import {
  EPISODE_3_REQUIRED_REFERENCE_IDS,
  EPISODE_3_SHOT_REFERENCE_BINDINGS,
  episode3ReferenceRouting,
  listAvailableEpisode3References,
} from "@/lib/studio-episode-3-demy-references";

export const EPISODE_3_V9_COMMERCIAL_VO =
  "Ook zin in verse oliebollen? Haal ze bij Demy van Sweet & Salt, bij de Praxis in Vlaardingen.";

export const EPISODE_3_V9_BUSINESS_CARD = [
  "Oliebollenkraam Vlaardingen",
  "Demy · Sweet & Salt",
  "Zevenmanshaven Oost 4",
] as const;

export const DEMY_REQUIRED_REFERENCES = EPISODE_3_REQUIRED_REFERENCE_IDS;

export type V9PlateStatus = "reuse_environment_only" | "correct_clothing" | "replace_with_flashback" | "pending_references" | "ready_to_produce";

export type V9ShotConcept = {
  id: string;
  currentPlateKeptAsHistory: true;
  renderedInV9: boolean;
  status: V9PlateStatus;
  characters: string[];
  desiredOutfitIds: Record<string, string>;
  note: string;
};

const WINTER = pickDistinctOutfits({
  characterNames: ["Sergio", "Rasta", "DESIGNER", "CHEFF"],
  category: "winter",
});

function outfitMap(names: string[]): Record<string, string> {
  return Object.fromEntries(WINTER.filter((row) => names.includes(row.characterName)).map((row) => [row.characterName, row.outfit.id]));
}

function flashbackStatus(availableIds: string[], shotId: string, fallback: V9PlateStatus): V9PlateStatus {
  const needed = (EPISODE_3_SHOT_REFERENCE_BINDINGS[shotId] ?? []).filter((id) => id !== "stall-20261029_164606");
  if (needed.length === 0) return fallback === "pending_references" ? "ready_to_produce" : fallback;
  return needed.every((id) => availableIds.includes(id)) ? "ready_to_produce" : "pending_references";
}

export function episode3V9ShotList(availableIds = listAvailableEpisode3References(), rendered = false): V9ShotConcept[] {
  const refsReady = DEMY_REQUIRED_REFERENCES.every((id) => availableIds.includes(id));
  const clothingNote = rendered ? "Winterkleding is in versie 9 gerenderd. Versie 8 blijft historie." : "Winterkleding nog niet gerenderd.";
  const flashNote = rendered ? "Flashbackplaat is in versie 9 gerenderd." : "Nog niet gerenderd.";
  return [
    { id: "ep3-plant", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: "correct_clothing", characters: ["DESIGNER", "Rasta"], desiredOutfitIds: outfitMap(["DESIGNER", "Rasta"]), note: clothingNote },
    { id: "ep3-oliebollen", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: "correct_clothing", characters: ["DESIGNER"], desiredOutfitIds: outfitMap(["DESIGNER"]), note: clothingNote },
    { id: "ep3-rasta", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: "correct_clothing", characters: ["Rasta"], desiredOutfitIds: outfitMap(["Rasta"]), note: clothingNote },
    { id: "ep3-count", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: "correct_clothing", characters: ["DESIGNER"], desiredOutfitIds: outfitMap(["DESIGNER"]), note: clothingNote },
    { id: "ep3-rasta-twenty", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: "correct_clothing", characters: ["Rasta"], desiredOutfitIds: outfitMap(["Rasta"]), note: clothingNote },
    { id: "ep3-cheff", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: "correct_clothing", characters: ["CHEFF"], desiredOutfitIds: outfitMap(["CHEFF"]), note: clothingNote },
    { id: "ep3-sergio", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: "correct_clothing", characters: ["Sergio", "CHEFF"], desiredOutfitIds: outfitMap(["Sergio", "CHEFF"]), note: clothingNote },
    { id: "ep3-cheff-bag", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: "correct_clothing", characters: ["CHEFF", "Sergio"], desiredOutfitIds: outfitMap(["CHEFF", "Sergio"]), note: clothingNote },
    { id: "ep3-bag-closeup", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: "correct_clothing", characters: ["Sergio"], desiredOutfitIds: outfitMap(["Sergio"]), note: clothingNote },
    { id: "ep3-flashback-transition", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: flashbackStatus(availableIds, "ep3-flashback-transition", "pending_references"), characters: [], desiredOutfitIds: {}, note: rendered ? "Titel 10 MINUTEN EERDER… is gemonteerd." : "Whoosh, terugspoelen, titel 10 MINUTEN EERDER… Nog te monteren. Geen fotoreferentie nodig." },
    { id: "ep3-flashback-stall", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: flashbackStatus(availableIds, "ep3-flashback-stall", "pending_references"), characters: ["Sergio"], desiredOutfitIds: outfitMap(["Sergio"]), note: refsReady ? `Huidige kraam, Sweet & Salt en Praxis. Street View alleen lokaal. ${flashNote}` : "Echte kraam, Sweet & Salt links, Praxis rechts. Referenties ontbreken." },
    { id: "ep3-flashback-product", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: refsReady ? "ready_to_produce" : "replace_with_flashback", characters: [], desiredOutfitIds: {}, note: refsReady ? `Productclose-up van de echte vitrine. ${flashNote}` : "Huidige close-up is een fictieve kraam, geen Demy-locatie." },
    { id: "ep3-flashback-demy", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: flashbackStatus(availableIds, "ep3-flashback-demy", "pending_references"), characters: ["Demy"], desiredOutfitIds: {}, note: refsReady ? `Demy achter haar eigen balie, zonder spraak. ${flashNote}` : "Demy-gezicht ontbreekt. Geen vervanger verzinnen. Demy spreekt niet." },
    { id: "ep3-flashback-handover", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: flashbackStatus(availableIds, "ep3-flashback-handover", "pending_references"), characters: ["Sergio", "Demy"], desiredOutfitIds: outfitMap(["Sergio"]), note: refsReady ? `Demy overhandigt de papieren zak. ${flashNote}` : "Zelfde zak als in de woonkamer. Sergio in dezelfde winteroutfit." },
    { id: "ep3-flashback-leave", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: flashbackStatus(availableIds, "ep3-flashback-leave", "pending_references"), characters: ["Sergio"], desiredOutfitIds: outfitMap(["Sergio"]), note: refsReady ? `Wijder buitenshot met kraam, Sweet & Salt en Praxis. ${flashNote}` : "Buitenshot met kraam, Sweet & Salt en Praxis. Praxis is herkenningspunt, geen samenwerking." },
    { id: "ep3-return-living-room", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: "reuse_environment_only", characters: ["CHEFF"], desiredOutfitIds: outfitMap(["CHEFF"]), note: "Match cut via dezelfde papieren zak. CHEFF kijkt nog naar de zak. Geen nieuwe gesproken regel." },
    { id: "ep3-final-pose", currentPlateKeptAsHistory: true, renderedInV9: rendered, status: "correct_clothing", characters: ["Sergio", "Rasta", "DESIGNER", "CHEFF"], desiredOutfitIds: outfitMap(["Sergio", "Rasta", "DESIGNER", "CHEFF"]), note: clothingNote },
  ];
}

export function episode3V9ReferenceInventory(availableIds: string[]) {
  return {
    ...missingReferenceBlocksInvention(availableIds, [...DEMY_REQUIRED_REFERENCES]),
    ...episode3ReferenceRouting(availableIds),
  };
}

export function episode3V9Flashback() {
  return planFlashback({
    requested: true,
    presentLocationId: "living-room",
    flashbackLocationId: "praxis-vlaardingen-stall",
    characters: ["Sergio"],
    presentOutfitIds: { Sergio: "sergio-winter-christmas" },
    lockedObjects: [{ id: "paper-bag", shape: "full paper bag", color: "brown kraft", fill: "oliebollen", size: "full adult bag" }],
  });
}

export function episode3V9ClothingPreview() {
  return episode3ChristmasVisitChoices("Iedereen komt op kerstbezoek. Geen werkkleding en geen logo's.");
}

export function episode3V9PromptGuard(prompt: string): { staleNavy: boolean; stalePalette: boolean; staleWorkwear: boolean } {
  return {
    staleNavy: /navy outfit/i.test(prompt),
    stalePalette: /paint palette/i.test(prompt),
    staleWorkwear: /green apron with the name CHEFF|DESIGNER holds paint palette/i.test(prompt),
  };
}

export function episode3V9CostEstimate() {
  const clothingPlates = episode3V9ShotList().filter((shot) => shot.status === "correct_clothing").length;
  const flashbackNew = episode3V9ShotList().filter((shot) => shot.status === "pending_references" || shot.status === "replace_with_flashback" || shot.status === "ready_to_produce").length;
  const plateUsd = 0.04;
  return {
    clothingCorrectionPlates: clothingPlates,
    newFlashbackPlates: flashbackNew,
    estimatedPlateUsdMin: round(clothingPlates * 0.0638 + flashbackNew * plateUsd),
    estimatedPlateUsdMax: round(clothingPlates * 0.0889 + flashbackNew * 0.08),
    newEmmaVoiceUsd: 0.03,
    motionUsd: 2.8724,
    lipsyncUsd: 0.4,
    qcUsd: 0.0252,
    paidStarted: false,
  };
}

function round(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function episode3V9ClothingPrompt(): string {
  return clothingPrompt(episode3ChristmasVisitChoices("Iedereen komt op kerstbezoek. Geen werkkleding en geen logo's."));
}

export const EPISODE_3_V9_PLATE_AUDIT = [
  { shotId: "ep3-plant", characters: ["DESIGNER", "Rasta"], currentOutfit: "DESIGNER navy work apron with HomeCheff DESIGNER logo, palette and brush; Rasta olive jacket with chef-hat emblem", desiredOutfit: "DESIGNER burgundy knit; Rasta dark-green knit", reuse: "plant, pot, five oliebollen, living room", correction: "full clothing replacement", provider: "image edit after approval", estimatedUsd: "0.06-0.09" },
  { shotId: "ep3-oliebollen", characters: ["DESIGNER"], currentOutfit: "navy work apron, logo, palette, brush", desiredOutfit: "burgundy knit, no tools", reuse: "plant and five oliebollen", correction: "clothing replacement", provider: "image edit after approval", estimatedUsd: "0.06-0.09" },
  { shotId: "ep3-rasta", characters: ["Rasta"], currentOutfit: "olive jacket with white chef-hat emblem", desiredOutfit: "dark-green knit, casual shoes, no emblem", reuse: "identity, plant", correction: "jacket to sweater; previous local emblem wipe left white ghosts and must not be reused", provider: "image edit after approval", estimatedUsd: "0.06-0.09" },
  { shotId: "ep3-count", characters: ["DESIGNER"], currentOutfit: "work apron, logo, palette", desiredOutfit: "burgundy knit", reuse: "plant, five oliebollen", correction: "clothing replacement", provider: "image edit after approval", estimatedUsd: "0.06-0.09" },
  { shotId: "ep3-rasta-twenty", characters: ["Rasta"], currentOutfit: "olive jacket with emblem", desiredOutfit: "dark-green knit", reuse: "identity, plant", correction: "clothing replacement", provider: "image edit after approval", estimatedUsd: "0.06-0.09" },
  { shotId: "ep3-cheff", characters: ["CHEFF"], currentOutfit: "green apron with HomeCheff CHEFF text", desiredOutfit: "cream knit, chef hat kept, no apron, powdered sugar, bitten oliebol", reuse: "identity, chewing, plant", correction: "apron to cream sweater", provider: "image edit after approval", estimatedUsd: "0.06-0.09" },
  { shotId: "ep3-sergio", characters: ["Sergio", "CHEFF"], currentOutfit: "Sergio black polo and grey jeans; CHEFF green apron", desiredOutfit: "Sergio navy half-zip; CHEFF cream knit", reuse: "paper bag, identities", correction: "both outfits", provider: "image edit after approval", estimatedUsd: "0.06-0.09" },
  { shotId: "ep3-cheff-bag", characters: ["CHEFF", "Sergio"], currentOutfit: "CHEFF apron; Sergio polo", desiredOutfit: "cream knit and navy half-zip", reuse: "bag continuity", correction: "both outfits", provider: "image edit after approval", estimatedUsd: "0.06-0.09" },
  { shotId: "ep3-bag-closeup", characters: ["Sergio"], currentOutfit: "black polo", desiredOutfit: "navy half-zip", reuse: "bag shape and fill", correction: "Sergio clothing", provider: "image edit after approval", estimatedUsd: "0.06-0.09" },
  { shotId: "ep3-commercial-closeup", characters: [], currentOutfit: "n/a", desiredOutfit: "n/a", reuse: "none as Demy location", correction: "replace fictional stall with real vitrine products", provider: "new plate after owner approval", estimatedUsd: "0.04-0.08" },
  { shotId: "ep3-commercial-stall", characters: ["unknown vendor"], currentOutfit: "invented vendor", desiredOutfit: "Demy behind real stall, silent", reuse: "none as Demy", correction: "replace invented vendor with Demy identity reference; do not copy stall customer", provider: "new plate after owner approval", estimatedUsd: "0.04-0.08" },
  { shotId: "ep3-commercial-fry", characters: ["unknown vendor"], currentOutfit: "invented vendor", desiredOutfit: "real stall products", reuse: "none from fictional plate", correction: "replace with real stall products", provider: "new plate after owner approval", estimatedUsd: "0.04-0.08" },
  { shotId: "ep3-commercial-pack", characters: ["unknown vendor"], currentOutfit: "invented vendor", desiredOutfit: "Demy hands Sergio the same paper bag", reuse: "bag continuity target", correction: "replace invented handover", provider: "new plate after owner approval", estimatedUsd: "0.04-0.08" },
  { shotId: "ep3-final-pose", characters: ["Sergio", "Rasta", "DESIGNER", "CHEFF"], currentOutfit: "polo, olive jacket with emblem, work apron, CHEFF apron", desiredOutfit: "all four winter outfits", reuse: "group staging and plant", correction: "full clothing replacement", provider: "image edit after approval", estimatedUsd: "0.06-0.09" },
] as const;
