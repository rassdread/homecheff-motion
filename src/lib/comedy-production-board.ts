/**
 * Local production board for the first comedy.
 * Figures already measured, plus estimates. Nothing here calls a provider.
 */

import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import { estimateSync3Usd } from "@/lib/lipsync/sync3-pricing";
import { OBSERVED_VIDU_USD_PER_SCENE_UPLOAD } from "@/lib/studio-production-pricing-observed";

export const MEASURED_CHARACTER_USD = {
  cheff: 0.26431,
  rasta: 0.26427,
  sergio: 0.302649,
} as const;

export const CUSTOMER_VOICE_CLONE_HC = STUDIO_NL_HC_ACTION_TARGETS.voice_clone;

/** Published API list price. Not an invoice from this account. */
export const DOCUMENTED_TTS_USD_PER_1K_CHARS = 0.08;

export const SERGIO_COMEDY_LINE = "Ik maak die regels niet, man.";

export const CHEFF_LIPSYNC_SOURCE = {
  file: "f4n-cheff-lipsync-source.mp4",
  width: 1536,
  height: 2304,
  frames: 60,
  framesPerSecond: 25,
  durationSeconds: 2.4,
  audioDurationSeconds: 2.4,
  stillHold: true,
  meanFrameDelta: 0.033,
} as const;

export const RASTA_CLOSEUP = {
  file: "f4n-rasta-face.png",
  width: 700,
  height: 520,
  mouthFile: "f4n-rasta-mouth.png",
  mouthWidth: 480,
  mouthHeight: 280,
  lipsVisible: true,
  chinVisible: true,
  mouthCornersVisible: true,
  beardCoversMouth: false,
  additionalPortraitRequired: false,
} as const;

export function measuredCharacterCostUsd(): number {
  const total = MEASURED_CHARACTER_USD.cheff + MEASURED_CHARACTER_USD.rasta + MEASURED_CHARACTER_USD.sergio;
  return Math.round(total * 1_000_000) / 1_000_000;
}

export function documentedTtsUsd(characters: number): number {
  return Math.round((characters / 1000) * DOCUMENTED_TTS_USD_PER_1K_CHARS * 1_000_000) / 1_000_000;
}

export function comedyLineTtsUsd(): number {
  return documentedTtsUsd(SERGIO_COMEDY_LINE.length);
}

export function cheffLipsyncPaidUsd(): number {
  return estimateSync3Usd({
    durationSeconds: CHEFF_LIPSYNC_SOURCE.durationSeconds,
    framesPerSecond: CHEFF_LIPSYNC_SOURCE.framesPerSecond,
  });
}

/** What this phase actually spent. List prices are not invoices. */
export const PHASE_4F5F_LEDGER = {
  voiceCloneInvoiceUsd: 0,
  voiceSlotsUsed: 1,
  ttsCharacterCostHeader: 40,
  ttsRequests: 3,
  lipsyncGenerations: 1,
  lipsyncCashUsd: 0,
  customerHcReserved: 0,
  customerHcConsumed: 0,
} as const;

export const RASTA_REPLY_LINE = "Broer… kan jij niks doen?";

export function phaseTtsListUsd(): number {
  return documentedTtsUsd(PHASE_4F5F_LEDGER.ttsCharacterCostHeader);
}

export function estimatedRemainingProductionUsd(): number {
  const rastaLine = documentedTtsUsd(RASTA_REPLY_LINE.length);
  const motions = 6 * OBSERVED_VIDU_USD_PER_SCENE_UPLOAD;
  const groupStill = MEASURED_CHARACTER_USD.sergio;
  const rastaLipsync = cheffLipsyncPaidUsd();
  const sergioLipsync = estimateSync3Usd({ durationSeconds: 1.7, framesPerSecond: 25 });
  const total = rastaLine + motions + groupStill + rastaLipsync + sergioLipsync;
  return Math.round(total * 10000) / 10000;
}

export function estimatedRecurringEpisodeUsd(): number {
  const lines = documentedTtsUsd(120);
  const lipsync = 3 * cheffLipsyncPaidUsd();
  const motion = OBSERVED_VIDU_USD_PER_SCENE_UPLOAD;
  return Math.round((lines + lipsync + motion) * 10000) / 10000;
}

export type ProductionShot = {
  id: string;
  start: string;
  end: string;
  picture: string;
  sound: string;
  movement: string;
  lipsync: string;
  cost: string;
  missing: string | null;
};

export function comedyShotList(): ProductionShot[] {
  return [
    {
      id: "intro-a",
      start: "00:00.0",
      end: "00:04.0",
      picture: "Bestaand tuinbeeld. Rasta in beeld.",
      sound: "Bestaande tuingeluiden, zacht. Reggaemuziek alleen als een bestaand vrij nummer wordt gekozen.",
      movement: "Ontbreekt. Geen dansende Rasta in de huidige beelden.",
      lipsync: "Geen.",
      cost: "Geen nieuwe provider. Hergebruik.",
      missing: "Korte lichaamsbeweging van Rasta is nog niet gemaakt.",
    },
    {
      id: "intro-b",
      start: "00:00.0",
      end: "00:07.0",
      picture: "Hetzelfde tuinbeeld, langer, vóór CHEFF in beeld komt.",
      sound: "Zelfde bed, iets langer, daarna zachter.",
      movement: "Ontbreekt. Een stilstaand beeld met zoom telt hier niet als animatie.",
      lipsync: "Geen.",
      cost: "Geen nieuwe provider. Hergebruik.",
      missing: "De langere dansende opening is nog niet gemaakt.",
    },
    {
      id: "cheff-line",
      start: "na de opening",
      end: "+2.4s",
      picture: "Nieuwe CHEFF-master, één gezicht, gesloten mond.",
      sound: "Bestaande Victor-opname: GROWN, mon ami. Niet blown!",
      movement: "Het voorbereide fragment van 2,4 seconden is een stilstaand beeld.",
      lipsync: "Eén gratis Sync-3 is uitgevoerd. De mond bleef de gesloten glimlach. Niet geaccepteerd.",
      cost: "Geen kassa. Eén vrije generatie verbruikt. Gepubliceerd equivalent ongeveer $0.32.",
      missing: "Overtuigende mond-, kaak- en wangbeweging.",
    },
    {
      id: "pause",
      start: "na CHEFF",
      end: "+0.6s",
      picture: "Zelfde close-up, mond weer dicht.",
      sound: "Stilte, of het bestaande tuinritsel.",
      movement: "Geen nieuwe beweging.",
      lipsync: "Geen.",
      cost: "Hergebruik.",
      missing: null,
    },
    {
      id: "rasta-line",
      start: "na de pauze",
      end: "+2.4s",
      picture: "Bestaande Rasta-close-up uit de master.",
      sound: "Donovan Wilson, nog niet gegenereerd: Broer… kan jij niks doen?",
      movement: "Nog geen nieuwe lichaamsbeweging. De close-up is een stilstaand portret.",
      lipsync: "Niet gestart. De CHEFF-proef is niet geaccepteerd.",
      cost: "Eén korte spraakregel op het bestaande abonnement, daarna lipsync alleen na nieuwe toestemming.",
      missing: "De zin zelf, de blik naar Sergio, en lipsync.",
    },
    {
      id: "sergio-line",
      start: "na Rasta",
      end: "kort",
      picture: "Fotorealistische Sergio-master. Subtiele glimlach en knipoog nog niet geanimeerd.",
      sound: "Drie echte varianten van de privé-kloon. De eigenaar kiest er één.",
      movement: "De master staat stil terwijl de zin speelt. Glimlach en knipoog zijn nog niet gemaakt.",
      lipsync: "Niet gestart.",
      cost: "Kloon gemaakt, geen aparte aanmaakfactuur. Drie spraakregels via het abonnement.",
      missing: "Gekozen variant, knipoog, glimlach en lipsync.",
    },
    {
      id: "group",
      start: "na Sergio",
      end: "+2.0s",
      picture: "Schets: Rasta links, Sergio midden, CHEFF rechts. Erasmus-foto is alleen de compositiereferentie.",
      sound: "Tuingeluid, muziek uit.",
      movement: "Geen gezamenlijke animatie.",
      lipsync: "Niemand spreekt in dit shot.",
      cost: "Nog niet gegenereerd.",
      missing: "Het gezamenlijke beeld is een schets, geen nieuwe plaat.",
    },
    {
      id: "card",
      start: "einde",
      end: "+bestaande kaart",
      picture: "Bestaande HomeCheff-eindkaart.",
      sound: "Bestaand.",
      movement: "Bestaand.",
      lipsync: "Geen.",
      cost: "Hergebruik.",
      missing: null,
    },
  ];
}

export function recommendedCheffLipsyncMethod(): string {
  return "sync-3 is één keer uitgevoerd op het stilstaande portret. De mond bewoog niet, dus dit resultaat is niet de eindscène.";
}
