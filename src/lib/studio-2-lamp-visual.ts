/**
 * The measured episode, priced from the shared Vidu list.
 * Nothing here is ordered.
 */

import { MEASURED_PLATE_USD } from "@/lib/studio-2-lamp-orders";
import { q3Turbo1080Quote, viduLipsyncQuote } from "@/lib/studio-2-vidu-quote";

export type PlannedShot = {
  id: string;
  audioStart: number;
  audioEnd: number;
  place: string;
  present: string;
  speaker: string;
  action: string;
  expression: string;
  camera: string;
  sound: string;
  references: string;
  reuse: string;
  plate: string;
  newPlate: boolean;
  motion: string;
  motionSeconds: number;
  mouth: "visible" | "not-subject";
  lipsyncBlocks: number;
  reason: string;
};

export type VisualPlan = {
  id: "efficient" | "recommended" | "extended";
  title: string;
  shots: PlannedShot[];
  motionRequests: number;
  motionSeconds: number;
  lipsyncRequests: number;
  lipsyncBlocks: number;
  plates: number;
  motionUsd: number;
  lipsyncUsd: number;
  plateUsd: number;
  remainingUsd: number;
};

const PAID_STILLS_USD = 0.35127;
const PAID_SPEECH_USD = 0.0318 + 0.0087;

function money(value: number): number {
  return Math.round(value * 100000) / 100000;
}

function price(shots: PlannedShot[]): Omit<VisualPlan, "id" | "title" | "shots"> {
  const motionSeconds = shots.reduce((total, shot) => total + shot.motionSeconds, 0);
  const lipsyncBlocks = shots.reduce((total, shot) => total + shot.lipsyncBlocks, 0);
  const plates = shots.filter((shot) => shot.newPlate).length;
  const motionUsd = shots.reduce((total, shot) => total + q3Turbo1080Quote(shot.motionSeconds).usd, 0);
  const lipsyncUsd = shots.reduce((total, shot) => total + (shot.lipsyncBlocks ? viduLipsyncQuote(shot.lipsyncBlocks * 5).usd : 0), 0);
  const plateUsd = money(plates * MEASURED_PLATE_USD);
  return {
    motionRequests: shots.length,
    motionSeconds,
    lipsyncRequests: shots.filter((shot) => shot.lipsyncBlocks > 0).length,
    lipsyncBlocks,
    plates,
    motionUsd: money(motionUsd),
    lipsyncUsd: money(lipsyncUsd),
    plateUsd,
    remainingUsd: money(motionUsd + lipsyncUsd + plateUsd),
  };
}

const shared = {
  references: "Betaalde varianten van DESIGNER en Sergio, bestaande mascottes, tuin uit aflevering 1.",
  reuse: "Geen nieuwe personagegeneratie. De tuin blijft de tuin.",
};

function shot(partial: PlannedShot): PlannedShot {
  return partial;
}

export function recommendedVisualPlan(): VisualPlan {
  const shots: PlannedShot[] = [
    shot({ id: "open", audioStart: 0, audioEnd: 5.6, place: "tuin", present: "Rasta", speaker: "", action: "Geeft vijf plantjes water, hoort hakken, stopt en draait zich om voordat DESIGNER zichtbaar is.", expression: "vrolijk, dan alert", camera: "medium, tuin", sound: "reggae, gieter, naderende hakken", references: shared.references, reuse: "Tuin uit aflevering 1. Rasta blijft de bestaande mascotte.", plate: "Tuin met Rasta die water geeft. Tijdelijk tot de plaat bestaat.", newPlate: true, motion: "Water geven en omdraaien.", motionSeconds: 6, mouth: "not-subject", lipsyncBlocks: 0, reason: "De mond is niet het onderwerp. DESIGNER is nog buiten beeld." }),
    shot({ id: "hello", audioStart: 5.6, audioEnd: 9.084, place: "tuin", present: "Rasta, DESIGNER", speaker: "DESIGNER", action: "DESIGNER komt in beeld en spreekt.", expression: "speels", camera: "medium-close, één gezicht", sound: "stem, hakken vallen weg", references: shared.references, reuse: "Betaalde DESIGNER-variant.", plate: "Ontmoeting in de tuin.", newPlate: true, motion: "Binnenkomen en spreken.", motionSeconds: 4, mouth: "visible", lipsyncBlocks: 1, reason: "Haar mond is duidelijk in beeld." }),
    shot({ id: "count", audioStart: 9.084, audioEnd: 11.036, place: "tuin", present: "Rasta, DESIGNER", speaker: "Rasta", action: "Vraagt hoeveel.", expression: "nieuwsgierig", camera: "close, één gezicht", sound: "stem, zachte reggae", references: shared.references, reuse: "Zelfde tuinplaat.", plate: "geen", newPlate: false, motion: "Korte vraag.", motionSeconds: 2, mouth: "visible", lipsyncBlocks: 1, reason: "Zichtbare mond." }),
    shot({ id: "lamps", audioStart: 11.036, audioEnd: 14.613, place: "tuin", present: "Rasta, DESIGNER", speaker: "DESIGNER", action: "Noemt de twintig boompjes.", expression: "speels", camera: "close, één gezicht", sound: "stem, muziek zakt naar de stop", references: shared.references, reuse: "Zelfde tuinplaat.", plate: "geen", newPlate: false, motion: "Onthulling in de stem.", motionSeconds: 4, mouth: "visible", lipsyncBlocks: 1, reason: "Zichtbare mond." }),
    shot({ id: "twenty", audioStart: 14.613, audioEnd: 17.587, place: "tuin", present: "Rasta, DESIGNER, CHEFF", speaker: "Rasta", action: "Reageert op twintig.", expression: "oprecht verbaasd", camera: "close, één gezicht", sound: "muziek stopt op het woord", references: shared.references, reuse: "Zelfde tuinplaat.", plate: "geen", newPlate: false, motion: "Verbazing.", motionSeconds: 3, mouth: "visible", lipsyncBlocks: 1, reason: "De grap zit op zijn gezicht." }),
    shot({ id: "self", audioStart: 17.587, audioEnd: 19.725, place: "tuin", present: "DESIGNER, Rasta", speaker: "DESIGNER", action: "Zegt dat ze ze zelf maakt.", expression: "trots", camera: "close, één gezicht", sound: "reggae komt terug", references: shared.references, reuse: "Zelfde tuinplaat.", plate: "geen", newPlate: false, motion: "Korte zin.", motionSeconds: 2, mouth: "visible", lipsyncBlocks: 1, reason: "Zichtbare mond." }),
    shot({ id: "same", audioStart: 19.725, audioEnd: 21.491, place: "tuin", present: "Rasta, DESIGNER", speaker: "Rasta", action: "Zegt dat hij dat ook doet.", expression: "verward", camera: "close, één gezicht", sound: "zachte reggae", references: shared.references, reuse: "Zelfde tuinplaat.", plate: "geen", newPlate: false, motion: "Korte zin.", motionSeconds: 2, mouth: "visible", lipsyncBlocks: 1, reason: "Zichtbare mond." }),
    shot({ id: "cheff", audioStart: 21.491, audioEnd: 23.86, place: "tuin", present: "CHEFF, Rasta, DESIGNER", speaker: "CHEFF", action: "Reageert nieuwsgierig.", expression: "nonchalant, geamuseerd", camera: "close, één gezicht", sound: "muziek tijdelijk zachter op Mon dieu", references: shared.references, reuse: "Bestaande CHEFF-mascotte.", plate: "geen", newPlate: false, motion: "Nieuwsgierige reactie.", motionSeconds: 3, mouth: "visible", lipsyncBlocks: 1, reason: "Zichtbare mond." }),
    shot({ id: "walk", audioStart: 23.86, audioEnd: 25.812, place: "pad naar het atelier", present: "DESIGNER, Rasta, CHEFF", speaker: "DESIGNER", action: "Draait zich om en loopt vooruit.", expression: "uitnodigend, van de camera af", camera: "achter hen", sound: "hakken, voetstappen, deur", references: shared.references, reuse: "Geen nieuw personage.", plate: "Pad en deur.", newPlate: true, motion: "Weglopen.", motionSeconds: 4, mouth: "not-subject", lipsyncBlocks: 0, reason: "Zij praat terwijl ze wegloopt. De mond is niet geschikt voor lipsync." }),
    shot({ id: "reveal", audioStart: 25.812, audioEnd: 28.275, place: "atelier", present: "boompjes, daarna Sergio", speaker: "Rasta", action: "De kralenboompjes komen in beeld onder de lamp.", expression: "verwondering buiten beeld", camera: "close op de boompjes", sound: "subtiele sprankeling, muziek zakt", references: "Productfoto alleen na toestemming. Tot die tijd een gemarkeerd tijdelijk beeld.", reuse: "Geen nieuw productbeeld.", plate: "Atelier met lamp en boompjes.", newPlate: true, motion: "Onthulling.", motionSeconds: 3, mouth: "not-subject", lipsyncBlocks: 0, reason: "De camera toont het boompje. Rasta's mond is buiten beeld." }),
    shot({ id: "punchline", audioStart: 28.275, audioEnd: 32.175, place: "atelier", present: "Sergio, boompjes", speaker: "Sergio", action: "Staat met de armen over elkaar en schudt beheerst zijn hoofd.", expression: "droog, geen brede glimlach", camera: "medium, één gezicht", sound: "muziek stil, daarna 1,5 seconde spreekstilte", references: "Betaalde Sergio-variant.", reuse: "Geen nieuwe persoon.", plate: "geen", newPlate: false, motion: "Hoofdschudden.", motionSeconds: 3, mouth: "visible", lipsyncBlocks: 1, reason: "Zijn mond is in beeld tijdens de punchline." }),
    shot({ id: "brand-face", audioStart: 32.175, audioEnd: 35.2, place: "atelier", present: "Sergio", speaker: "Sergio", action: "Spreekt kort de merkzin.", expression: "rustig", camera: "medium, één gezicht", sound: "reggae komt terug, zacht", references: "Betaalde Sergio-variant.", reuse: "Geen nieuwe persoon.", plate: "geen", newPlate: false, motion: "Kort in beeld.", motionSeconds: 3, mouth: "visible", lipsyncBlocks: 1, reason: "Alleen het zichtbare deel. De rest van de merkzin is voice-over." }),
    shot({ id: "group", audioStart: 35.2, audioEnd: 42.2, place: "atelier", present: "Rasta, CHEFF, DESIGNER, Sergio, boompjes", speaker: "Sergio", action: "Alle vier samen. De bestaande eindtekst staat er meteen overheen.", expression: "rustig, Sergio zonder brede glimlach", camera: "groepsbeeld", sound: "reggae iets harder en fade", references: shared.references, reuse: "Eindtekst is een overlay, geen nieuw beeld.", plate: "geen", newPlate: false, motion: "Groepspose.", motionSeconds: 4, mouth: "not-subject", lipsyncBlocks: 0, reason: "Meerdere gezichten. Geen lipsync op een groep." }),
  ];
  return { id: "recommended", title: "Aanbevolen", shots, ...price(shots) };
}

export function efficientVisualPlan(): VisualPlan {
  const shots: PlannedShot[] = [
    shot({ id: "wide-open", audioStart: 0, audioEnd: 8, place: "tuin", present: "Rasta", speaker: "", action: "Water geven, hakken, omdraaien.", expression: "vrolijk", camera: "wijd", sound: "reggae en hakken", references: shared.references, reuse: shared.reuse, plate: "Eén tuinplaat.", newPlate: true, motion: "Opening.", motionSeconds: 8, mouth: "not-subject", lipsyncBlocks: 0, reason: "Wijd beeld. De mond is niet het onderwerp." }),
    shot({ id: "wide-talk", audioStart: 8, audioEnd: 14.613, place: "tuin", present: "Rasta, DESIGNER", speaker: "DESIGNER", action: "Het gesprek tot twintig, zonder close-up.", expression: "speels", camera: "wijd", sound: "stem en zachte reggae", references: shared.references, reuse: "Zelfde tuinplaat.", plate: "geen", newPlate: false, motion: "Gesprek op afstand.", motionSeconds: 8, mouth: "not-subject", lipsyncBlocks: 0, reason: "Bewuste kwaliteitskeuze: geen leesbare mond, dus geen lipsync en ook geen stilstaande close-up." }),
    shot({ id: "twenty", audioStart: 14.613, audioEnd: 17.587, place: "tuin", present: "Rasta", speaker: "Rasta", action: "De verbazing.", expression: "verbaasd", camera: "close", sound: "muziekstop", references: shared.references, reuse: "Zelfde plaat als startbeeld.", plate: "geen", newPlate: false, motion: "Close.", motionSeconds: 3, mouth: "visible", lipsyncBlocks: 1, reason: "Hier is de mond wél het onderwerp." }),
    shot({ id: "cheff", audioStart: 21.491, audioEnd: 23.86, place: "tuin", present: "CHEFF", speaker: "CHEFF", action: "Zijn reactie.", expression: "nonchalant", camera: "close", sound: "muziek zachter", references: shared.references, reuse: "Bestaande mascotte.", plate: "geen", newPlate: false, motion: "Close.", motionSeconds: 3, mouth: "visible", lipsyncBlocks: 1, reason: "Zichtbare mond." }),
    shot({ id: "walk", audioStart: 23.86, audioEnd: 28.275, place: "pad en atelier", present: "DESIGNER en de anderen", speaker: "DESIGNER", action: "Lopen en de boompjes tonen.", expression: "van de camera af", camera: "volgbeeld en close op het boompje", sound: "hakken, deur, sprankeling", references: shared.references, reuse: "Atelierplaat.", plate: "Atelier.", newPlate: true, motion: "Overgang en onthulling.", motionSeconds: 5, mouth: "not-subject", lipsyncBlocks: 0, reason: "Geen geschikte mond." }),
    shot({ id: "punchline", audioStart: 28.275, audioEnd: 32.175, place: "atelier", present: "Sergio", speaker: "Sergio", action: "Hoofdschudden.", expression: "droog", camera: "medium", sound: "stilte", references: "Betaalde Sergio-variant.", reuse: "Geen nieuwe persoon.", plate: "geen", newPlate: false, motion: "Punchline.", motionSeconds: 3, mouth: "visible", lipsyncBlocks: 1, reason: "Zichtbare mond." }),
    shot({ id: "group", audioStart: 32.175, audioEnd: 42.2, place: "atelier", present: "alle vier", speaker: "Sergio", action: "Merkzin als voice-over over de groep en de eindtekst.", expression: "rustig", camera: "groep", sound: "reggae terug en fade", references: shared.references, reuse: "Eindtekst als overlay.", plate: "geen", newPlate: false, motion: "Slot.", motionSeconds: 8, mouth: "not-subject", lipsyncBlocks: 0, reason: "De merkzin loopt over het groepsbeeld. Geen close-up, dus geen lipsync." }),
  ];
  return { id: "efficient", title: "Efficiënt", shots, ...price(shots) };
}

export function extendedVisualPlan(): VisualPlan {
  const base = recommendedVisualPlan();
  const extra: PlannedShot[] = [
    shot({ id: "cheff-listens", audioStart: 14.613, audioEnd: 17.587, place: "tuin", present: "CHEFF", speaker: "", action: "Kijkt nieuwsgierig terwijl Rasta reageert.", expression: "nieuwsgierig, mond dicht", camera: "close", sound: "geen extra stem", references: shared.references, reuse: "Bestaande mascotte.", plate: "geen", newPlate: false, motion: "Luisterreactie.", motionSeconds: 2, mouth: "not-subject", lipsyncBlocks: 0, reason: "De mond blijft dicht. Geen lipsync." }),
    shot({ id: "rasta-listens", audioStart: 21.491, audioEnd: 23.86, place: "tuin", present: "Rasta", speaker: "", action: "Kijkt naar CHEFF.", expression: "afwachtend, mond dicht", camera: "close", sound: "geen extra stem", references: shared.references, reuse: "Bestaande mascotte.", plate: "geen", newPlate: false, motion: "Luisterreactie.", motionSeconds: 2, mouth: "not-subject", lipsyncBlocks: 0, reason: "Mond dicht." }),
    shot({ id: "sparkle", audioStart: 25.812, audioEnd: 28.275, place: "atelier", present: "boompje", speaker: "", action: "De lamp en het boompje krijgen een kort extra moment.", expression: "", camera: "detail", sound: "sprankeling", references: "Productfoto geblokkeerd tot toestemming.", reuse: "Tijdelijk gemarkeerd beeld.", plate: "Detail van het boompje, pas na toestemming voor de productfoto.", newPlate: true, motion: "Detail.", motionSeconds: 2, mouth: "not-subject", lipsyncBlocks: 0, reason: "Geen gezicht." }),
  ];
  const shots = [...base.shots, ...extra];
  return { id: "extended", title: "Uitgebreid", shots, ...price(shots) };
}

export function lampVisualChoice(): {
  paidUsd: number;
  pendingSpeechUsd: number;
  efficient: VisualPlan;
  recommended: VisualPlan;
  extended: VisualPlan;
  oneRepairUsd: number;
  twoRepairsUsd: number;
  recurringUsd: number;
} {
  const efficient = efficientVisualPlan();
  const recommended = recommendedVisualPlan();
  const extended = extendedVisualPlan();
  const repair = money(q3Turbo1080Quote(4).usd + viduLipsyncQuote(5).usd + MEASURED_PLATE_USD);
  return {
    paidUsd: money(PAID_STILLS_USD + PAID_SPEECH_USD),
    pendingSpeechUsd: 0,
    efficient,
    recommended,
    extended,
    oneRepairUsd: repair,
    twoRepairsUsd: money(repair * 2),
    recurringUsd: money(recommended.motionUsd + recommended.lipsyncUsd + PAID_SPEECH_USD),
  };
}
