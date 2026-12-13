/**
 * Directed comedy picture. A camera zoom on a still is not one of these actions.
 * A shared shot stays shared. Lip-sync drives one face at a time on the moving
 * video. Sonic is not used, because it replaces the video with a still portrait.
 */

import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";

export type DirectedShotRole = "action" | "speaker" | "reaction" | "endcard";

export type DirectedComedyShot = {
  id: string;
  role: DirectedShotRole;
  speaker: "Rasta" | "CHEFF" | "both" | "none";
  action: string;
};

export const DIRECTED_COMEDY_SHOTS: DirectedComedyShot[] = [
  {
    id: "rasta-arrives",
    role: "action",
    speaker: "Rasta",
    action: "Rasta walks in carrying cannabis flower tops, not a potted plant, and arrives at CHEFF.",
  },
  {
    id: "rasta-presents",
    role: "speaker",
    speaker: "Rasta",
    action: "Rasta shows the tops to CHEFF, gestures, and looks at him while speaking.",
  },
  {
    id: "shared-discovery",
    role: "speaker",
    speaker: "both",
    action: "Both stay in the garden. Rasta speaks while CHEFF listens, then CHEFF speaks while Rasta reacts. One face is driven at a time on the moving video.",
  },
  {
    id: "cheff-shock",
    role: "speaker",
    speaker: "CHEFF",
    action: "CHEFF alone, from the same garden, reacts with surprise.",
  },
  {
    id: "rasta-question",
    role: "speaker",
    speaker: "Rasta",
    action: "Rasta alone, confused, still holding the tops.",
  },
  {
    id: "cheff-punchline",
    role: "speaker",
    speaker: "CHEFF",
    action: "CHEFF corrects him with a warning gesture. The pause is a reaction, not a zoom.",
  },
  {
    id: "cheff-points",
    role: "speaker",
    speaker: "CHEFF",
    action: "CHEFF points at the tomatoes, bell peppers and chillies.",
  },
  {
    id: "rasta-picks",
    role: "action",
    speaker: "Rasta",
    action: "Rasta puts the tops down, walks to the vegetables, picks them and fills the basket.",
  },
  {
    id: "rasta-returns",
    role: "speaker",
    speaker: "Rasta",
    action: "Rasta walks back with the filled basket and presents it. CHEFF is amused.",
  },
  {
    id: "endcard",
    role: "endcard",
    speaker: "none",
    action: "Niet alles wat groeit, mag erop.",
  },
];

export const DIRECTED_DIALOGUE_PROOF_SHOT = "cheff-punchline";

export function directedDialoguePreview(): {
  plateHc: number;
  motionHc: number;
  lipsyncPasses: 2;
  lipsyncHcEach: number;
  sfxPasses: 2;
  sfxHcEach: number;
  sonic: false;
  shotId: string;
} {
  return {
    plateHc: STUDIO_NL_HC_ACTION_TARGETS.image_generation,
    motionHc: STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo,
    lipsyncPasses: 2,
    lipsyncHcEach: STUDIO_NL_HC_ACTION_TARGETS.lipsync_talking_avatar,
    sfxPasses: 2,
    sfxHcEach: STUDIO_NL_HC_ACTION_TARGETS.sfx_generation,
    sonic: false,
    shotId: "shared-discovery",
  };
}

/** Cuts the shared motion to the stored speech, with a reaction hold between lines. */
export function speakingProofCuts(input: {
  rastaSeconds: number;
  cheffSeconds: number;
  holdSeconds?: number;
}): {
  rasta: { start: number; end: number };
  hold: { start: number; end: number };
  cheff: { start: number; end: number };
  motionSeconds: number;
} {
  const hold = input.holdSeconds ?? 0.8;
  const rastaEnd = input.rastaSeconds;
  const holdEnd = rastaEnd + hold;
  const cheffEnd = holdEnd + input.cheffSeconds;
  return {
    rasta: { start: 0, end: rastaEnd },
    hold: { start: rastaEnd, end: holdEnd },
    cheff: { start: holdEnd, end: cheffEnd },
    motionSeconds: Math.max(8, Math.ceil(cheffEnd + 0.4)),
  };
}

/** Speech is driven one face at a time. Action-only shots and the end card are not. */
export function lipsyncDrive(shot: DirectedComedyShot): "directed_speaker" | "none" {
  if (shot.role === "action" || shot.role === "endcard" || shot.speaker === "none") return "none";
  return "directed_speaker";
}
