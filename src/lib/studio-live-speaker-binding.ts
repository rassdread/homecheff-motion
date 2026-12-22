/**
 * Speaker binding for live shots.
 * Face crops follow the visible speaker order, never a hardcoded character name.
 * Commercial and off-screen voice-over never receive lipsync.
 */

import { isCommercialSpeaker } from "@/lib/studio-homecheff-brand-voice";

export type SpeakerBinding = {
  shotId: string;
  visible: string[];
  speaker: string | null;
  speech: string | null;
  voiceId: string | null;
  mouthVisible: boolean;
  listeners: string[];
  voiceOver: boolean;
  lipsync: boolean;
};

export function bindSpeakers(input: {
  shotId: string;
  characters: string[];
  speaker: string | null;
  speech: string | null;
  offScreen: boolean;
  voiceId?: string | null;
}): SpeakerBinding {
  const speakerVisible = Boolean(input.speaker && input.characters.includes(input.speaker));
  const commercial = isCommercialSpeaker(input.speaker);
  const voiceOver = Boolean(input.speech) && (input.offScreen || !speakerVisible || commercial);
  const lipsync = Boolean(input.speech) && speakerVisible && !input.offScreen && !commercial;
  return {
    shotId: input.shotId,
    visible: input.characters,
    speaker: input.speaker,
    speech: input.speech,
    voiceId: input.voiceId ?? null,
    mouthVisible: speakerVisible,
    listeners: input.characters.filter((name) => name !== input.speaker),
    voiceOver,
    lipsync,
  };
}

export function silentVisibleCharacters(binding: SpeakerBinding): string[] {
  return binding.visible.filter((name) => name !== binding.speaker || !binding.speech);
}

export type DetectedFace = {
  left: number;
  top: number;
  width: number;
  height: number;
  label?: string | null;
};

export function speakerFaceCrop(input: {
  width: number;
  height: number;
  speaker: string | null;
  characters: string[];
  faces?: DetectedFace[];
}): { left: number; top: number; width: number; height: number } | null {
  const faces = input.faces ?? [];
  if (!faces.length) return null;
  const labeled = input.speaker
    ? faces.find((face) => face.label && face.label.toLocaleLowerCase("nl") === input.speaker!.toLocaleLowerCase("nl"))
    : null;
  const chosen = labeled ?? (faces.length === 1 ? faces[0] : null);
  if (!chosen) return null;
  const left = Math.max(0, Math.min(input.width - 64, Math.round(chosen.left)));
  const top = Math.max(0, Math.min(input.height - 64, Math.round(chosen.top)));
  return {
    left,
    top,
    width: Math.max(64, Math.min(input.width - left, Math.round(chosen.width))),
    height: Math.max(64, Math.min(input.height - top, Math.round(chosen.height))),
  };
}

export function speakerSliceCrop(input: {
  width: number;
  height: number;
  speaker: string | null;
  characters: string[];
}): { left: number; top: number; width: number; height: number } | null {
  if (!input.speaker || input.characters.length < 2 || input.width < 192 || input.height < 192) return null;
  const index = input.characters.findIndex((name) => name.toLocaleLowerCase("nl") === input.speaker!.toLocaleLowerCase("nl"));
  if (index < 0) return null;
  const slice = input.width / input.characters.length;
  const left = Math.max(0, Math.round(index * slice));
  const width = Math.max(64, Math.min(input.width - left, Math.round(slice)));
  const height = Math.max(64, Math.min(input.height, Math.round(input.height * 0.72)));
  return { left, top: 0, width, height };
}

/** Tight frontal face crop for lipsync. A half-body slice with an open smile makes visemes worse. */
export function speakerTightFaceCrop(input: {
  width: number;
  height: number;
  speaker: string | null;
  characters: string[];
}): { left: number; top: number; width: number; height: number } | null {
  if (!input.speaker || input.width < 192 || input.height < 192) return null;
  const slice = speakerSliceCrop(input);
  if (slice) {
    const height = Math.max(192, Math.min(slice.height, Math.round(input.height * 0.34)));
    return { left: slice.left, top: 0, width: slice.width, height: Math.min(height, input.height) };
  }
  if (!input.characters.some((name) => name.toLocaleLowerCase("nl") === input.speaker!.toLocaleLowerCase("nl"))) return null;
  const width = Math.max(192, Math.min(input.width, Math.round(input.width * 0.62)));
  const height = Math.max(192, Math.min(input.height, Math.round(input.height * 0.36)));
  const left = Math.max(0, Math.round((input.width - width) / 2));
  return { left, top: Math.max(0, Math.round(input.height * 0.04)), width, height };
}

export function lipsyncAudioPadSeconds(speechSeconds: number, shotSeconds: number): number {
  const speech = Number.isFinite(speechSeconds) && speechSeconds > 0 ? speechSeconds : 0;
  const shot = Number.isFinite(shotSeconds) && shotSeconds > 0 ? shotSeconds : 0;
  return Math.max(speech, shot);
}

export function lipsyncAllowed(binding: SpeakerBinding): boolean {
  return binding.lipsync && Boolean(binding.speech) && Boolean(binding.speaker) && binding.visible.includes(binding.speaker!);
}
