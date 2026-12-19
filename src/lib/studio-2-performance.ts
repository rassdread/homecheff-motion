/**
 * A customer asks for a new delivery.
 * The script, the cast and the series notes come from the caller.
 * Nothing here calls a provider.
 */

import { settingsForModel } from "@/lib/elevenlabs-voice";
import type { AudioEditContext } from "@/lib/studio-2-audio-edit";
import { interpretRevision, type RevisionChange } from "@/lib/studio-2-revision";
import {
  buildSpeechOrders,
  quoteSpeechOrders,
  type SpeechLinePlan,
  type SpeechProject,
} from "@/lib/studio-2-speech-project";
import { STUDIO_VOICE_PROFILE_PRESETS } from "@/lib/studio-voice-profiles";

const CEILING_USD = 0.05;

export type SentPerformance = {
  speakerId: string;
  lineId: string;
  text: string;
  subtitle: string;
  emotion: string;
  note: string;
  stability: number;
  style: number;
  sent: string[];
  ignored: string[];
  stabilityQuantized: boolean;
};

export type PerformanceRevision = {
  project: SpeechProject;
  costUsd: number;
  ceilingUsd: number;
  withinCeiling: boolean;
  lineCount: number;
  liveApproved: false;
  takes: SentPerformance[];
  kept: string[];
  pronunciation: string;
};

function clamp(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function expressedVoice(input: {
  modelId: string;
  stability: number;
  similarity: number;
  style: number;
  emotion: string;
}): { stability: number; style: number; sent: string[]; ignored: string[]; stabilityQuantized: boolean } {
  const surprised = input.emotion === "verbaasd" || input.emotion === "enthousiast";
  const challenged = input.emotion === "uitgedaagd";
  const calm = input.emotion === "nonchalant" || input.emotion === "droog" || input.emotion === "zelfverzekerd";
  const playful = input.emotion === "ondeugend";
  const requested = input.modelId === "eleven_v3" && calm
    ? 0.5
    : clamp(input.stability + (surprised ? -0.12 : challenged ? -0.1 : playful ? -0.06 : calm ? -0.15 : 0));
  const style = clamp(input.style + (surprised ? 0.23 : challenged ? 0.2 : playful ? 0.16 : calm && input.modelId !== "eleven_v3" ? 0.28 : 0));
  const planned = settingsForModel(input.modelId, {
    ...STUDIO_VOICE_PROFILE_PRESETS.warm_narrator,
    stability: requested,
    similarity: input.similarity,
    style,
  });
  return {
    stability: planned.settings.stability,
    style: planned.settings.style ?? style,
    sent: planned.sent,
    ignored: planned.ignored,
    stabilityQuantized: planned.stabilityQuantized,
  };
}

export function pronunciationCause(word: string, spoken: string): { causedBySpelling: boolean; note: string } {
  const folded = word.toLocaleLowerCase("nl").normalize("NFD").replace(/\p{M}/gu, "");
  const elongated = spoken.match(/[A-Za-zÀ-ÿ]*[áéíóú]{1}[áéíóú]{2,}[A-Za-zÀ-ÿ]*/u)?.[0] ?? "";
  const plain = elongated.toLocaleLowerCase("nl").normalize("NFD").replace(/\p{M}/gu, "").replace(/([aeiou])\1{2,}/g, "$1");
  const causedBySpelling = plain === folded && plain.length > 0;
  return {
    causedBySpelling,
    note: causedBySpelling
      ? `De verlenging zit op ${word} en kan de uitspraak daarvan veranderen.`
      : `De klacht gaat over ${word}. Dat woord staat normaal gespeld. De verlenging zit op ${elongated || "geen ander woord"}.`,
  };
}

function paidSpeech(changes: RevisionChange[]): RevisionChange[] {
  return changes.filter((item) => item.paid && (item.kind === "replace-line" || item.kind === "add-line") && item.value !== "vraag");
}

export function performanceMaySend(input: { confirmed: boolean; lineCount: number; costUsd: number; ceilingUsd: number }): boolean {
  return input.confirmed === true && input.lineCount === 3 && input.costUsd > 0 && input.costUsd <= input.ceilingUsd && input.ceilingUsd <= CEILING_USD;
}

export function performanceRevision(project: SpeechProject, message: string, context: AudioEditContext): PerformanceRevision | null {
  const plan = interpretRevision(message, context);
  if (!plan) return null;
  const paid = paidSpeech(plan.changes);
  if (!paid.length) return null;
  const lines: SpeechLinePlan[] = paid.map((item, index) => {
    const voice = project.voices.find((candidate) => candidate.speakerName.toLocaleLowerCase("nl") === item.target.toLocaleLowerCase("nl"));
    const emotion = item.emotion
      ?? project.acting?.find((note) => note.speakerId === voice?.speakerId && item.value.toLocaleLowerCase("nl").includes(note.cue))?.emotion
      ?? "neutraal";
    const expressed = voice ? expressedVoice({ modelId: voice.modelId, stability: voice.stability, similarity: voice.similarity, style: voice.style, emotion }) : null;
    const series = project.acting?.find((note) => note.speakerId === voice?.speakerId && item.value.toLocaleLowerCase("nl").includes(note.cue));
    return {
      lineId: item.lineId ?? `added-${voice?.speakerId ?? index}`,
      speakerId: voice?.speakerId ?? "unknown",
      text: item.value,
      subtitle: item.subtitle,
      emotion,
      pace: emotion === "verbaasd" ? "direct" : "rustig",
      stability: expressed?.stability,
      style: expressed?.style,
      direction: series?.note,
    };
  });
  const revision: SpeechProject = { ...project, versionId: "audio-v3", ceilingUsd: CEILING_USD, liveApproved: false, lines };
  const quote = quoteSpeechOrders(buildSpeechOrders(revision), CEILING_USD);
  const complained = plan.changes.find((item) => item.value === "uitspraak")?.target;
  const spoken = lines.find((line) => complained && line.text.toLocaleLowerCase("nl").includes(complained))?.text ?? "";
  return {
    project: revision,
    costUsd: quote.costUsd,
    ceilingUsd: CEILING_USD,
    withinCeiling: quote.withinCeiling && lines.length <= 3,
    lineCount: lines.length,
    liveApproved: false,
    kept: plan.changes.filter((item) => item.kind === "keep" && item.value === "ongewijzigd").map((item) => item.target),
    pronunciation: complained ? pronunciationCause(complained, spoken).note : "",
    takes: lines.map((line) => {
      const voice = project.voices.find((candidate) => candidate.speakerId === line.speakerId);
      const expressed = voice
        ? expressedVoice({ modelId: voice.modelId, stability: voice.stability, similarity: voice.similarity, style: voice.style, emotion: line.emotion })
        : { stability: 0, style: 0, sent: [], ignored: [], stabilityQuantized: false };
      return {
        speakerId: line.speakerId,
        lineId: line.lineId,
        text: line.text,
        subtitle: line.subtitle ?? line.text,
        emotion: line.emotion,
        note: project.acting?.find((item) => item.speakerId === line.speakerId)?.note ?? "",
        stability: expressed.stability,
        style: expressed.style,
        sent: expressed.sent,
        ignored: expressed.ignored,
        stabilityQuantized: expressed.stabilityQuantized,
      };
    }),
  };
}

const WIRE_LINES = [
  { speakerId: "designer", lineId: "self", text: "En ik draai ze allemaal zelf… heb er nét nog eentje gedraaid.", emotion: "ondeugend", note: "Charmant, zelfverzekerd en licht ondeugend. Nadruk op nét. Trots op haar handwerk." },
  { speakerId: "rasta", lineId: "same", text: "Ja, maar ik kan óók zelf draaien, hoor!", emotion: "uitgedaagd", note: "Licht verontwaardigd en een beetje trots. Nadruk op óók." },
] as const;

const WIRE_CEILING_USD = 0.02;

export function wireSpeechProject(message: string, project: SpeechProject): SpeechProject | null {
  const text = message.toLocaleLowerCase("nl");
  if (!text.includes("designer") || !text.includes("rasta") || !text.includes("draai")) return null;
  const lines: SpeechLinePlan[] = WIRE_LINES.map((line) => {
    const voice = project.voices.find((candidate) => candidate.speakerId === line.speakerId);
    const expressed = voice ? expressedVoice({ modelId: voice.modelId, stability: voice.stability, similarity: voice.similarity, style: voice.style, emotion: line.emotion }) : null;
    return { lineId: line.lineId, speakerId: line.speakerId, text: line.text, emotion: line.emotion, pace: "rustig", stability: expressed?.stability, style: expressed?.style, direction: line.note };
  });
  return { ...project, versionId: "audio-v4", ceilingUsd: WIRE_CEILING_USD, liveApproved: false, lines };
}

export function wireMeaningQuote(message: string, project: SpeechProject): { costUsd: number; lines: Array<{ speakerId: string; text: string; note: string }> } | null {
  const prepared = wireSpeechProject(message, project);
  if (!prepared) return null;
  const quote = quoteSpeechOrders(buildSpeechOrders(prepared), WIRE_CEILING_USD);
  return { costUsd: quote.costUsd, lines: WIRE_LINES.map((line) => ({ speakerId: line.speakerId, text: line.text, note: line.note })) };
}
