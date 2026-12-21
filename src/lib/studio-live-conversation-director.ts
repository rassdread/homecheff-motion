/**
 * Live conversation direction for multi-character customer productions.
 * Reuses speaker binding: only the active speaker receives lipsync.
 */

import type { LiveShot } from "@/lib/studio-live-shot-plan";

export type LiveCoverageKind =
  | "establishing"
  | "two_shot"
  | "medium_group"
  | "over_shoulder"
  | "reaction"
  | "close_up"
  | "single";

export type LiveBlockingSlot = {
  character: string;
  position: "left" | "right" | "back" | "entrance" | "center";
  facing: "left" | "right" | "camera" | "partner";
  gaze: string | null;
};

export type DirectedLiveShot = LiveShot & {
  coverage?: LiveCoverageKind;
  blocking?: LiveBlockingSlot[];
};

const VOICE_OVER = /^(emma|voice-over|commercial)$/i;

function unique(names: string[]): string[] {
  return [...new Set(names.filter(Boolean))];
}

function isVoiceOver(speaker: string | null): boolean {
  return Boolean(speaker && VOICE_OVER.test(speaker));
}

export function conversationPartners(shots: Array<Pick<LiveShot, "speaker" | "characters" | "speech" | "offScreen">>, knownNames: string[]): string[] {
  const spoken = shots.flatMap((shot) => {
    if (!shot.speech || shot.offScreen || isVoiceOver(shot.speaker)) return [];
    return [shot.speaker, ...shot.characters].filter((name): name is string => Boolean(name));
  });
  const known = new Set(knownNames);
  return unique(spoken.filter((name) => known.size === 0 || known.has(name)));
}

export function blockingForCast(characters: string[], speaker: string | null): LiveBlockingSlot[] {
  const slots: LiveBlockingSlot["position"][] = characters.length <= 1
    ? ["center"]
    : characters.length === 2
      ? ["left", "right"]
      : characters.length === 3
        ? ["left", "right", "back"]
        : ["left", "right", "back", "entrance"];
  return characters.map((character, index) => {
    const position = slots[index] ?? "center";
    const partner = characters.find((name) => name !== character) ?? null;
    const facing = position === "left" ? "right" : position === "right" ? "left" : position === "entrance" ? "partner" : "camera";
    return {
      character,
      position,
      facing,
      gaze: character === speaker ? partner : speaker,
    };
  });
}

function coverageForIndex(index: number, castSize: number, speaking: boolean): LiveCoverageKind {
  if (castSize <= 1) return speaking ? "close_up" : "single";
  if (index === 0) return castSize >= 3 ? "establishing" : "two_shot";
  if (!speaking) return "reaction";
  if (index % 3 === 1) return castSize >= 3 ? "medium_group" : "two_shot";
  if (index % 3 === 2) return "over_shoulder";
  return "close_up";
}

function coveragePrompt(coverage: LiveCoverageKind, blocking: LiveBlockingSlot[], speaker: string | null): string {
  const positions = blocking.map((slot) => `${slot.character} ${slot.position}, kijkt ${slot.gaze ?? slot.facing}`).join("; ");
  const camera = coverage === "establishing"
    ? "Establishing two-shot or group shot. Keep conversation partners visible together."
    : coverage === "two_shot" || coverage === "medium_group"
      ? "Shared conversation shot. Do not isolate the speaker as a lone portrait."
      : coverage === "over_shoulder"
        ? "Over-the-shoulder conversation framing with consistent eyelines."
        : coverage === "reaction"
          ? "Reaction shot of the listener while the previous speaker remains spatially consistent."
          : coverage === "close_up"
            ? "Functional close-up only after the shared geography is established."
            : "Single-character shot.";
  return [
    camera,
    positions ? `Fixed set blocking: ${positions}.` : "",
    "Keep the 180-degree line, consistent look direction, and the same background geography.",
    speaker
      ? `Source motion keeps every mouth closed, including ${speaker}. Lipsync adds the spoken mouth later. No talking before lipsync. No exaggerated jaw. Listeners keep closed mouths and may react.`
      : "No visible speaking mouth.",
    "Do not place every character on the same center mark in front of the same background.",
  ].filter(Boolean).join(" ");
}

export function applyLiveConversationDirection(shots: LiveShot[], knownNames: string[] = []): DirectedLiveShot[] {
  const partners = conversationPartners(shots, knownNames);
  let conversationIndex = 0;
  return shots.map((shot) => {
    const speaking = Boolean(shot.speech) && !shot.offScreen && !isVoiceOver(shot.speaker);
    const inConversation = speaking || partners.some((name) => shot.characters.includes(name));
    if (!inConversation || partners.length < 2) {
      const coverage = coverageForIndex(0, Math.max(1, shot.characters.length), speaking);
      const blocking = blockingForCast(shot.characters, shot.speaker);
      return { ...shot, coverage, blocking };
    }
    const characters = unique([...shot.characters, ...partners.filter((name) => knownNames.length === 0 || knownNames.includes(name) || shot.characters.includes(name) || shot.speaker === name)]);
    const visible = characters.length ? characters : shot.characters;
    const coverage = coverageForIndex(conversationIndex, visible.length, speaking);
    conversationIndex += 1;
    const blocking = blockingForCast(visible, shot.speaker);
    const lipsync = Boolean(shot.speech) && Boolean(shot.speaker) && visible.includes(shot.speaker!) && !shot.offScreen;
    return {
      ...shot,
      characters: visible,
      lipsync,
      coverage,
      blocking,
      prompt: `${shot.prompt} ${coveragePrompt(coverage, blocking, shot.speaker)} Visible characters: ${visible.join(", ")}.`,
    };
  });
}

export function conversationCoverageQc(shots: Array<Pick<DirectedLiveShot, "id" | "speaker" | "speech" | "characters" | "offScreen" | "coverage">>): Array<{ id: string; verdict: "pass" | "fail" | "needs_human"; note: string }> {
  const partners = conversationPartners(shots, []);
  if (partners.length < 2) {
    return [{ id: "conversation-coverage", verdict: "pass", note: "Geen gesprek met meerdere bekende personages." }];
  }
  const dialogue = shots.filter((shot) => shot.speech && !shot.offScreen && !isVoiceOver(shot.speaker));
  const isolated = dialogue.filter((shot) => shot.characters.length < 2);
  if (isolated.length === dialogue.length && dialogue.length > 0) {
    return [{
      id: "conversation-coverage",
      verdict: "fail",
      note: `Gespreksshots tonen alleen de spreker: ${isolated.map((shot) => shot.id).join(", ")}.`,
    }];
  }
  if (isolated.length) {
    return [{
      id: "conversation-coverage",
      verdict: "needs_human",
      note: `Sommige gespreksshots blijven eenlingen: ${isolated.map((shot) => shot.id).join(", ")}.`,
    }];
  }
  return [{ id: "conversation-coverage", verdict: "needs_human", note: "Gezamenlijke dekking is gepland. Ruimtelijke continuïteit blijft een kijkcontrole." }];
}
