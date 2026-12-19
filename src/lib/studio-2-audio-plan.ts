/**
 * Audio-first production for a spoken episode.
 * Nothing in this module calls a provider.
 * Durations here are a plan. They are not measurements of recorded speech.
 */

import { estimateElevenLabsTtsCostUsd } from "@/lib/studio-cost-estimates";
import {
  ALREADY_PAID_USD,
  LAMP_LINES,
  MEASURED_PLATE_USD,
  recommendedLampBudget,
  speechSeconds,
} from "@/lib/studio-2-lamp-orders";
import { q3Turbo1080Quote, viduLipsyncQuote } from "@/lib/studio-2-vidu-quote";
import { APPROVED_TTS_MODEL } from "@/lib/studio-approved-character-voices";
import { interpretAudioEdit, type AudioEditContext } from "@/lib/studio-2-audio-edit";
import { buildSpeechOrders, lampSpeechProject, quoteSpeechOrders } from "@/lib/studio-2-speech-project";

export const SPEECH_CEILING_USD = 0.1;

export type ProductionKind = "spoken" | "silent";

export function productionSteps(kind: ProductionKind): string[] {
  const shared = ["Klantopdracht", "Interpretatie", "Scenario", "Personages en locaties"];
  if (kind === "silent") return [...shared, "Beeld", "Beweging", "Montage", "Preview", "Download"];
  return [
    ...shared,
    "Stemmen en dialoog",
    "Muziek en effecten",
    "Audioproductie",
    "Gemeten spraakduur",
    "Montageplan",
    "Benodigde beelden",
    "Begroting",
    "Beeld",
    "Beweging",
    "Lipsync alleen bij een zichtbare mond",
    "Montage",
    "Preview",
    "Download",
  ];
}

export type MouthCoverage =
  | "visible-mouth"
  | "face-away"
  | "offscreen"
  | "listener"
  | "product"
  | "voice-over"
  | "j-cut"
  | "l-cut";

export type SpokenCoverage = {
  id: string;
  speaker: string;
  text: string;
  sentText: string;
  coverage: MouthCoverage;
  lipsync: boolean;
  motionSeconds: number;
  note: string;
};

const COVERAGE: Record<string, { coverage: MouthCoverage; lipsync: boolean; motionSeconds: number; note: string }> = {
  hello: {
    coverage: "j-cut",
    lipsync: true,
    motionSeconds: 3,
    note: "De eerste woorden lopen over de hakken en Rasta's reactie. Het gezicht komt daarna. Lipsync alleen zolang de mond in beeld is.",
  },
  count: { coverage: "visible-mouth", lipsync: true, motionSeconds: 3, note: "Rasta is in beeld en de mond is zichtbaar." },
  lamps: { coverage: "visible-mouth", lipsync: true, motionSeconds: 5, note: "De mond blijft in beeld. Pauze na twintig zit in de stem, niet in een extra shot." },
  twenty: { coverage: "visible-mouth", lipsync: true, motionSeconds: 4, note: "Verbazing in beeld. De muziek stopt op TWINTIG." },
  self: { coverage: "visible-mouth", lipsync: true, motionSeconds: 3, note: "Zichtbare glimlach." },
  same: { coverage: "visible-mouth", lipsync: true, motionSeconds: 3, note: "Oprechte verwarring, mond in beeld." },
  come: {
    coverage: "l-cut",
    lipsync: false,
    motionSeconds: 3,
    note: "Zij draait zich om en wenkt. De stem loopt door terwijl zij van de camera af beweegt.",
  },
  bow: {
    coverage: "voice-over",
    lipsync: false,
    motionSeconds: 0,
    note: "Het boompje en een reactie van CHEFF. Rasta's mond blijft buiten beeld.",
  },
  no: { coverage: "visible-mouth", lipsync: true, motionSeconds: 3, note: "Kort en droog, mond in beeld, daarna 1,5 seconde stilte." },
  close: {
    coverage: "voice-over",
    lipsync: true,
    motionSeconds: 3,
    note: "Ongeveer drie seconden zichtbaar spreken. De rest loopt over de merkbeelden.",
  },
};

export function sentSpeechText(speaker: string, text: string): string {
  const order = buildSpeechOrders(lampSpeechProject()).find((item) => item.speakerName === speaker && item.text === text);
  return order?.sentText ?? text;
}

export function lampCoverage(): SpokenCoverage[] {
  return LAMP_LINES.map((line) => {
    const plan = COVERAGE[line.id];
    return {
      id: line.id,
      speaker: line.speaker,
      text: line.text,
      sentText: sentSpeechText(line.speaker, line.text),
      coverage: plan.coverage,
      lipsync: plan.lipsync,
      motionSeconds: plan.motionSeconds,
      note: plan.note,
    };
  });
}

export type SpeechLineQuote = {
  id: string;
  speaker: string;
  voiceName: string;
  model: string;
  text: string;
  sentText: string;
  characters: number;
  costUsd: number;
  estimatedSeconds: number;
  existingTake: false;
  generate: true;
};

export function quoteLampSpeech(): {
  lines: SpeechLineQuote[];
  characters: number;
  costUsd: number;
  ceilingUsd: number;
  withinCeiling: boolean;
  newGenerations: number;
  reused: number;
  cheffSpoken: false;
} {
  const project = lampSpeechProject();
  const orders = buildSpeechOrders(project);
  const quoted = quoteSpeechOrders(orders, project.ceilingUsd);
  const lines = orders.map((order) => ({
    id: order.lineId,
    speaker: order.speakerName,
    voiceName: order.voiceName,
    model: order.modelId,
    text: order.text,
    sentText: order.sentText,
    characters: order.characters,
    costUsd: order.costUsd,
    estimatedSeconds: speechSeconds(order.sentText),
    existingTake: false as const,
    generate: true as const,
  }));
  return {
    lines,
    characters: quoted.characters,
    costUsd: quoted.costUsd,
    ceilingUsd: project.ceilingUsd,
    withinCeiling: quoted.withinCeiling,
    newGenerations: lines.length,
    reused: 0,
    cheffSpoken: false,
  };
}

export type ScenePlateNeed = {
  id: string;
  place: string;
  need: string;
  existingSource: string;
  usableAsMotionSource: boolean;
};

export function requiredScenePlates(): ScenePlateNeed[] {
  return [
    {
      id: "garden-rasta-water",
      place: "Tuin",
      need: "Rasta met gieter, CHEFF erbij, fotorealistische tuin.",
      existingSource: "Losse Rasta- en CHEFF-platen en de tuinfoto. Geen samengestelde scène.",
      usableAsMotionSource: false,
    },
    {
      id: "garden-designer",
      place: "Tuin",
      need: "DESIGNER in de tuin, gezicht groot genoeg voor een latere uitsnede.",
      existingSource: "De stijlvolle variant staat op een effen achtergrond.",
      usableAsMotionSource: false,
    },
    {
      id: "garden-rasta-close",
      place: "Tuin",
      need: "Rasta's mond in de tuin, niet tegen een grijze achtergrond.",
      existingSource: "De bestaande Rasta-plaat is geen tuinshot.",
      usableAsMotionSource: false,
    },
    {
      id: "atelier",
      place: "Atelier",
      need: "Fotorealistisch atelier.",
      existingSource: "Geen atelierplaat in dit project.",
      usableAsMotionSource: false,
    },
    {
      id: "atelier-sergio",
      place: "Atelier",
      need: "Sergio De Baas in het atelier, mond bruikbaar voor de korte zin.",
      existingSource: "De Baas staat op een effen achtergrond.",
      usableAsMotionSource: false,
    },
    {
      id: "group",
      place: "Atelier",
      need: "Eindpose met vier personages.",
      existingSource: "Geen groepsplaat.",
      usableAsMotionSource: false,
    },
  ];
}

function money(value: number): number {
  return Math.round(value * 100000) / 100000;
}

export function optimizedLampBudget() {
  const original = recommendedLampBudget();
  const picture = [5, 4];
  const spokenMotion = lampCoverage().filter((line) => line.motionSeconds > 0).map((line) => line.motionSeconds);
  const walkSeconds = 4;
  const motionSeconds = [...picture, ...spokenMotion, walkSeconds];
  const motionUsd = money(motionSeconds.reduce((total, seconds) => total + q3Turbo1080Quote(seconds).usd, 0));
  const lipsyncLines = lampCoverage().filter((line) => line.lipsync);
  const lipsyncUsd = money(lipsyncLines.reduce((total, line) => total + viduLipsyncQuote(line.motionSeconds).usd, 0));
  const plates = requiredScenePlates();
  const imageUsd = money(plates.length * MEASURED_PLATE_USD);
  const speechUsd = quoteLampSpeech().costUsd;
  const alreadyPaidUsd = money(ALREADY_PAID_USD + speechUsd);
  const remainingUsd = money(imageUsd + motionUsd + lipsyncUsd);
  const repairMotion = q3Turbo1080Quote(4).usd;
  const repairLipsync = viduLipsyncQuote(4).usd;
  const repairSpeech = estimateElevenLabsTtsCostUsd({ characterCount: 40, modelId: APPROVED_TTS_MODEL });
  const repairPlate = MEASURED_PLATE_USD;
  const oneRepairUsd = money(repairMotion + repairLipsync + repairSpeech + repairPlate);
  const totalUsd = money(alreadyPaidUsd + remainingUsd);
  return {
    alreadyPaidUsd,
    imageUsd,
    imageRequests: plates.length,
    motionUsd,
    motionSeconds: motionSeconds.reduce((total, seconds) => total + seconds, 0),
    motionRequests: motionSeconds.length,
    lipsyncUsd,
    lipsyncRequests: lipsyncLines.length,
    speechUsd,
    remainingUsd,
    totalUsd,
    oneRepairUsd,
    totalWithOneRepairUsd: money(totalUsd + oneRepairUsd),
    totalWithTwoRepairsUsd: money(totalUsd + oneRepairUsd * 2),
    recurringUsd: money(motionUsd + lipsyncUsd + speechUsd),
    originalMotionRequests: original.motionRequests,
    originalLipsyncRequests: original.lipsyncRequests,
    originalTotalUsd: original.totalUsd,
    motionSavedUsd: money(original.motionUsd - motionUsd),
    lipsyncSavedUsd: money(original.lipsyncUsd - lipsyncUsd),
    extraImageUsd: money(imageUsd - original.imageUsd),
    productBlocked: true,
  };
}

/** Planned clock. Speech lengths are word-rate estimates, not measured files. */
export function plannedAudioClock() {
  const lines = lampCoverage();
  const speech = lines.reduce((total, line) => total + speechSeconds(line.sentText), 0);
  const leadIn = 6;
  const walk = 3;
  const silence = 1.5;
  const tail = 2;
  return {
    estimatedSpeechSeconds: Math.round(speech * 10) / 10,
    leadInSeconds: leadIn,
    walkSeconds: walk,
    silenceSeconds: silence,
    tailSeconds: tail,
    plannedSeconds: Math.round((leadIn + speech + walk + silence + tail) * 10) / 10,
    measuredSeconds: null as null,
    measuredMixSeconds: 41.08,
  };
}

export type CollectedEffect = {
  id: string;
  name: string;
  category: string;
  sourceUrl: string;
  maker: string;
  license: string;
  commercial: boolean;
  format: string;
  durationSeconds: number;
  attribution: string;
  url: string;
  note: string;
};

export function collectedEffects(): CollectedEffect[] {
  return [
    {
      id: "door",
      name: "Door Open",
      category: "deur",
      sourceUrl: "https://opengameart.org/content/door-open-sfx",
      maker: "Oiboo",
      license: "CC0",
      commercial: true,
      format: "mp3, bron wav 16-bit 44,1 kHz stereo",
      durationSeconds: 4.364,
      attribution: "niet vereist",
      url: "/api/studio/acceptance-media/sfx-lamp-door.mp3",
      note: "Echte deur, geen schuifdeur.",
    },
    {
      id: "water",
      name: "Waterflow",
      category: "stromend water",
      sourceUrl: "https://opengameart.org/content/waterflow-sound",
      maker: "TyberiusGames",
      license: "CC0",
      commercial: true,
      format: "mp3 128 kbps",
      durationSeconds: 5.669,
      attribution: "niet vereist",
      url: "/api/studio/acceptance-media/sfx-lamp-water.mp3",
      note: "Stromend water. Dit is geen gieter.",
    },
    {
      id: "heels",
      name: "Womens Shoes (2)",
      category: "hakken",
      sourceUrl: "https://freesound.org/people/OwlStorm/sounds/151208/",
      maker: "OwlStorm / Ashe Kirk",
      license: "CC0",
      commercial: true,
      format: "mp3 128 kbps, preview van de CC0-opname",
      durationSeconds: 9.352,
      attribution: "niet vereist",
      url: "/api/studio/acceptance-media/sfx-lamp-heels.mp3",
      note: "Hoge hakken op een harde vloer, langzaam.",
    },
  ];
}

export const STILL_MISSING_EFFECTS = [
  "water uit een gieter",
] as const;

export function openingPreview() {
  return {
    url: "/api/studio/acceptance-media/opening-lamp-8s.mp3",
    seconds: 8,
    tracks: ["tuin", "reggae", "stromend water"],
    missing: ["hakken", "gieter", "vogels als apart spoor"],
    ready: false,
    note: "Dit is de eerdere proef met tuin, reggae en stromend water. De opening met hakken en de eerste zin staat bij de opgenomen stemmen.",
  };
}

export type AudioDirection = {
  local: boolean;
  summary: string;
  setting: string;
  value: string;
  costUsd: number;
};

export function classifyAudioDirection(message: string, context?: AudioEditContext): (AudioDirection & { question?: string; lineId?: string; target?: string }) | null {
  const edit = interpretAudioEdit(message, context);
  if (!edit) return null;
  return {
    local: edit.local,
    summary: edit.summary,
    setting: edit.setting,
    value: edit.value,
    costUsd: edit.costUsd,
    question: edit.question,
    lineId: edit.lineId,
    target: edit.target,
  };
}

export type CustomerAudioPlan = {
  id: string;
  kind: ProductionKind;
  first: string;
  sounds: string[];
  speech: boolean;
  newPicture: boolean;
  music: string;
};

export function brandCloseRequest(message: string, sameCustomer: boolean): { allowed: boolean; summary: string } | null {
  if (!/(vaste reclame|merkboodschap|reclameboodschap)/.test(message.toLocaleLowerCase("nl"))) return null;
  if (!sameCustomer) return { allowed: false, summary: "Een privé-stem blijft bij deze klant. Er is niets gekopieerd." };
  return { allowed: true, summary: "De merkzin blijft apart herbruikbaar. Een identieke opname wordt niet opnieuw besteld. Er is niets besteld." };
}

export function audioPlanFor(message: string): CustomerAudioPlan {
  const text = message.toLocaleLowerCase("nl");
  if (/bakkerij|oven/.test(text)) {
    return { id: "bakery", kind: "spoken", first: "oven", sounds: ["oven"], speech: true, newPicture: false, music: "geen" };
  }
  if (/deurbel|kapsalon/.test(text)) {
    return { id: "salon", kind: "spoken", first: "deurbel", sounds: ["deurbel"], speech: true, newPicture: false, music: "geen" };
  }
  if (/bestaande video|nieuwe aanbieding/.test(text)) {
    return { id: "reuse-video", kind: "spoken", first: "stem", sounds: [], speech: true, newPicture: false, music: "zachter" };
  }
  if (/zonder (tekst|spraak|dialoog)|alleen het product/.test(text)) {
    return { id: "silent-product", kind: "silent", first: "beeld", sounds: [], speech: false, newPicture: false, music: "bestaand" };
  }
  return {
    id: "lamp",
    kind: "spoken",
    first: "tuin en muziek",
    sounds: ["reggae", "tuin", "water", "hakken"],
    speech: true,
    newPicture: true,
    music: "stopt op twintig",
  };
}
