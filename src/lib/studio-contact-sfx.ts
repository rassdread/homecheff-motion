/**
 * Event-driven footstep placement for Studio productions.
 * Audible steps follow observed floor contact. A fixed rhythmic grid is not used.
 */

import type { EventSfxCue } from "@/lib/studio-event-sfx";
import { footstepDurationSeconds, type FootstepShoe } from "@/lib/studio-live-footstep";

export type FloorContact = {
  character: "CHEFF" | "DESIGNER" | "RASTA";
  shotId: string;
  timeSeconds: number;
  shoe: FootstepShoe;
  pan: number;
  weight: number;
};

const WALK_CONTACTS: FloorContact[] = [
  { character: "CHEFF", shotId: "affiliate-walk-smoke", timeSeconds: 0.03, shoe: "boot", pan: -0.42, weight: 1 },
  { character: "DESIGNER", shotId: "affiliate-walk-smoke", timeSeconds: 0.09, shoe: "shoe", pan: -0.04, weight: 0.78 },
  { character: "RASTA", shotId: "affiliate-walk-smoke", timeSeconds: 0.14, shoe: "sneaker", pan: 0.4, weight: 0.7 },
  { character: "CHEFF", shotId: "affiliate-walk-smoke", timeSeconds: 0.61, shoe: "boot", pan: -0.4, weight: 0.96 },
  { character: "RASTA", shotId: "affiliate-walk-smoke", timeSeconds: 0.41, shoe: "sneaker", pan: 0.38, weight: 0.68 },
  { character: "DESIGNER", shotId: "affiliate-walk-smoke", timeSeconds: 0.52, shoe: "shoe", pan: -0.02, weight: 0.76 },
  { character: "RASTA", shotId: "affiliate-walk-smoke", timeSeconds: 0.82, shoe: "sneaker", pan: 0.36, weight: 0.66 },
  { character: "DESIGNER", shotId: "affiliate-walk-smoke", timeSeconds: 1.08, shoe: "shoe", pan: -0.03, weight: 0.74 },
  { character: "CHEFF", shotId: "affiliate-walk-smoke", timeSeconds: 1.16, shoe: "boot", pan: -0.38, weight: 0.94 },
  { character: "RASTA", shotId: "affiliate-walk-smoke", timeSeconds: 1.22, shoe: "sneaker", pan: 0.37, weight: 0.67 },
  { character: "DESIGNER", shotId: "affiliate-walk-smoke", timeSeconds: 1.58, shoe: "shoe", pan: -0.02, weight: 0.75 },
  { character: "RASTA", shotId: "affiliate-walk-smoke", timeSeconds: 1.64, shoe: "sneaker", pan: 0.35, weight: 0.65 },
  { character: "CHEFF", shotId: "affiliate-walk-smoke", timeSeconds: 1.68, shoe: "boot", pan: -0.36, weight: 0.9 },
  { character: "CHEFF", shotId: "affiliate-walk-smoke", timeSeconds: 2.04, shoe: "boot", pan: -0.34, weight: 0.86 },
  { character: "RASTA", shotId: "affiliate-walk-smoke", timeSeconds: 2.05, shoe: "sneaker", pan: 0.34, weight: 0.62 },
  { character: "DESIGNER", shotId: "affiliate-walk-smoke", timeSeconds: 2.08, shoe: "shoe", pan: -0.01, weight: 0.7 },
];

const REVEAL_CONTACTS: FloorContact[] = [
  { character: "CHEFF", shotId: "affiliate-smoke-reveal", timeSeconds: 2.20, shoe: "boot", pan: -0.4, weight: 0.92 },
  { character: "RASTA", shotId: "affiliate-smoke-reveal", timeSeconds: 2.24, shoe: "sneaker", pan: 0.38, weight: 0.64 },
  { character: "DESIGNER", shotId: "affiliate-smoke-reveal", timeSeconds: 2.28, shoe: "shoe", pan: -0.03, weight: 0.74 },
  { character: "RASTA", shotId: "affiliate-smoke-reveal", timeSeconds: 2.58, shoe: "sneaker", pan: 0.36, weight: 0.66 },
  { character: "CHEFF", shotId: "affiliate-smoke-reveal", timeSeconds: 2.62, shoe: "boot", pan: -0.38, weight: 0.9 },
  { character: "DESIGNER", shotId: "affiliate-smoke-reveal", timeSeconds: 2.64, shoe: "shoe", pan: -0.02, weight: 0.73 },
  { character: "RASTA", shotId: "affiliate-smoke-reveal", timeSeconds: 3.02, shoe: "sneaker", pan: 0.35, weight: 0.65 },
  { character: "CHEFF", shotId: "affiliate-smoke-reveal", timeSeconds: 3.05, shoe: "boot", pan: -0.36, weight: 0.88 },
  { character: "DESIGNER", shotId: "affiliate-smoke-reveal", timeSeconds: 3.08, shoe: "shoe", pan: -0.02, weight: 0.72 },
  { character: "CHEFF", shotId: "affiliate-smoke-reveal", timeSeconds: 3.42, shoe: "boot", pan: -0.34, weight: 0.9 },
  { character: "DESIGNER", shotId: "affiliate-smoke-reveal", timeSeconds: 3.40, shoe: "shoe", pan: -0.01, weight: 0.74 },
  { character: "RASTA", shotId: "affiliate-smoke-reveal", timeSeconds: 3.38, shoe: "sneaker", pan: 0.34, weight: 0.66 },
  { character: "RASTA", shotId: "affiliate-smoke-reveal", timeSeconds: 3.84, shoe: "sneaker", pan: 0.33, weight: 0.64 },
  { character: "DESIGNER", shotId: "affiliate-smoke-reveal", timeSeconds: 3.86, shoe: "shoe", pan: -0.02, weight: 0.72 },
  { character: "CHEFF", shotId: "affiliate-smoke-reveal", timeSeconds: 3.88, shoe: "boot", pan: -0.32, weight: 0.87 },
  { character: "RASTA", shotId: "affiliate-smoke-reveal", timeSeconds: 4.18, shoe: "sneaker", pan: 0.32, weight: 0.63 },
  { character: "CHEFF", shotId: "affiliate-smoke-reveal", timeSeconds: 4.22, shoe: "boot", pan: -0.3, weight: 0.85 },
  { character: "DESIGNER", shotId: "affiliate-smoke-reveal", timeSeconds: 4.24, shoe: "shoe", pan: -0.01, weight: 0.7 },
];

export function affiliateFloorContacts(): FloorContact[] {
  return [...WALK_CONTACTS, ...REVEAL_CONTACTS];
}

function stackedVolume(contacts: FloorContact[], index: number): number {
  const current = contacts[index]!;
  const neighbors = contacts.filter((item, itemIndex) => itemIndex !== index && item.shotId === current.shotId && Math.abs(item.timeSeconds - current.timeSeconds) < 0.05);
  const reveal = current.shotId.includes("reveal");
  const base = (reveal ? 0.46 : 0.55) * current.weight;
  if (!neighbors.length) return Math.round(base * 1000) / 1000;
  return Math.round(base * 0.62 * 1000) / 1000;
}

export function placeContactFootsteps(contacts: FloorContact[]): EventSfxCue[] {
  const ordered = [...contacts].sort((a, b) => a.shotId.localeCompare(b.shotId) || a.timeSeconds - b.timeSeconds);
  return ordered.map((contact, index) => ({
    id: `step-${contact.character.toLowerCase()}-${contact.shotId}-${contact.timeSeconds.toFixed(2).replace(".", "")}`,
    kind: "movement",
    shotId: contact.shotId,
    label: `${contact.character} ${contact.shoe} footstep on floor contact`,
    family: "footstep",
    pitch: contact.shoe === "boot" ? "low" : contact.shoe === "sneaker" ? "high" : "mid",
    afterSpeech: false,
    offsetSeconds: contact.timeSeconds,
    durationSeconds: footstepDurationSeconds(contact.shoe),
    volume: stackedVolume(ordered, index),
    pan: contact.pan,
  }));
}

export function isFootstepBedCue(cue: EventSfxCue): boolean {
  return cue.family !== "footstep" && /footstep|voetstap/i.test(`${cue.id} ${cue.label}`);
}

export function replaceFootstepBedsWithContacts(cues: EventSfxCue[], contacts: FloorContact[]): EventSfxCue[] {
  const kept = cues.filter((cue) => !isFootstepBedCue(cue) && cue.family !== "footstep");
  const shotIds = new Set(kept.map((cue) => cue.shotId).concat(cues.map((cue) => cue.shotId)));
  const usable = contacts.filter((contact) => shotIds.has(contact.shotId) || contacts.length > 0);
  return [...kept, ...placeContactFootsteps(usable)];
}

export function contactSyncRequested(message: string): boolean {
  const text = message.toLocaleLowerCase("nl");
  return /(voetstap|voetstappen|footstep)/.test(text) && /(synchron|vloercontact|verwijder|rustig|zachter|looppas|contact)/.test(text);
}
