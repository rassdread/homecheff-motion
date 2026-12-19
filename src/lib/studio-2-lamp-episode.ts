/**
 * Prepared episode "Onder de lampen".
 * The script is the customer's. Technical clothing rules stay out of the lines.
 * Nothing in this file is sent to a provider.
 */

import { documentedTtsUsd, MEASURED_CHARACTER_USD } from "@/lib/comedy-production-board";
import { q3Turbo1080Quote, viduLipsyncQuote } from "@/lib/comedy-cinematic-budget";
import { COMEDY_STILL_PROVIDER_USD } from "@/lib/studio-comedy-sources";
import type { CustomerIntent } from "@/lib/studio-2-customer-intent";
import type { EpisodePayload, EpisodePreparation } from "@/lib/studio-2-episode-plan";
import { APPROVED_CHARACTER_VOICES } from "@/lib/studio-approved-character-voices";

export const LAMP_TITLE = "Alles uit eigen tuin — Onder de lampen";

export const LAMP_SCRIPT = [
  { speaker: "DESIGNER", text: "Hé Rasta… ik verkoop ook boompjes op HomeCheff." },
  { speaker: "Rasta", text: "Serieus?! Hoeveel heb je er dan?" },
  { speaker: "DESIGNER", text: "Een stuk of twintig… allemaal binnen, onder de lampen." },
  { speaker: "Rasta", text: "TWINTIG?! Binnen?! Onder de lampen?!" },
  { speaker: "Rasta", text: "Broer! Ik heb er maar vijf en ik mag niks!" },
  { speaker: "CHEFF", text: "Mon dieu… laat ze eens zien!" },
  { speaker: "DESIGNER", text: "Mooi hè? Helemaal zelf gemaakt." },
  { speaker: "Rasta", text: "Dus als ik er lampjes in hang…" },
  { speaker: "Sergio", text: "Nee, broer." },
] as const;

export const DESIGNER_PRODUCT = {
  id: "b0cfeaa5-9978-47cf-b7bd-7a4d2ba0d0e9",
  name: "Gekleurd handgemaakt kralenboompje",
  detail: "Ring van 20 cm, met verlichting",
  category: "DESIGNER",
  seller: "Wioleta Kozlik",
  place: "Schiedam",
  ownedByRequestingCustomer: false,
  externalProcessing: false,
  publication: false,
  rights: "reference-only",
  futureConsent: "Een aanbieder kan later toestemming geven voor een promotie. Die toestemming staat hier niet.",
} as const;

const DESIGNER_BRIEF = [
  "Adult woman, clearly grown up.",
  "Attractive, sensual and stylish. Confident, playful and mischievous. Creative and enterprising.",
  "Expressive eyes and a subtle smile. Elegant and feminine.",
  "Purple accents from the DESIGNER identity.",
  "The same high-quality stylized 3D look as CHEFF and Rasta, with her own recognizable identity.",
  "Do not copy a chef hat, dreadlocks, a dark polo, dark blue jeans, black soles, or any other character's clothes or accessories.",
  "She is a fictional mascot and is not the seller of the product.",
].join(" ");

export function isLampEpisodeRequest(value: string): boolean {
  const text = value.toLocaleLowerCase("nl");
  const title = text.includes("onder de lampen") && text.includes("alles uit eigen tuin");
  const line = text.includes("ik verkoop ook boompjes") || text.includes("kralenboompje");
  return title || line;
}

/** About fourteen characters per second, with a short pause. An estimate, not a recording. */
export function estimatedSpeechSeconds(text: string): number {
  return Math.min(8, Math.max(2, Math.round([...text].length / 14)));
}

function payload(shotId: string, seconds: number, action: EpisodePayload["action"]): EpisodePayload {
  if (action === "speech") {
    return { provider: "elevenlabs", endpoint: "POST /v1/text-to-speech", model: "existing-voice", resolution: "audio", seconds, audio: true, faces: 0, sent: false, shotId, action };
  }
  if (action === "lipsync") {
    return { provider: "vidu", endpoint: "POST /ent/v2/lip-sync", model: "lip-sync", resolution: "1080p", seconds, audio: false, faces: 1, sent: false, shotId, action };
  }
  return { provider: "vidu", endpoint: "POST /ent/v2/img2video", model: "viduq3-turbo", resolution: "1080p", seconds, audio: false, faces: 0, sent: false, shotId, action };
}

export function prepareDesignerCharacter(): {
  kind: "fictional";
  photoRequired: false;
  brief: string;
  views: string[];
  voice: { name: "Lucy"; assigned: boolean; reason: string };
  reusable: true;
  requests: Array<{ provider: "openai"; endpoint: "POST /v1/images/generations"; sent: false; prompt: string }>;
} {
  const lucy = Object.values(APPROVED_CHARACTER_VOICES).find((voice) => voice.voiceName === "Lucy");
  return {
    kind: "fictional",
    photoRequired: false,
    brief: DESIGNER_BRIEF,
    views: ["identiteit", "volledig lichaam", "gezicht", "neutrale mond", "kleding"],
    voice: {
      name: "Lucy",
      assigned: Boolean(lucy),
      reason: lucy
        ? "Lucy is de bestaande voorkeursstem van het oorspronkelijke personage. Een Nederlandse opname is niet gevonden. Commerciële publicatie is niet gecontroleerd. Er is geen nieuwe kloon gemaakt."
        : "Lucy staat niet in de catalogus.",
    },
    reusable: true,
    requests: ["identiteit", "gezicht", "neutrale mond", "kleding"].map((view) => ({
      provider: "openai" as const,
      endpoint: "POST /v1/images/generations" as const,
      sent: false as const,
      prompt: `${DESIGNER_BRIEF} View: ${view}. The existing full-body image stays. No text.`,
    })),
  };
}

export type EpisodeEstimate = {
  listedProviderUsd: number;
  simulationUsd: 0;
  customerHc: null;
  unknown: string[];
  firstEpisodeUsd: number;
  nextEpisodeUsd: number;
  repairReserveUsd: number;
  withOneRepairUsd: number;
  promoDiscount: 0;
  detail: {
    characterImages: number;
    characterImageUsd: number;
    sceneImagesFirst: number;
    sceneImagesNext: number;
    imageDeltaUsd: number;
    motionSeconds: number;
    motionUsd: number;
    lipsyncUsd: number;
    speechUsd: number;
    payloadCount: number;
    repairNote: string;
  };
};

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function estimateLampEpisode(): EpisodeEstimate {
  const designer = prepareDesignerCharacter();
  const episode = prepareLampEpisode({ requestText: LAMP_TITLE, locale: "nl" } as CustomerIntent);
  const motionSeconds = episode.shots.filter((shot) => shot.id === "designer-entrance" || shot.id === "group-garden" || shot.lipsync === "one-face").reduce((total, shot) => total + shot.seconds, 0);
  const speaking = episode.shots.filter((shot) => shot.lipsync === "one-face");
  let motionUsd = 0;
  let remaining = motionSeconds;
  while (remaining > 0) {
    const chunk = Math.min(16, remaining);
    motionUsd += q3Turbo1080Quote(chunk).usd;
    remaining -= chunk;
  }
  const lipsync = speaking.reduce((total, shot) => total + viduLipsyncQuote(shot.seconds).usd, 0);
  const speech = LAMP_SCRIPT.reduce((total, line) => total + documentedTtsUsd([...line.text].length), 0);
  const characterImages = designer.requests.length;
  const sceneImagesFirst = 2;
  const sceneImagesNext = 1;
  const images = (characterImages + sceneImagesFirst) * COMEDY_STILL_PROVIDER_USD;
  const recurringImages = sceneImagesNext * COMEDY_STILL_PROVIDER_USD;
  const first = round4(images + motionUsd + lipsync + speech);
  const next = round4(recurringImages + motionUsd + lipsync + speech);
  const repair = round4(viduLipsyncQuote(3).usd + documentedTtsUsd(40));
  return {
    listedProviderUsd: first,
    simulationUsd: 0,
    customerHc: null,
    unknown: [
      "De klantprijs voor nieuwe beelden, beweging, spraak en lipsync is niet geactiveerd.",
      "De lijstprijs van een beeld is $0,04. De eerdere comedybeelden kostten meer. Het verschil blijft onbekend.",
      "Muziekrechten van de gegenereerde reggae zijn niet bevestigd.",
    ],
    firstEpisodeUsd: first,
    nextEpisodeUsd: next,
    repairReserveUsd: repair,
    withOneRepairUsd: round4(first + repair),
    promoDiscount: 0,
    detail: {
      characterImages,
      characterImageUsd: round4(characterImages * COMEDY_STILL_PROVIDER_USD),
      sceneImagesFirst,
      sceneImagesNext,
      imageDeltaUsd: round4((characterImages + sceneImagesFirst - sceneImagesNext) * COMEDY_STILL_PROVIDER_USD),
      motionSeconds,
      motionUsd: round4(motionUsd),
      lipsyncUsd: round4(lipsync),
      speechUsd: round4(speech),
      payloadCount: episode.payloads.length,
      repairNote: "Eén lipsync van 3 seconden telt als één blok van 5 seconden, $0,10, plus 40 tekens spraak, $0,0032.",
    },
  };
}

export function prepareLampEpisode(intent: Pick<CustomerIntent, "locale" | "requestText">): EpisodePreparation {
  const nl = intent.locale === "nl";
  const speak = (text: string) => estimatedSpeechSeconds(text);
  const shots = [
    { id: "garden-open", title: nl ? "Rasta in de tuin" : "Rasta in the garden", seconds: 4, camera: "wide", gaze: nl ? "Rasta staat ontspannen. De tuin blijft de tuin." : "Rasta is relaxed. The garden stays the garden.", speech: null, lipsync: "none" as const, reuse: true },
    { id: "designer-entrance", title: nl ? "DESIGNER komt aan" : "DESIGNER arrives", seconds: 5, camera: "wide", gaze: nl ? "DESIGNER loopt zelfverzekerd binnen. Twee beelden: begin en eind van de stap." : "DESIGNER walks in with confidence. Two frames: the start and the end of the step.", speech: null, lipsync: "none" as const, reuse: false },
    { id: "close-designer-hello", title: "DESIGNER", seconds: speak(LAMP_SCRIPT[0].text), camera: "close_up", gaze: nl ? "Eén mond. Speels en zelfverzekerd." : "One mouth. Playful and confident.", speech: LAMP_SCRIPT[0].text, lipsync: "one-face" as const, reuse: false },
    { id: "close-rasta-count", title: "Rasta", seconds: speak(LAMP_SCRIPT[1].text), camera: "close_up", gaze: nl ? "Eén mond. Rasta is nieuwsgierig." : "One mouth. Rasta is curious.", speech: LAMP_SCRIPT[1].text, lipsync: "one-face" as const, reuse: false },
    { id: "close-designer-lamps", title: "DESIGNER", seconds: speak(LAMP_SCRIPT[2].text), camera: "close_up", gaze: nl ? "Eén mond. De onthulling blijft bij haar." : "One mouth. The reveal stays with her.", speech: LAMP_SCRIPT[2].text, lipsync: "one-face" as const, reuse: false },
    { id: "music-stop", title: nl ? "Muziek stopt" : "Music stops", seconds: 1, camera: "wide", gaze: nl ? "De reggae stopt lokaal. Niemand spreekt." : "The reggae stops locally. Nobody speaks.", speech: null, lipsync: "none" as const, reuse: true },
    { id: "close-rasta-shock", title: "Rasta", seconds: speak(LAMP_SCRIPT[3].text), camera: "close_up", gaze: nl ? "Eén mond. Verontwaardigd, niet naar een ander gezicht." : "One mouth. Indignant, not toward another face.", speech: LAMP_SCRIPT[3].text, lipsync: "one-face" as const, reuse: false },
    { id: "reaction-sergio", title: nl ? "Sergio luistert" : "Sergio listens", seconds: 2, camera: "close_up", gaze: nl ? "Sergio kijkt rustig. Zijn mond blijft dicht. Geen overdreven glimlach." : "Sergio looks calm. His mouth stays closed. No wide smile.", speech: null, lipsync: "none" as const, reuse: true },
    { id: "close-rasta-five", title: "Rasta", seconds: speak(LAMP_SCRIPT[4].text), camera: "close_up", gaze: nl ? "Eén mond. Hij kijkt naar Sergio, Sergio spreekt niet." : "One mouth. He looks at Sergio. Sergio does not speak.", speech: LAMP_SCRIPT[4].text, lipsync: "one-face" as const, reuse: false },
    { id: "close-cheff", title: "CHEFF", seconds: speak(LAMP_SCRIPT[5].text), camera: "close_up", gaze: nl ? "Eén mond. CHEFF is enthousiast. Zijn bouw en muts blijven van hem." : "One mouth. CHEFF is enthusiastic. His build and hat stay his.", speech: LAMP_SCRIPT[5].text, lipsync: "one-face" as const, reuse: false },
    { id: "product-close", title: nl ? "Kralenboompje" : "Bead tree", seconds: 4, camera: "close_up", gaze: nl ? "Alleen het handgemaakte verlichte boompje. Geen nieuw productbeeld." : "Only the handmade lighted tree. No new product picture.", speech: null, lipsync: "none" as const, reuse: true },
    { id: "close-designer-made", title: "DESIGNER", seconds: speak(LAMP_SCRIPT[6].text), camera: "close_up", gaze: nl ? "Eén mond. Trots en speels." : "One mouth. Proud and playful.", speech: LAMP_SCRIPT[6].text, lipsync: "one-face" as const, reuse: false },
    { id: "reaction-rasta", title: nl ? "Rasta kijkt" : "Rasta looks", seconds: 3, camera: "close_up", gaze: nl ? "Hij kijkt van het boompje naar zijn planten. De mond blijft dicht." : "He looks from the tree to his plants. The mouth stays closed.", speech: null, lipsync: "none" as const, reuse: true },
    { id: "close-rasta-lights", title: "Rasta", seconds: speak(LAMP_SCRIPT[7].text), camera: "close_up", gaze: nl ? "Eén mond. De zin blijft een grap, geen aanbod." : "One mouth. The line stays a joke, not an offer.", speech: LAMP_SCRIPT[7].text, lipsync: "one-face" as const, reuse: false },
    { id: "close-sergio", title: "Sergio", seconds: speak(LAMP_SCRIPT[8].text), camera: "close_up", gaze: nl ? "Eén mond. Rustig en zelfverzekerd. Alleen Sergio." : "One mouth. Calm and self-assured. Sergio only.", speech: LAMP_SCRIPT[8].text, lipsync: "one-face" as const, reuse: false },
    { id: "silence", title: nl ? "Stilte" : "Pause", seconds: 2, camera: "wide", gaze: nl ? "Korte stilte. Geen mondbeweging." : "A short pause. No mouth movement.", speech: null, lipsync: "none" as const, reuse: true },
    { id: "group-garden", title: nl ? "Samen in de tuin" : "Together in the garden", seconds: 4, camera: "wide", gaze: nl ? "Vier personages, zonder lipsync. De reggae komt terug." : "Four characters, no lip-sync. The reggae returns.", speech: null, lipsync: "none" as const, reuse: false },
    { id: "end-card", title: nl ? "Eindkaart" : "End card", seconds: 3, camera: "wide", gaze: nl ? "Logo en studiovermelding op de tijdlijn." : "Logo and studio credit on the timeline.", speech: null, lipsync: "none" as const, reuse: true },
  ];
  const payloads = shots.flatMap((shot) => {
    if (shot.lipsync === "one-face") return [payload(shot.id, shot.seconds, "motion"), payload(shot.id, shot.seconds, "lipsync"), payload(shot.id, shot.seconds, "speech")];
    if (shot.id === "designer-entrance" || shot.id === "group-garden") return [payload(shot.id, shot.seconds, "motion")];
    return [];
  });
  return {
    title: LAMP_TITLE,
    script: [...LAMP_SCRIPT],
    shots,
    matched: ["CHEFF", "Rasta", "Sergio", "Tuin", "Reggae"],
    reused: [
      nl ? "CHEFF, Rasta en Sergio, met hun eigen kleding en spel" : "CHEFF, Rasta and Sergio, each with their own clothes and performance",
      nl ? "Bestaande stemmen, geen nieuwe kloon" : "Existing voices, no new clone",
      nl ? "De tuin en de bestaande reggae" : "The garden and the existing reggae",
      nl ? "Het kralenboompje alleen als referentie" : "The bead tree as a reference only",
    ],
    generations: [
      nl ? "Nieuw fictief personage DESIGNER, nog niet besteld" : "New fictional character DESIGNER, not ordered",
      nl ? "Beweging en lipsync per gesproken close-up, audio uit bij de beweging" : "Motion and lip-sync per spoken close-up, audio off on the motion",
    ],
    continuity: [
      nl ? "Sergio's donkerblauwe jeans en zwarte zolen zijn een visuele regel, geen zin." : "Sergio's dark blue jeans and black soles are a visual rule, not a line.",
      nl ? "Die regel geldt alleen voor Sergio." : "That rule applies only to Sergio.",
      nl ? "De reclame toont alleen het handgemaakte DESIGNER-boompje." : "The commercial shows only the handmade DESIGNER tree.",
      nl ? "Er wordt niet gesuggereerd dat planten via HomeCheff worden verkocht." : "Nothing suggests the plants are sold through HomeCheff.",
    ],
    payloads,
    costNote: nl
      ? "De voorbereiding kost $0. Een echte productie kost de lijstprijs hieronder en heeft nog geen klantprijs. Er is niets verzonden."
      : "Preparation costs $0. A real production uses the list price below and has no customer price yet. Nothing was sent.",
  };
}

/** The customer's chosen short script. The longer plan stays in prepareLampEpisode. */
export const SHORT_LAMP_SCRIPT = [
  { speaker: "DESIGNER", text: "Hé Rasta… ik verkoop ook boompjes op HomeCheff." },
  { speaker: "Rasta", text: "Serieus?! Hoeveel heb je er?" },
  { speaker: "DESIGNER", text: "Een stuk of twintig… allemaal binnen, onder de lampen." },
  { speaker: "Rasta", text: "TWINTIG?! Broer, ik heb er maar vijf!" },
  { speaker: "DESIGNER", text: "Ik draai ze ook helemaal zelf." },
  { speaker: "Rasta", text: "Ja maar dat doe ik ook!" },
  { speaker: "Rasta", text: "Dus als ik er ook zo'n strikje om doe…" },
  { speaker: "Sergio", text: "Nee, broer." },
] as const;

export function measuredCharacterPreparationUsd(): number {
  const values = Object.values(MEASURED_CHARACTER_USD);
  return round4(values.reduce((total, value) => total + value, 0) / values.length);
}

export function prepareShortLampEpisode(intent: Pick<CustomerIntent, "locale" | "requestText">): EpisodePreparation & {
  historySeconds: number;
  seconds: number;
  fits: boolean;
  proposal: string | null;
} {
  const nl = intent.locale === "nl";
  const historySeconds = prepareLampEpisode(intent).shots.reduce((total, shot) => total + shot.seconds, 0);
  const speech = SHORT_LAMP_SCRIPT.map((line) => ({ text: line.text, seconds: estimatedSpeechSeconds(line.text) }));
  let shots: EpisodePreparation["shots"] = [
    { id: "close-designer-hello", title: "DESIGNER", seconds: speech[0].seconds, camera: "close_up", gaze: "Eén mond. Speels en zelfverzekerd, zonder lange aanloop.", speech: speech[0].text, lipsync: "one-face", reuse: false },
    { id: "close-rasta-count", title: "Rasta", seconds: speech[1].seconds, camera: "close_up", gaze: "Eén mond. Nieuwsgierig.", speech: speech[1].text, lipsync: "one-face", reuse: false },
    { id: "close-designer-lamps", title: "DESIGNER", seconds: speech[2].seconds, camera: "close_up", gaze: "Eén mond. De onthulling blijft bij haar.", speech: speech[2].text, lipsync: "one-face", reuse: false },
    { id: "music-stop", title: "Muziek stopt", seconds: 1, camera: "wide", gaze: "De reggae stopt lokaal zodra twintig valt. Niemand spreekt.", speech: null, lipsync: "none", reuse: true },
    { id: "close-rasta-shock", title: "Rasta", seconds: speech[3].seconds, camera: "close_up", gaze: "Eén mond. Verontwaardigd.", speech: speech[3].text, lipsync: "one-face", reuse: false },
    { id: "close-designer-made", title: "DESIGNER", seconds: speech[4].seconds, camera: "close_up", gaze: "Eén mond. Trots.", speech: speech[4].text, lipsync: "one-face", reuse: false },
    { id: "close-rasta-same", title: "Rasta", seconds: speech[5].seconds, camera: "close_up", gaze: "Eén mond. Hij herkent zijn eigen werk.", speech: speech[5].text, lipsync: "one-face", reuse: false },
    { id: "product-reveal", title: "Kralenboompje", seconds: 2, camera: "close_up", gaze: "Het boompje met het strikje. Geen nieuw productbeeld en geen foto van de verkoopster.", speech: null, lipsync: "none", reuse: true },
    { id: "close-rasta-bow", title: "Rasta", seconds: speech[6].seconds, camera: "close_up", gaze: "Eén mond. Hij kijkt van het strikje naar zijn planten.", speech: speech[6].text, lipsync: "one-face", reuse: false },
    { id: "close-sergio", title: "Sergio", seconds: speech[7].seconds, camera: "close_up", gaze: "Eén mond. Rustig. Alleen Sergio.", speech: speech[7].text, lipsync: "one-face", reuse: false },
    { id: "group-garden", title: "Samen in de tuin", seconds: 3, camera: "wide", gaze: "Muziek hervat. CHEFF schudt zijn hoofd. Geen lipsync. Studio-vermelding linksboven.", speech: null, lipsync: "none", reuse: false },
    { id: "end-card", title: "Eindkaart", seconds: 2, camera: "wide", gaze: "Logo en website. De hoekvermelding gaat weg.", speech: null, lipsync: "none", reuse: true },
  ];
  const sum = () => shots.reduce((total, shot) => total + shot.seconds, 0);
  let proposal: string | null = null;
  if (sum() > 30) {
    shots = shots.map((shot) => shot.id === "group-garden" || shot.id === "end-card" ? { ...shot, seconds: 2 } : shot);
    proposal = "De spreektekst blijft. Alleen de afsluiting is korter gezet.";
  }
  if (sum() > 30) {
    proposal = `De zinnen duren samen langer dan 30 seconden. Er is geen woord geschrapt. Een kortere versie wacht op bevestiging. Nu ${sum()} seconden.`;
  }
  const payloads = shots.flatMap((shot) => {
    if (shot.lipsync === "one-face") return [payload(shot.id, shot.seconds, "motion"), payload(shot.id, shot.seconds, "lipsync"), payload(shot.id, shot.seconds, "speech")];
    if (shot.id === "group-garden") return [payload(shot.id, shot.seconds, "motion")];
    return [];
  });
  const base = prepareLampEpisode(intent);
  return {
    ...base,
    title: `${LAMP_TITLE}, kort`,
    script: [...SHORT_LAMP_SCRIPT],
    shots,
    payloads,
    historySeconds,
    seconds: sum(),
    fits: sum() >= 25 && sum() <= 30,
    proposal,
    costNote: nl
      ? "De langere voorbereiding blijft bewaard. Deze korte versie is het voorstel. Er is niets verzonden."
      : "The longer preparation stays on file. This short version is the proposal. Nothing was sent.",
  };
}

export function estimateShortLampEpisode(): {
  designerPreparationUsd: number;
  listImageUsd: number;
  characterGradePlateUsd: number;
  motionUsd: number;
  lipsyncUsd: number;
  speechUsd: number;
  musicUsd: 0;
  assemblyUsd: 0;
  storageUsd: null;
  oneRepairUsd: number;
  twoRepairsUsd: number;
  firstUsd: number;
  recurringUsd: number;
  seconds: number;
  fits: boolean;
  imageNote: string;
} {
  const episode = prepareShortLampEpisode({ requestText: LAMP_TITLE, locale: "nl" } as CustomerIntent);
  const designerPreparationUsd = measuredCharacterPreparationUsd();
  const characterGradePlateUsd = round4(Math.max(...Object.values(MEASURED_CHARACTER_USD)));
  let motionUsd = 0;
  for (const shot of episode.shots.filter((item) => item.lipsync === "one-face" || item.id === "group-garden")) {
    motionUsd += q3Turbo1080Quote(Math.min(16, shot.seconds)).usd;
  }
  const lipsyncUsd = episode.shots.filter((shot) => shot.lipsync === "one-face").reduce((total, shot) => total + viduLipsyncQuote(shot.seconds).usd, 0);
  const speechUsd = round4(SHORT_LAMP_SCRIPT.reduce((total, line) => total + documentedTtsUsd([...line.text].length), 0));
  const repair = round4(viduLipsyncQuote(3).usd + documentedTtsUsd(40));
  return {
    designerPreparationUsd,
    listImageUsd: COMEDY_STILL_PROVIDER_USD,
    characterGradePlateUsd,
    motionUsd: round4(motionUsd),
    lipsyncUsd: round4(lipsyncUsd),
    speechUsd,
    musicUsd: 0,
    assemblyUsd: 0,
    storageUsd: null,
    oneRepairUsd: repair,
    twoRepairsUsd: round4(repair * 2),
    firstUsd: round4(designerPreparationUsd + characterGradePlateUsd + motionUsd + lipsyncUsd + speechUsd),
    recurringUsd: round4(motionUsd + lipsyncUsd + speechUsd),
    seconds: episode.seconds,
    fits: episode.fits,
    imageNote: "DESIGNER volgt het gemeten personagebedrag van 4F.19, niet vier losse lijstprijzen van $0,04. De groepsplaat gebruikt het hoogste gemeten personagebeeld. $0,04 blijft de lijstprijs van een eenvoudige generatie en is hier niet als personagebewerking gerekend.",
  };
}

export type PlannedRequest = {
  id: string;
  fn: string;
  provider: string;
  model: string;
  input: string;
  resolution: string;
  seconds: number;
  unit: string;
  usd: number;
  reuse: string;
  dependsOn: string;
  approval: string;
};

export function listShortEpisodeRequests(): PlannedRequest[] {
  const episode = prepareShortLampEpisode({ requestText: LAMP_TITLE, locale: "nl" } as CustomerIntent);
  const money = estimateShortLampEpisode();
  const designer: PlannedRequest = {
    id: "designer-character",
    fn: "Nieuw personage",
    provider: "openai",
    model: "character-grade, gemeten op 4F.19",
    input: "Tekstuele mascottebrief. Geen foto van de verkoopster.",
    resolution: "onbekend tot de route dezelfde is als 4F.19",
    seconds: 0,
    unit: "één personagevoorbereiding",
    usd: money.designerPreparationUsd,
    reuse: "Volgende afleveringen hergebruiken DESIGNER.",
    dependsOn: "Goedkeuring van het eerste beeld.",
    approval: "Klant bevestigt het personage vóór beweging.",
  };
  const plate: PlannedRequest = {
    id: "group-plate",
    fn: "Groepsplaat",
    provider: "openai",
    model: "character-grade still",
    input: "Vier personages in de bestaande tuin.",
    resolution: "1080p doel",
    seconds: 0,
    unit: "één stilstaand beeld",
    usd: money.characterGradePlateUsd,
    reuse: "De tuin zelf wordt niet opnieuw gemaakt.",
    dependsOn: "Goedgekeurde DESIGNER.",
    approval: "Klant bevestigt de groep vóór beweging.",
  };
  const motions = episode.shots.filter((shot) => shot.lipsync === "one-face" || shot.id === "group-garden").map((shot) => ({
    id: `${shot.id}-motion`,
    fn: shot.lipsync === "one-face" ? "Beweging, één gezicht" : "Groepsbeweging zonder lipsync",
    provider: "vidu",
    model: "viduq3-turbo",
    input: shot.speech ? `Close-up, audio uit. Zin: ${shot.speech}` : "Groep, audio uit, geen lipsync.",
    resolution: "1080p",
    seconds: shot.seconds,
    unit: "seconde",
    usd: q3Turbo1080Quote(shot.seconds).usd,
    reuse: shot.reuse ? "Bestaand beeld." : "Nieuwe beweging.",
    dependsOn: shot.id === "group-garden" ? "Groepsplaat." : "Personagebeeld.",
    approval: "Niet bestellen vóór het beeld is goedgekeurd.",
  }));
  const lips = episode.shots.filter((shot) => shot.lipsync === "one-face").map((shot) => ({
    id: `${shot.id}-lipsync`,
    fn: "Lipsync, één gezicht",
    provider: "vidu",
    model: "lip-sync",
    input: "De bijbehorende spraak en het close-up.",
    resolution: "1080p",
    seconds: shot.seconds,
    unit: "blok van 5 seconden",
    usd: viduLipsyncQuote(shot.seconds).usd,
    reuse: "Alleen opnieuw bij een nieuwe stem of een verkeerde mond.",
    dependsOn: `${shot.id}-motion en ${shot.id}-speech`,
    approval: "Na de beweging.",
  }));
  const speech = SHORT_LAMP_SCRIPT.map((line, index) => ({
    id: `speech-${index + 1}`,
    fn: "Spraak",
    provider: "elevenlabs",
    model: "eleven_multilingual_v2",
    input: `${line.speaker}: ${line.text}`,
    resolution: "audio",
    seconds: estimatedSpeechSeconds(line.text),
    unit: "teken",
    usd: documentedTtsUsd([...line.text].length),
    reuse: "Bestaande stem. Lucy is kandidaat en niet gekozen.",
    dependsOn: "Stemkeuze per personage.",
    approval: "Geen nieuwe kloon.",
  }));
  return [designer, plate, ...motions, ...lips, ...speech];
}
