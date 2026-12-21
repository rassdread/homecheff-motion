/**
 * A spoken production is project data.
 * The sender does not choose a voice by character name.
 */

import type { AudioEditContext } from "@/lib/studio-2-audio-edit";
import { LAMP_LINES } from "@/lib/studio-2-lamp-orders";
import {
  ELEVENLABS_FLASH_PER_CHAR_USD,
  ELEVENLABS_MULTILINGUAL_V2_PER_CHAR_USD,
} from "@/lib/studio-cost-estimates";

export type SpeechVoice = {
  speakerId: string;
  speakerName: string;
  voiceName: string;
  modelId: "eleven_multilingual_v2" | "eleven_v3";
  language: string;
  stability: number;
  similarity: number;
  style: number;
  gender: "female" | "male";
  replacements: { pattern: string; replace: string }[];
  commercialPublication: "unverified";
};

export type SpeechLinePlan = {
  lineId: string;
  speakerId: string;
  text: string;
  emotion: string;
  pace: string;
  stability?: number;
  style?: number;
  subtitle?: string;
  direction?: string;
};

export type SeriesActing = {
  speakerId: string;
  cue: string;
  emotion: string;
  note: string;
};

export type SpeechProject = {
  customerId: string;
  projectId: string;
  episodeId: string;
  versionId: string;
  ceilingUsd: number;
  liveApproved: boolean;
  ownerSpeakerId?: string;
  voices: SpeechVoice[];
  lines: SpeechLinePlan[];
  activeLines?: SpeechLinePlan[];
  roles?: { name: string; aliases: string[] }[];
  acting?: SeriesActing[];
};

export type SpeechOrder = {
  customerId: string;
  projectId: string;
  episodeId: string;
  versionId: string;
  lineId: string;
  speakerId: string;
  speakerName: string;
  voiceName: string;
  modelId: SpeechVoice["modelId"];
  text: string;
  sentText: string;
  language: string;
  emotion: string;
  pace: string;
  stability: number;
  similarity: number;
  style: number;
  characters: number;
  costUsd: number;
  gender: SpeechVoice["gender"];
  commercialPublication: "unverified";
};

const LAMP_DELIVERY: Record<string, { emotion: string; pace: string }> = {
  hello: { emotion: "charmant", pace: "natuurlijk" },
  count: { emotion: "nieuwsgierig", pace: "direct" },
  lamps: { emotion: "speels", pace: "rustig" },
  twenty: { emotion: "verbaasd", pace: "direct" },
  self: { emotion: "glimlach", pace: "rustig" },
  same: { emotion: "verward", pace: "oprecht" },
  come: { emotion: "uitnodigend", pace: "speels" },
  bow: { emotion: "hoopvol", pace: "voorzichtig" },
  no: { emotion: "droog", pace: "kort" },
  close: { emotion: "overtuigend", pace: "rustig" },
};

const LAMP_VOICES: SpeechVoice[] = [
  {
    speakerId: "designer",
    speakerName: "DESIGNER",
    voiceName: "Lucy",
    modelId: "eleven_multilingual_v2",
    language: "nl",
    stability: 0.5,
    similarity: 0.75,
    style: 0.35,
    gender: "female",
    replacements: [],
    commercialPublication: "unverified",
  },
  {
    speakerId: "rasta",
    speakerName: "Rasta",
    voiceName: "Denzel - Jamaican, Raspy, and Deep",
    modelId: "eleven_multilingual_v2",
    language: "nl",
    stability: 0.42,
    similarity: 0.82,
    style: 0.45,
    gender: "male",
    replacements: [
      { pattern: "\\bBroer\\b", replace: "Brother" },
      { pattern: "\\bbroer\\b", replace: "brother" },
    ],
    commercialPublication: "unverified",
  },
  {
    speakerId: "sergio",
    speakerName: "Sergio",
    voiceName: "Sergio Nederlands",
    modelId: "eleven_v3",
    language: "nl",
    stability: 0.85,
    similarity: 0.9,
    style: 0,
    gender: "male",
    replacements: [],
    commercialPublication: "unverified",
  },
  {
    speakerId: "cheff",
    speakerName: "CHEFF",
    voiceName: "Victor",
    modelId: "eleven_multilingual_v2",
    language: "nl",
    stability: 0.55,
    similarity: 0.8,
    style: 0.2,
    gender: "male",
    replacements: [],
    commercialPublication: "unverified",
  },
];

export function modelRate(modelId: string): number {
  const model = modelId.toLowerCase();
  return model.includes("flash") || model.includes("turbo")
    ? ELEVENLABS_FLASH_PER_CHAR_USD
    : ELEVENLABS_MULTILINGUAL_V2_PER_CHAR_USD;
}

export function applyVoiceReplacements(text: string, rules: SpeechVoice["replacements"]): string {
  return rules.reduce((value, rule) => value.replace(new RegExp(rule.pattern, "g"), rule.replace), text);
}

export function lampSpeechProject(): SpeechProject {
  return {
    customerId: "local-steve",
    projectId: "local-episode-onder-de-lampen",
    episodeId: "onder-de-lampen",
    versionId: "audio-v1",
    ceilingUsd: 0.1,
    liveApproved: true,
    ownerSpeakerId: "sergio",
    voices: LAMP_VOICES,
    roles: [{ name: "CHEFF", aliases: ["kok", "chef"] }],
    acting: [
      { speakerId: "cheff", cue: "mon dieu", emotion: "nonchalant", note: "Nonchalant en geamuseerd. Mon dieu iets langer en melodieuzer, een lichte zucht, dan een korte pauze. Daarna nieuwsgierig en een beetje uitdagend." },
      { speakerId: "rasta", cue: "twintig", emotion: "verbaasd", note: "Oprechte verbazing. Meer expressie op TWINTIG, een korte reactie, lichte verontwaardiging op mag." },
      { speakerId: "sergio", cue: "broer", emotion: "nonchalant", note: "Zeer nonchalant, droog en zelfverzekerd. Broer duidelijk. Korte pauze. Niet ontspannen langer. Dalende toon op doen. Geen boosheid." },
      { speakerId: "designer", cue: "draai", emotion: "ondeugend", note: "Charmant, zelfverzekerd en licht ondeugend. Subtiele nadruk op nét. Trots op het handwerk. Bedoelt het ijzerdraad." },
      { speakerId: "rasta", cue: "óók", emotion: "uitgedaagd", note: "Licht verontwaardigd en een beetje trots, alsof hij zich uitgedaagd voelt. Nadruk op óók." },
    ],
    lines: lampLines(),
    activeLines: acceptedLampLines(lampLines()),
  };
}

function lampLines(): SpeechLinePlan[] {
  return LAMP_LINES.map((line) => {
    const voice = LAMP_VOICES.find((item) => item.speakerName === line.speaker);
    if (!voice) throw new Error(`Geen stemprofiel voor ${line.speaker}.`);
    return {
      lineId: line.id,
      speakerId: voice.speakerId,
      text: line.text,
      emotion: LAMP_DELIVERY[line.id]?.emotion ?? "neutraal",
      pace: LAMP_DELIVERY[line.id]?.pace ?? "natuurlijk",
    };
  });
}

function acceptedLampLines(lines: SpeechLinePlan[]): SpeechLinePlan[] {
  const next = lines.map((line) => {
    if (line.lineId === "twenty") return { ...line, text: "TWINTIG?! Brother, ik mag er maar vijf!", emotion: "verbaasd" };
    if (line.lineId === "no") return { ...line, text: "Nee, broer… gaan we níééét doen.", emotion: "droog", subtitle: "Nee, broer… gaan we niet doen." };
    return line;
  });
  const same = next.findIndex((line) => line.lineId === "same");
  next.splice(same + 1, 0, {
    lineId: "added-cheff",
    speakerId: "cheff",
    text: "Mon dieu… laat die boompjes maar zien!",
    emotion: "enthousiast",
    pace: "natuurlijk",
  });
  return next;
}

export function sampleBakerySpeech(): SpeechProject {
  const voice: SpeechVoice = {
    speakerId: "baker",
    speakerName: "Noor",
    voiceName: "Bakkerijstem",
    modelId: "eleven_multilingual_v2",
    language: "nl",
    stability: 0.6,
    similarity: 0.7,
    style: 0.2,
    gender: "female",
    replacements: [],
    commercialPublication: "unverified",
  };
  return {
    customerId: "bakery-customer",
    projectId: "bakery-demo",
    episodeId: "dagaanbieding",
    versionId: "v1",
    ceilingUsd: 0.1,
    liveApproved: false,
    voices: [voice],
    lines: [
      { lineId: "welcome", speakerId: "baker", text: "Welkom in de bakkerij.", emotion: "warm", pace: "rustig" },
      { lineId: "offer", speakerId: "baker", text: "Vandaag is het desem afgeprijsd.", emotion: "helder", pace: "rustig" },
    ],
  };
}

export function audioContextFromSpeechProject(project: SpeechProject): AudioEditContext {
  const owner = project.voices.find((voice) => voice.speakerId === project.ownerSpeakerId);
  return {
    cast: project.voices.map((voice) => voice.speakerName),
    selectedSpeaker: owner?.speakerName,
    roles: project.roles,
    lines: project.lines.map((line) => {
      const voice = project.voices.find((item) => item.speakerId === line.speakerId);
      return {
        id: line.lineId,
        speaker: voice?.speakerName ?? line.speakerId,
        voiceName: voice?.voiceName,
        text: line.text,
        costUsd: 0,
      };
    }),
  };
}

export function workingAudioContext(project: SpeechProject): AudioEditContext {
  if (!project.activeLines?.length) return audioContextFromSpeechProject(project);
  return audioContextFromSpeechProject({ ...project, lines: project.activeLines });
}

export function speechProjectById(projectId: string): SpeechProject | null {
  if (projectId === "local-episode-onder-de-lampen") return lampSpeechProject();
  if (projectId === "bakery-demo") return sampleBakerySpeech();
  return null;
}

export function buildSpeechOrders(project: SpeechProject): SpeechOrder[] {
  return project.lines.map((line) => {
    const voice = project.voices.find((item) => item.speakerId === line.speakerId);
    if (!voice) throw new Error(`Stemprofiel ontbreekt voor ${line.speakerId}.`);
    const sentText = applyVoiceReplacements(line.text, voice.replacements);
    const characters = [...sentText].length;
    return {
      customerId: project.customerId,
      projectId: project.projectId,
      episodeId: project.episodeId,
      versionId: project.versionId,
      lineId: line.lineId,
      speakerId: voice.speakerId,
      speakerName: voice.speakerName,
      voiceName: voice.voiceName,
      modelId: voice.modelId,
      text: line.text,
      sentText,
      language: voice.language,
      emotion: line.emotion,
      pace: line.pace,
      stability: line.stability ?? voice.stability,
      similarity: voice.similarity,
      style: line.style ?? voice.style,
      characters,
      costUsd: Math.round(characters * modelRate(voice.modelId) * 10000) / 10000,
      gender: voice.gender,
      commercialPublication: voice.commercialPublication,
    };
  });
}

export function quoteSpeechOrders(orders: SpeechOrder[], ceilingUsd: number): {
  characters: number;
  costUsd: number;
  ceilingUsd: number;
  withinCeiling: boolean;
} {
  const characters = orders.reduce((total, order) => total + order.characters, 0);
  const raw = orders.reduce((total, order) => total + order.characters * modelRate(order.modelId), 0);
  const costUsd = Math.round(raw * 10000) / 10000;
  return { characters, costUsd, ceilingUsd, withinCeiling: costUsd > 0 && costUsd <= ceilingUsd };
}
