/**
 * The recommended episode as a list of provider orders.
 * Rates come from the shared Vidu quote. Nothing here is sent.
 * A customer HC price for 1080p motion is still missing.
 */

import { documentedTtsUsd } from "@/lib/comedy-production-board";
import { SERIES_LOOK_RULE } from "@/lib/studio-2-look-order";
import { q3Turbo1080Quote, viduLipsyncQuote } from "@/lib/studio-2-vidu-quote";

export const ALREADY_PAID_USD = 0.35127;
/** Mean of the two measured plates from this episode. An estimate for the next plate, not a new invoice. */
export const MEASURED_PLATE_USD = Math.round(((0.173622 + 0.177648) / 2) * 1_000_000) / 1_000_000;

export const LAMP_LINES = [
  { id: "hello", speaker: "DESIGNER", text: "Hé Rasta… ik verkoop ook boompjes op HomeCheff.", motionSeconds: 0 },
  { id: "count", speaker: "Rasta", text: "Serieus?! Hoeveel heb je er?", motionSeconds: 0 },
  { id: "lamps", speaker: "DESIGNER", text: "Een stuk of twintig… allemaal binnen, onder de lampen.", motionSeconds: 0 },
  { id: "twenty", speaker: "Rasta", text: "TWINTIG?! Broer, ik heb er maar vijf!", motionSeconds: 0 },
  { id: "self", speaker: "DESIGNER", text: "Ik draai ze ook helemaal zelf.", motionSeconds: 0 },
  { id: "same", speaker: "Rasta", text: "Ja maar dat doe ik ook!", motionSeconds: 0 },
  { id: "come", speaker: "DESIGNER", text: "Kom… loop maar mee.", motionSeconds: 0 },
  { id: "bow", speaker: "Rasta", text: "Dus als ik er ook zo'n strikje om doe…", motionSeconds: 0 },
  { id: "no", speaker: "Sergio", text: "Nee, broer.", motionSeconds: 3 },
  { id: "close", speaker: "Emma", text: "Ook zo’n handgemaakt boompje? Bestel ’m gewoon op HomeCheff!", motionSeconds: 0 },
  { id: "studio-close", speaker: "Emma", text: "En deze video? Die maak je zelf met HomeCheff Studio.", motionSeconds: 0 },
] as const;

export function speechSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.round((words / 2.2) * 10) / 10;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function billedMotion(speech: number, forced: number): number {
  const seconds = forced > 0 ? forced : Math.ceil(speech);
  return Math.min(16, Math.max(1, seconds));
}

export type LampOrder = {
  id: string;
  scene: string;
  purpose: string;
  source: string;
  character: string;
  location: string;
  provider: string;
  model: string;
  resolution: string;
  seconds: number;
  unit: string;
  usd: number | null;
  kind: "image" | "motion" | "lipsync" | "speech";
  status: "estimated" | "blocked" | "reused";
  reusable: string;
  dependsOn: string;
  approval: string;
};

function talkOrders(): LampOrder[] {
  const orders: LampOrder[] = [];
  for (const line of LAMP_LINES) {
    const spoken = speechSeconds(line.text);
    const seconds = billedMotion(spoken, line.motionSeconds);
    const motion = q3Turbo1080Quote(seconds);
    const lipsync = viduLipsyncQuote(seconds);
    const place = line.id === "bow" || line.id === "no" || line.id === "close" || line.id === "studio-close" ? "Atelier" : "Tuin";
    if (line.speaker === "Emma") {
      orders.push({
        id: `${line.id}-speech`,
        scene: line.id,
        purpose: line.text,
        source: "Emma, commerciële voice-over. Geen lipsync.",
        character: "Emma",
        location: place,
        provider: "elevenlabs",
        model: "eleven_v4",
        resolution: "audio",
        seconds: spoken,
        unit: "seconde",
        usd: null,
        kind: "speech",
        status: "estimated",
        reusable: "Alleen opnieuw als de commerciële tekst verandert.",
        dependsOn: "Goedgekeurde Emma-stem.",
        approval: "Nieuwe toestemming. Geen lipsync.",
      });
      continue;
    }
    orders.push({
      id: `${line.id}-motion`,
      scene: line.id,
      purpose: line.id === "no"
        ? "Hoofdschudden en de korte zin. De hand van DESIGNER blijft uit dit shot."
        : `Close-up, één mond. ${line.text}`,
      source: `${line.speaker}, bestaande plaat. ${SERIES_LOOK_RULE} Hand weg van de mond voordat de zin begint.`,
      character: line.speaker,
      location: place,
      provider: "vidu",
      model: "viduq3-turbo",
      resolution: "1080p",
      seconds,
      unit: "seconde, audio uit",
      usd: motion.usd,
      kind: "motion",
      status: "estimated",
      reusable: "Alleen opnieuw bij een andere outfit of een mislukte beweging.",
      dependsOn: "Goedgekeurde plaat van dit personage.",
      approval: "Nieuwe toestemming. Het plafond van $5 is nog geen bestelling.",
    });
    orders.push({
      id: `${line.id}-lipsync`,
      scene: line.id,
      purpose: "Eén gezicht, vrije mond, beide mondhoeken zichtbaar.",
      source: `${line.id}-motion en ${line.id}-speech`,
      character: line.speaker,
      location: place,
      provider: "vidu",
      model: "lip-sync",
      resolution: "1080p",
      seconds,
      unit: "blok van 5 seconden",
      usd: lipsync.usd,
      kind: "lipsync",
      status: "estimated",
      reusable: "Opnieuw alleen als de stem of de mond verandert.",
      dependsOn: `${line.id}-motion, ${line.id}-speech`,
      approval: "Na de beweging en de stem.",
    });
    orders.push({
      id: `${line.id}-speech`,
      scene: line.id,
      purpose: line.text,
      source: "Bestaande stem. Geen nieuwe kloon.",
      character: line.speaker,
      location: place,
      provider: "elevenlabs",
      model: "eleven_multilingual_v2",
      resolution: "audio",
      seconds: spoken,
      unit: "teken, lijstprijs",
      usd: documentedTtsUsd([...line.text].length),
      kind: "speech",
      status: "estimated",
      reusable: "De opname blijft een apart spoor.",
      dependsOn: "Stemprofiel van dit personage.",
      approval: "Geen nieuwe kloon. Commercieel gebruik van de catalogusstemmen is nog niet bevestigd.",
    });
  }
  return orders;
}

export function recommendedLampOrders(): LampOrder[] {
  const images: LampOrder[] = [
    {
      id: "garden-plate",
      scene: "opening",
      purpose: "Rasta met gieter en CHEFF in de bestaande tuin.",
      source: "Goedgekeurde tuin uit aflevering 1 en de bestaande Rasta- en CHEFF-platen.",
      character: "Rasta, CHEFF",
      location: "Tuin",
      provider: "openai",
      model: "image-edit, zelfde kwaliteit als de gemeten platen",
      resolution: "1024x1536",
      seconds: 0,
      unit: "één plaat",
      usd: MEASURED_PLATE_USD,
      kind: "image",
      status: "estimated",
      reusable: "Alle tuintshots gebruiken deze plaat.",
      dependsOn: "Bestaande tuinreferentie.",
      approval: "Nieuwe toestemming.",
    },
    {
      id: "atelier-plate",
      scene: "atelier",
      purpose: "Eén fotorealistisch atelier. Houten tafels, hanglampen, paarse accenten, kralen en gereedschap.",
      source: "Tekstuele locatie. Geen foto van de verkoopster.",
      character: "",
      location: "Atelier",
      provider: "openai",
      model: "image, geraamd op de gemeten plaat",
      resolution: "1024x1536",
      seconds: 0,
      unit: "één plaat",
      usd: MEASURED_PLATE_USD,
      kind: "image",
      status: "estimated",
      reusable: "Alle atelierschots gebruiken deze plaat.",
      dependsOn: "Goedkeuring van de locatie voordat personages erin worden gezet.",
      approval: "Nieuwe toestemming. Daarna seriegeheugen.",
    },
    {
      id: "group-plate",
      scene: "einde",
      purpose: "Vier personages in hetzelfde atelier. De boompjes blijven in beeld.",
      source: "Atelierplaat plus de vier bestaande personages.",
      character: "Rasta, CHEFF, DESIGNER, Sergio",
      location: "Atelier",
      provider: "openai",
      model: "image-edit, geraamd op de gemeten plaat",
      resolution: "1024x1536",
      seconds: 0,
      unit: "één plaat",
      usd: MEASURED_PLATE_USD,
      kind: "image",
      status: "estimated",
      reusable: "Eindpose, zonder nieuwe beweging.",
      dependsOn: "atelier-plate en de vier personages.",
      approval: "Nieuwe toestemming.",
    },
    {
      id: "product-plate",
      scene: "onthulling",
      purpose: "Het echte boompje met het strikje, volledig in beeld.",
      source: "Productfoto van de aanbieder. Die foto staat niet in dit project.",
      character: "",
      location: "Atelier",
      provider: "geen",
      model: "hergebruik van de foto",
      resolution: "bron",
      seconds: 0,
      unit: "geen generatie",
      usd: null,
      kind: "image",
      status: "blocked",
      reusable: "Geen nieuw productbeeld zolang de foto ontbreekt.",
      dependsOn: "Toestemming van de aanbieder.",
      approval: "Nog niet gegeven.",
    },
  ];
  const picture: LampOrder[] = [
    {
      id: "water-motion",
      scene: "opening",
      purpose: "Water geven, schouderbeweging, stoppen en omdraaien als de hakken naderen.",
      source: `garden-plate. ${SERIES_LOOK_RULE}`,
      character: "Rasta, CHEFF",
      location: "Tuin",
      provider: "vidu",
      model: "viduq3-turbo",
      resolution: "1080p",
      seconds: 5,
      unit: "seconde, audio uit",
      usd: q3Turbo1080Quote(5).usd,
      kind: "motion",
      status: "estimated",
      reusable: "De opening en de reactie zitten in deze ene beweging.",
      dependsOn: "garden-plate",
      approval: "Nieuwe toestemming.",
    },
    {
      id: "entrance-motion",
      scene: "entree",
      purpose: "DESIGNER verschijnt. De hand bij de kin gaat weg voordat ze spreekt. Het hakdetail is een uitsnede, geen extra generatie.",
      source: `Bestaande DESIGNER-variant. ${SERIES_LOOK_RULE}`,
      character: "DESIGNER",
      location: "Tuin",
      provider: "vidu",
      model: "viduq3-turbo",
      resolution: "1080p",
      seconds: 4,
      unit: "seconde, audio uit",
      usd: q3Turbo1080Quote(4).usd,
      kind: "motion",
      status: "estimated",
      reusable: "Geen tweede entreebeeld.",
      dependsOn: "Bestaande DESIGNER-variant.",
      approval: "Nieuwe toestemming.",
    },
  ];
  return [...images, ...picture, ...talkOrders()];
}

export type LampBudget = {
  alreadyPaidUsd: number;
  imageUsd: number;
  motionUsd: number;
  motionSeconds: number;
  motionRequests: number;
  lipsyncUsd: number;
  lipsyncRequests: number;
  lipsyncBlocks: number;
  speechUsd: number;
  dialogueLines: number;
  imageRequests: number;
  providerRequests: number;
  remainingUsd: number;
  totalUsd: number;
  oneRepairUsd: number;
  totalWithOneRepairUsd: number;
  twoRepairsUsd: number;
  totalWithTwoRepairsUsd: number;
  recurringUsd: number;
  unknown: string[];
  hcPrice: null;
  rate: "estimated-provider";
};

export function recommendedLampBudget(): LampBudget {
  const orders = recommendedLampOrders().filter((order) => order.status === "estimated" && order.usd != null);
  const sum = (kind: LampOrder["kind"]) => round4(orders.filter((order) => order.kind === kind).reduce((total, order) => total + (order.usd ?? 0), 0));
  const motions = orders.filter((order) => order.kind === "motion");
  const lips = orders.filter((order) => order.kind === "lipsync");
  const repairMotion = q3Turbo1080Quote(4).usd;
  const repairLipsync = viduLipsyncQuote(4).usd;
  const repairSpeech = documentedTtsUsd(40);
  const oneRepairUsd = round4(repairMotion + repairLipsync + repairSpeech);
  const remainingUsd = round4(sum("image") + sum("motion") + sum("lipsync") + sum("speech"));
  return {
    alreadyPaidUsd: ALREADY_PAID_USD,
    imageUsd: sum("image"),
    motionUsd: sum("motion"),
    motionSeconds: motions.reduce((total, order) => total + order.seconds, 0),
    motionRequests: motions.length,
    lipsyncUsd: sum("lipsync"),
    lipsyncRequests: lips.length,
    lipsyncBlocks: lips.reduce((total, order) => total + viduLipsyncQuote(order.seconds).blocks, 0),
    speechUsd: sum("speech"),
    dialogueLines: LAMP_LINES.length,
    imageRequests: orders.filter((order) => order.kind === "image").length,
    providerRequests: orders.length,
    remainingUsd,
    totalUsd: round4(ALREADY_PAID_USD + remainingUsd),
    oneRepairUsd,
    totalWithOneRepairUsd: round4(ALREADY_PAID_USD + remainingUsd + oneRepairUsd),
    twoRepairsUsd: round4(oneRepairUsd * 2),
    totalWithTwoRepairsUsd: round4(ALREADY_PAID_USD + remainingUsd + oneRepairUsd * 2),
    recurringUsd: round4(sum("motion") + sum("lipsync") + sum("speech")),
    unknown: ["opslag", "dataverkeer", "muziekrechten van de gegenereerde reggae", "productfoto"],
    hcPrice: null,
    rate: "estimated-provider",
  };
}

/** The earlier shot-count sums. Checked, and not used as the production list. */
export function preliminaryShotBudget(): { efficient: number; recommended: number; extended: number; perSecond: number } {
  const perSecond = q3Turbo1080Quote(1).usd;
  const micro = (known: number, seconds: number) => Math.round(ALREADY_PAID_USD * 100000) + Math.round(known * 100000) + Math.round(seconds * perSecond * 100000);
  return {
    perSecond,
    efficient: micro(0.6072, 20) / 100000,
    recommended: micro(0.9829, 30) / 100000,
    extended: micro(1.5341, 50) / 100000,
  };
}

export type OverlapCue = { id: string; start: number; end: number };

/** Estimated overlap. The duration is not measured until the voice recordings exist. */
export function lampOverlapTimeline(): { cues: OverlapCue[]; estimatedDurationSeconds: number; measuredDurationSeconds: null; target: string } {
  const cues: OverlapCue[] = [
    { id: "water", start: 0, end: 5 },
    { id: "heels", start: 2, end: 8 },
    { id: "entrance", start: 5, end: 9 },
  ];
  let cursor = 5;
  for (const line of LAMP_LINES) {
    const seconds = speechSeconds(line.text);
    cues.push({ id: line.id, start: round1(cursor), end: round1(cursor + seconds) });
    cursor += seconds;
    if (line.id === "no") {
      cues.push({ id: "silence", start: round1(cursor), end: round1(cursor + 1.5) });
      cursor += 1.5;
    }
  }
  const speechEnd = round1(cursor);
  cues.push({ id: "logo", start: round1(cues.find((cue) => cue.id === "silence")?.start ?? speechEnd), end: round1(speechEnd + 2) });
  cues.push({ id: "group", start: round1(speechEnd - 2.5), end: round1(speechEnd + 2) });
  return {
    cues,
    estimatedDurationSeconds: round1(speechEnd + 2),
    measuredDurationSeconds: null,
    target: "40 tot 45 seconden, zonder de stem te versnellen",
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export const SOUND_PREVIEW = [
  { id: "opening", label: "Opening, tuin en reggae", url: "/api/studio/acceptance-media/opening-lamp-preview.mp3", license: "Lokale mix van het bestaande tuingeluid en reggae-cc0-oga. Geen nieuwe aankoop." },
  { id: "reggae", label: "Reggae", url: "/api/studio/library/media/cmxs0o6y6000odh5mgvs8wh87", license: "Bestand heet CC0. De gegenereerde reggae uit de film heeft geen bevestigd gebruiksrecht." },
  { id: "garden", label: "Tuinomgeving", url: "/api/studio/acceptance-media/sfx-garden.mp3", license: "Eerder gebruikt, 8 seconden. De catalogus noemt Forest Ambience, CC0, OpenGameArt." },
  { id: "rustle", label: "Geritsel", url: "/api/studio/acceptance-media/sfx-rustle.mp3", license: "Eerder gebruikt, 1,2 seconden. Geen aparte licentietekst bij dit bestand." },
] as const;

export const MISSING_SOUND_IDS = ["vogels als apart bestand", "water uit gieter", "hakken", "voetstappen", "deur", "atelier", "sprankelen", "losse nieuwe stemregels", "gesproken merkafsluiting"] as const;

