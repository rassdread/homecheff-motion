/**
 * Quality gates and the repair choice.
 * A check without a measurement stays manual. No invented score.
 */

export type CheckMoment = "before-request" | "after-result" | "after-edit";
export type CheckReliability = "measured" | "probable" | "manual" | "unavailable";

export type QualityCheck = {
  id: string;
  moment: CheckMoment;
  subject: string;
  reliability: CheckReliability;
  method: string;
};

export const QUALITY_CHECKS: QualityCheck[] = [
  { id: "identity", moment: "before-request", subject: "personage", reliability: "manual", method: "De referentie wordt meegegeven. Een gezicht wordt niet automatisch herkend." },
  { id: "outfit-token", moment: "after-result", subject: "kleding", reliability: "measured", method: "Een vastgelegd label wordt vergeleken met de goedgekeurde look." },
  { id: "one-face", moment: "before-request", subject: "lipsync", reliability: "measured", method: "De aanvraag telt het aantal zichtbare sprekende gezichten." },
  { id: "listener-mouth", moment: "after-result", subject: "lipsync", reliability: "manual", method: "Of een luisteraar meepraat, beoordeelt een mens." },
  { id: "speech-level", moment: "after-edit", subject: "audio", reliability: "measured", method: "Een zin meer dan 6 dB onder de mediaan is te zacht." },
  { id: "music-over-voice", moment: "after-edit", subject: "audio", reliability: "probable", method: "Een luidere muziektrack dan de stem is een waarschuwing, geen verstaanbaarheidsmeting." },
  { id: "product-complete", moment: "after-result", subject: "product", reliability: "manual", method: "Of het product is afgesneden, volgt uit het beeld." },
  { id: "text-inside-frame", moment: "after-edit", subject: "montage", reliability: "measured", method: "Tekstcoördinaten buiten 0 tot 1 worden tegengehouden." },
  { id: "black-frame", moment: "after-edit", subject: "montage", reliability: "unavailable", method: "Er is geen framevoor-frame-meting in deze fase." },
  { id: "logo-sharpness", moment: "after-edit", subject: "montage", reliability: "manual", method: "Scherpte van het logo wordt niet uit pixels berekend." },
  { id: "reference-file", moment: "before-request", subject: "personage", reliability: "measured", method: "De meegestuurde referentie is een bestand, geen tekstzin." },
  { id: "outfit-pixels", moment: "after-result", subject: "kleding", reliability: "manual", method: "Broek, jas en schoenen worden op het beeld bekeken. Een label is geen meting." },
  { id: "product-pixels", moment: "after-edit", subject: "product", reliability: "manual", method: "Draadjes, kralen en het strikje worden op de uitsnede bekeken." },
  { id: "explicit-count", moment: "after-result", subject: "scène", reliability: "manual", method: "Een gevraagd aantal geldt voor het hele beeld, de voorgrond, de achtergrond en elk vervolgshot. Alleen de hoofdgroep tellen is geen goedkeuring." },
];

export type HistoricalCase = {
  id: string;
  name: string;
  expected: string;
  method: string;
  reliability: CheckReliability;
  repair: "local" | "lipsync" | "motion" | "image" | "manual";
  bearer: "studio" | "included" | "customer";
  file: string | null;
};

export const HISTORICAL_CASES: HistoricalCase[] = [
  { id: "grey-jeans", name: "Grijze broek", expected: "donkerblauw", method: "Label op het overzicht. Een grove kleurmeting van het hele beeld raakt vooral gras en telt niet.", reliability: "manual", repair: "image", bearer: "included", file: "phase4f9/film/4f14/beoordeling/kleding-overzicht.png" },
  { id: "white-sole", name: "Witte zool", expected: "zwart", method: "Label tegen de goedgekeurde schoen.", reliability: "measured", repair: "image", bearer: "included", file: "phase4f9/film/4f14/beoordeling/kleding-overzicht.png" },
  { id: "slim-cheff", name: "Smallere CHEFF", expected: "eigen bouw", method: "Geen lichaamsmeting beschikbaar.", reliability: "manual", repair: "image", bearer: "included", file: null },
  { id: "hat-on-rasta", name: "Koksmuts bij Rasta", expected: "geen muts", method: "Accessoire hoort bij CHEFF, niet bij Rasta.", reliability: "measured", repair: "image", bearer: "studio", file: null },
  { id: "sync-lipsync", name: "Sync-lipsync", expected: "niet gebruiken", method: "De techniek staat geblokkeerd.", reliability: "measured", repair: "lipsync", bearer: "studio", file: null },
  { id: "weak-articulation", name: "Zwakke articulatie", expected: "zichtbare mond", method: "Geen mondmeting op de tuinopname.", reliability: "manual", repair: "lipsync", bearer: "included", file: null },
  { id: "quiet-mon-dieu", name: "Zachte Mon dieu", expected: "verstaanbaar", method: "De eerdere montage zette +3,72 dB. Dat is een productierecord, geen nieuwe meting.", reliability: "measured", repair: "local", bearer: "studio", file: "phase4f9/film/4f14/parts/surprise.mp4" },
  { id: "cut-basket", name: "Afgesneden mand", expected: "mand in beeld", method: "Het overzicht bestaat. Een uitsnede wordt niet automatisch gemeten.", reliability: "manual", repair: "local", bearer: "included", file: "phase4f9/film/4f14/beoordeling/mand-overzicht.png" },
  { id: "silent-tomato-line", name: "Geen mond bij tomaatjes", expected: "lipsync bij spraak", method: "Spraak zonder lipsync-vlag in de shotadministratie.", reliability: "measured", repair: "lipsync", bearer: "included", file: "phase4f9/film/4f14/parts/tomatoes-say.mp4" },
  { id: "wrong-dance", name: "Verkeerde dans", expected: "gevraagde beweging", method: "Dansen tegen lopen is een menselijke controle.", reliability: "manual", repair: "motion", bearer: "included", file: "phase4f9/motion/rasta-dance-4f13.mp4" },
  { id: "wide-smile", name: "Overdreven glimlach", expected: "ingehouden", method: "Het acteerprofiel van Sergio. Geen gezichtsmeting.", reliability: "manual", repair: "motion", bearer: "included", file: "phase4f9/film/4f14/beoordeling/sergio.mp4" },
  { id: "soft-logo", name: "Onscherp logo", expected: "scherp bronlogo", method: "logo-nu.png is 108 bij 168. De bron is 722 bij 1153. Dat toont een klein bestand, geen scherptecijfer.", reliability: "probable", repair: "local", bearer: "studio", file: "phase4f9/film/4f17/beoordeling/logo-nu.png" },
  { id: "credit-place", name: "Vermelding op de kraag", expected: "linksboven, weg bij de eindkaart", method: "4F.18 is de afgekeurde plek. 4F.19 is de goedgekeurde. Geen nieuwe pixelmeting.", reliability: "manual", repair: "local", bearer: "studio", file: "phase4f9/film/4f18/definitief.mp4" },
  { id: "missing-vegetables", name: "Groente ontbreekt", expected: "groente tijdens die zin", method: "Alleen als de scèneadministratie de groente mist.", reliability: "measured", repair: "image", bearer: "included", file: "phase4f9/film/4f14/parts/produce.mp4" },
  { id: "wrong-clothes-ref", name: "Verkeerde kledingreferentie", expected: "goedgekeurde referentie", method: "De gekozen referentie wordt met de goedgekeurde look vergeleken.", reliability: "measured", repair: "image", bearer: "included", file: "phase4f9/film/4f14/beoordeling/kleding-oud.mp4" },
];

export function compareLabel(expected: string, observed: string | null): { detected: boolean; reliability: CheckReliability } {
  if (!observed) return { detected: false, reliability: "unavailable" };
  const same = expected.toLocaleLowerCase("nl") === observed.toLocaleLowerCase("nl");
  return { detected: !same, reliability: "measured" };
}

export function reviewHistorical(observed: Record<string, string | null>): {
  tested: number;
  detected: number;
  falsePositives: number;
} {
  let detected = 0;
  let falsePositives = 0;
  for (const item of HISTORICAL_CASES) {
    const value = observed[item.id];
    if (value == null) continue;
    const result = compareLabel(item.expected, value);
    if (result.detected) detected += 1;
    if (!result.detected && value !== item.expected) falsePositives += 1;
  }
  const approved = compareLabel("donkerblauw", "donkerblauw");
  if (approved.detected) falsePositives += 1;
  return { tested: HISTORICAL_CASES.length, detected, falsePositives };
}

export type RepairClass = "technical" | "deviation" | "creative" | "local";

export function planRepair(input: { kind: RepairClass; sceneId: string; observed: string }): {
  cause: RepairClass;
  sceneId: string;
  method: string;
  providerUsd: number | null;
  studioPays: boolean;
  customerPays: boolean;
  sent: false;
} {
  const local = input.kind === "local" || input.kind === "technical";
  return {
    cause: input.kind,
    sceneId: input.sceneId,
    method: local ? "Lokale tekst, audio of uitsnede." : input.kind === "creative" ? "Nieuwe offerte voor de nieuwe wens." : "Eén gerichte herstelronde op het afwijkende onderdeel.",
    providerUsd: local ? 0 : null,
    studioPays: input.kind === "technical" || input.kind === "local",
    customerPays: input.kind === "creative",
    sent: false,
  };
}

export function facesAllowed(count: number): boolean {
  return count === 1;
}

export function textInsideFrame(x: number, y: number): boolean {
  return x >= 0 && x <= 1 && y >= 0 && y <= 1;
}

const COUNT_WORDS: Record<string, number> = {
  een: 1,
  één: 1,
  one: 1,
  twee: 2,
  two: 2,
  drie: 3,
  three: 3,
  vier: 4,
  four: 4,
  vijf: 5,
  five: 5,
  zes: 6,
  six: 6,
  zeven: 7,
  seven: 7,
  acht: 8,
  eight: 8,
  negen: 9,
  nine: 9,
  tien: 10,
  ten: 10,
};

const COUNTABLE_NOUN = "plantjes|planten|plant|producten|product|medewerkers|medewerker|auto's|autos|auto|honden|hond|boompjes|bomen|boom";

export type ExplicitObjectCount = { count: number; noun: string };

export function explicitObjectCount(text: string): ExplicitObjectCount | null {
  const normalized = text.toLocaleLowerCase("nl").normalize("NFD").replace(/\p{M}/gu, "").replace(/[’]/g, "'");
  const match = normalized.match(new RegExp(`(?:^|\\s)(?:exact\\s+)?(\\d+|${Object.keys(COUNT_WORDS).join("|")})\\s+(${COUNTABLE_NOUN})(?=\\s|[.,!?]|$)`));
  if (!match?.[1] || !match[2]) return null;
  const count = /^\d+$/.test(match[1]) ? Number(match[1]) : COUNT_WORDS[match[1]];
  if (!count || count < 1) return null;
  return { count, noun: match[2] };
}

export type CountShotReview = {
  id: string;
  wholeFrameEqualsRequest: boolean | null;
  holdingSameObject: boolean | null;
};

export function reviewSceneCount(input: {
  requested: number;
  shots: CountShotReview[];
  requiredShotIds: string[];
}): { accepted: boolean; reliability: "manual"; missingShots: string[]; reasons: string[] } {
  const missingShots = input.requiredShotIds.filter((id) => !input.shots.some((shot) => shot.id === id));
  const reasons: string[] = [];
  for (const shot of input.shots) {
    if (shot.wholeFrameEqualsRequest == null || shot.holdingSameObject == null) {
      reasons.push(`${shot.id}: het hele beeld is niet geteld`);
    } else if (!shot.wholeFrameEqualsRequest || shot.holdingSameObject) {
      reasons.push(`${shot.id}: niet exact ${input.requested} in het hele beeld`);
    }
  }
  for (const id of missingShots) reasons.push(`${id}: vervolgshot niet bekeken`);
  return {
    accepted: input.requested > 0 && missingShots.length === 0 && reasons.length === 0,
    reliability: "manual",
    missingShots,
    reasons,
  };
}

/** Handmatig bekeken op 18 december. Geen pixelmeting. */
export const CURRENT_GARDEN_PLANT_REVIEW: CountShotReview[] = [
  { id: "garden-water", wholeFrameEqualsRequest: false, holdingSameObject: false },
  { id: "garden-meet", wholeFrameEqualsRequest: false, holdingSameObject: true },
];

export const GARDEN_SCENE_IDS = ["garden-water", "garden-meet"] as const;

export const GARDEN_CONTINUITY_REPAIR = {
  sent: true as const,
  actualUsd: 0.152,
  approval: "APPROVED_TWO_PLATES_MAX_0_24" as const,
  audioUntouched: true,
  plates: [
    {
      id: "garden-water",
      beats: "0–5,6 s",
      expectedUsd: 0.0635,
      ceilingUsd: 0.12,
      precedent: "plate:garden-water",
      prompt: "Rasta houdt de gieter vast en geeft de vijf grote planten water. Langs de schutting alleen sierplanten.",
    },
    {
      id: "garden-meet",
      beats: "5,6–29,7 s",
      expectedUsd: 0.0757,
      ceilingUsd: 0.12,
      precedent: "plate:garden-meet",
      includesPreparedClothingRepair: true,
      prompt: "Lege handen. De gieter staat op het gras. Dezelfde vijf grote planten en de oorspronkelijke kleding.",
    },
  ],
  expectedUsd: 0.1392,
  ceilingUsd: 0.24,
  additionalVersusClothingOnlyUsd: 0.0635,
  additionalCeilingUsd: 0.12,
} as const;
