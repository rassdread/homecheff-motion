/**
 * Final comedy plan. Nothing here calls a provider.
 * The approved Dutch lines stay as written. New orders use Vidu Q3 Turbo
 * and one face per lipsync. The grey studio lipsync is a quality reference,
 * not a shot in the finished film.
 */

import { DUTCH_COMEDY_LINES } from "@/lib/studio-generative-chat";
import {
  MEASURED_CHARACTER_USD,
  RASTA_REPLY_LINE,
  SERGIO_COMEDY_LINE,
  documentedTtsUsd,
  measuredCharacterCostUsd,
} from "@/lib/comedy-production-board";
import { preparedImageEdit } from "@/lib/comedy-image-edit-plan";
import { q3Turbo1080Quote, spentViduTestUsd, viduLipsyncQuote } from "@/lib/comedy-cinematic-budget";

export type FinalLine = {
  speaker: string;
  spoken: string;
  subtitle: string;
  voice: string;
  audio: "bestaand" | "ontbreekt";
};

export type FinalShot = {
  scene: number;
  id: string;
  description: string;
  seconds: number;
  characters: string;
  sources: string;
  voice: string;
  spoken: string | null;
  subtitle: string | null;
  camera: string;
  gaze: string;
  motionNote: string;
  newImageUsd: number;
  motionCredits: number;
  lipsyncCredits: number;
  speechUsd: number;
  reusable: string;
};

const PLATE_USD = MEASURED_CHARACTER_USD.sergio;
const MOTION = (seconds: number) => q3Turbo1080Quote(seconds);
const LIP = viduLipsyncQuote(5);

function speech(text: string, exists: boolean): number {
  return exists ? 0 : documentedTtsUsd(text.length);
}

export function finalComedyScript(): FinalLine[] {
  const approved = DUTCH_COMEDY_LINES.map((line) => ({
    speaker: line.speaker,
    spoken: line.id === "cheff-punchline" ? "GROWN, mon ami. Niet blown!" : line.text,
    subtitle: line.text,
    voice: line.speaker === "CHEFF" ? "Victor" : "Donovan Wilson",
    audio: line.id === "cheff-punchline" ? "bestaand" as const : "ontbreekt" as const,
  }));
  return [
    ...approved,
    {
      speaker: "Rasta",
      spoken: RASTA_REPLY_LINE,
      subtitle: RASTA_REPLY_LINE,
      voice: "Donovan Wilson",
      audio: "ontbreekt",
    },
    {
      speaker: "Sergio",
      spoken: SERGIO_COMEDY_LINE,
      subtitle: SERGIO_COMEDY_LINE,
      voice: "Bestaande Nederlandse kloon. De eigenaar kiest uit drie varianten.",
      audio: "bestaand",
    },
  ];
}

export function finalComedyShots(): FinalShot[] {
  const script = finalComedyScript();
  const line = (speaker: string, subtitle: string) => script.find((item) => item.speaker === speaker && item.subtitle === subtitle);
  const speak = (scene: number, id: string, description: string, who: string, subtitle: string, gaze: string): FinalShot => {
    const row = line(who, subtitle);
    if (!row) throw new Error(id);
    const motion = MOTION(5);
    return {
      scene,
      id,
      description,
      seconds: 5,
      characters: who,
      sources: who === "Sergio" ? "Nieuwe tuinplaat van de fotorealistische master." : `Nieuwe tuinplaat van de ${who}-master. Eén keer gemaakt, daarna hergebruikt.`,
      voice: row.voice,
      spoken: row.spoken,
      subtitle: row.subtitle,
      camera: "close-up",
      gaze,
      motionNote: "Natuurlijke beweging, daarna één lipsync. Geen stilstaande zoom.",
      newImageUsd: 0,
      motionCredits: motion.credits,
      lipsyncCredits: LIP.credits,
      speechUsd: speech(row.spoken, row.audio === "bestaand"),
      reusable: "De plaat en de stem blijven voor een volgende aflevering. De beweging hoort bij deze zin.",
    };
  };
  const rastaGaze = "Naar rechts, naar CHEFF.";
  const cheffGaze = "Naar links, naar Rasta.";
  return [
    {
      scene: 1,
      id: "opening",
      description: "Rasta danst tussen zijn planten en bekijkt de tuin.",
      seconds: 5,
      characters: "Rasta",
      sources: "Bestaand tuinbeeld als start. Geen nieuwe personagemaster.",
      voice: "Geen",
      spoken: null,
      subtitle: null,
      camera: "wijd",
      gaze: "In de tuin, niet naar een gesprekspartner.",
      motionNote: "Lichaam, handen, hoofd en dreadlocks. Geen lipsync.",
      newImageUsd: 0,
      motionCredits: MOTION(5).credits,
      lipsyncCredits: 0,
      speechUsd: 0,
      reusable: "De opening kan terug in een volgende aflevering.",
    },
    {
      scene: 2,
      id: "entrance",
      description: "CHEFF komt de tuin binnen. Rasta merkt hem op.",
      seconds: 5,
      characters: "CHEFF, daarna Rasta",
      sources: "Tuinplaat van CHEFF, en het bestaande tuinbeeld voor Rasta's reactie.",
      voice: "Geen",
      spoken: null,
      subtitle: null,
      camera: "wijd, daarna reactie",
      gaze: "CHEFF de tuin in. Rasta draait naar hem.",
      motionNote: "Binnenkomst zonder gesproken tekst.",
      newImageUsd: 0,
      motionCredits: MOTION(5).credits,
      lipsyncCredits: 0,
      speechUsd: 0,
      reusable: "De binnenkomst is een beweging, geen nieuwe stem.",
    },
    speak(3, "rasta-discovery", "Rasta laat zien wat hij heeft gekweekt.", "Rasta", "Kijk brother, alles zelf gekweekt! Helemaal biologisch. Kan dit ook op HomeCheff?", rastaGaze),
    speak(4, "cheff-stop", "CHEFF schrikt van de planten.", "CHEFF", "Mon dieu! Rasta, niet dát soort planten!", cheffGaze),
    speak(5, "rasta-grown", "Rasta denkt dat de naam de grap is.", "Rasta", "Maar brother, het heet toch GROWN?", rastaGaze),
    speak(6, "cheff-punchline", "De grap. De goedgekeurde techniek, nu in de tuin.", "CHEFF", "GROWN, mon ami. Niet blowen!", cheffGaze),
    speak(7, "cheff-reveal", "CHEFF wijst de groenten aan die wél mogen.", "CHEFF", "Die tomaten, paprika's en pepers mogen er wél op!", cheffGaze),
    speak(8, "rasta-basket", "Rasta geeft toe.", "Rasta", "Oké brother… tomaatjes dan!", rastaGaze),
    speak(9, "rasta-sergio", "Rasta kijkt naar Sergio.", "Rasta", RASTA_REPLY_LINE, "Naar Sergio, niet naar de camera."),
    {
      scene: 10,
      id: "sergio-back",
      description: "Sergio is er al, eerst van schuin achteren. Zijn stem begint voordat zijn gezicht te zien is.",
      seconds: 3,
      characters: "Sergio, met Rasta en CHEFF die naar hem kijken",
      sources: "De voorbereide schuine rugplaat. Geen hoodie en geen zonnebril.",
      voice: "Bestaande kloon, zelfde opname als het gezichtsshots.",
      spoken: SERGIO_COMEDY_LINE,
      subtitle: null,
      camera: "over de schouder",
      gaze: "Rasta en CHEFF kijken naar Sergio. Zijn mond is niet zichtbaar.",
      motionNote: "J-cut. Geen lipsync zolang de mond niet in beeld is.",
      newImageUsd: 0,
      motionCredits: MOTION(3).credits,
      lipsyncCredits: 0,
      speechUsd: 0,
      reusable: "De rugplaat is eenmalig.",
    },
    speak(11, "sergio-face", "Tijdens de zin naar Sergio's gezicht, daarna een korte glimlach.", "Sergio", SERGIO_COMEDY_LINE, "Naar de kijker aan het eind van de zin."),
    {
      scene: 12,
      id: "wink",
      description: "Korte geamuseerde knipoog naar de kijker.",
      seconds: 2,
      characters: "Sergio",
      sources: "Dezelfde fotorealistische tuinplaat.",
      voice: "Geen",
      spoken: null,
      subtitle: null,
      camera: "close-up",
      gaze: "Naar de camera.",
      motionNote: "Alleen de knipoog. Geen nieuwe tekst.",
      newImageUsd: 0,
      motionCredits: MOTION(2).credits,
      lipsyncCredits: 0,
      speechUsd: 0,
      reusable: "Geen.",
    },
    {
      scene: 13,
      id: "group",
      description: "Rasta links, Sergio in het midden, CHEFF rechts, samen in de tuin.",
      seconds: 5,
      characters: "Rasta, Sergio, CHEFF",
      sources: "Nieuwe gezamenlijke plaat. De Journey-foto is alleen de plaatsing.",
      voice: "Geen",
      spoken: null,
      subtitle: null,
      camera: "wijd",
      gaze: "Naar elkaar of naar de camera. Niemand spreekt.",
      motionNote: "Gezamenlijke beweging zonder dialoog.",
      newImageUsd: 0,
      motionCredits: MOTION(5).credits,
      lipsyncCredits: 0,
      speechUsd: 0,
      reusable: "De plaat kan de afsluiting van een volgende aflevering zijn.",
    },
    {
      scene: 14,
      id: "card",
      description: "Bestaande HomeCheff-eindkaart met logo en slogan.",
      seconds: 3,
      characters: "Geen",
      sources: "Bestaande kaart.",
      voice: "Geen",
      spoken: null,
      subtitle: null,
      camera: "kaart",
      gaze: "Geen",
      motionNote: "Hergebruik.",
      newImageUsd: 0,
      motionCredits: 0,
      lipsyncCredits: 0,
      speechUsd: 0,
      reusable: "Elke video.",
    },
  ];
}

export type StoryFrame = {
  scene: number;
  title: string;
  media: string | null;
  kind: "image" | "video";
  note: string;
};

export function finalStoryboard(): StoryFrame[] {
  return [
    { scene: 1, title: "Opening", media: "montage-v7.mp4", kind: "video", note: "Bestaande tuinbeweging. Dit is nog geen dans." },
    { scene: 2, title: "Binnenkomst", media: "f4n-cheff-master.png", kind: "image", note: "CHEFF-master. De loop de tuin in ontbreekt." },
    { scene: 3, title: "Rasta spreekt", media: "f4n-rasta-master.png", kind: "image", note: "Rasta-master. De tuinplaat en de stem ontbreken." },
    { scene: 6, title: "Grap", media: "f4f5g-c-lipsync.mp4", kind: "video", note: "Kwaliteitsmaat. De grijze achtergrond komt niet in de film." },
    { scene: 10, title: "Sergio van achteren", media: null, kind: "image", note: "De schuine rugplaat is nog niet gemaakt." },
    { scene: 11, title: "Sergio's gezicht", media: "sergio-face-master.png", kind: "image", note: "Fotorealistische master. De drie stemmen bestaan. De tuinplaat ontbreekt." },
    { scene: 13, title: "Samen", media: "journey-erasmus.jpg", kind: "image", note: "Alleen de plaatsing. Dit is niet de tuin en niet de film." },
  ];
}

export function finalImageOrders(): Array<{ id: string; usd: number; note: string }> {
  return [
    { id: "rasta-garden-plate", usd: PLATE_USD, note: "Eén spreekplaat in de tuin. Zelfde orde als de duurste gemeten master." },
    { id: "cheff-garden-plate", usd: PLATE_USD, note: "Eén spreekplaat in de tuin, blik naar links. De grijze studioplaat gaat niet de film in." },
    { id: "sergio-garden-plate", usd: PLATE_USD, note: "Fotorealistisch, donkere polo, in de tuin." },
    { id: "sergio-back-plate", usd: preparedImageEdit("sergio-back-plate").estimatedUsd, note: preparedImageEdit("sergio-back-plate").note },
    { id: "group-plate", usd: preparedImageEdit("group-plate").estimatedUsd, note: preparedImageEdit("group-plate").note },
  ];
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function finalBudget() {
  const shots = finalComedyShots();
  const images = finalImageOrders();
  const motionCredits = shots.reduce((sum, shot) => sum + shot.motionCredits, 0);
  const lipsyncCredits = shots.reduce((sum, shot) => sum + shot.lipsyncCredits, 0);
  const motionUsd = round4(motionCredits * 0.005);
  const lipsyncUsd = round4(lipsyncCredits * 0.005);
  const speechUsd = round4(shots.reduce((sum, shot) => sum + shot.speechUsd, 0));
  const imageUsd = round4(images.reduce((sum, image) => sum + image.usd, 0));
  const remaining = round4(motionUsd + lipsyncUsd + speechUsd + imageUsd);
  const correction = round4(remaining * 0.2);
  const spentMasters = measuredCharacterCostUsd();
  const spentVidu = spentViduTestUsd();
  return {
    spentMasters,
    spentVidu,
    spentUsd: round4(spentMasters + spentVidu),
    imageUsd,
    motionCredits,
    motionUsd,
    lipsyncCredits,
    lipsyncUsd,
    speechUsd,
    remaining,
    correction,
    recommendedMaxUsd: round4(remaining + correction),
    recurringEpisodeUsd: round4(q3Turbo1080Quote(5).usd * 3 + viduLipsyncQuote(5).usd * 2),
  };
}
