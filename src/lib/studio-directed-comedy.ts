/**
 * Directed comedy picture. A camera zoom on a still is not one of these actions.
 * Two-person lip-sync is refused: Vidu can name one face, and the customer
 * Sonic path has no video input. Speaking shots stay single-face.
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
    role: "reaction",
    speaker: "both",
    action: "CHEFF sees the tops and reacts. Rasta looks proud. No lip-sync on this shared shot.",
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
  sharedLipsync: false;
  shotId: string;
} {
  return {
    plateHc: STUDIO_NL_HC_ACTION_TARGETS.image_generation,
    motionHc: STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo,
    sharedLipsync: false,
    shotId: "shared-discovery",
  };
}

/** Shared shots never receive speech lip-sync. */
export function lipsyncAllowed(shot: DirectedComedyShot): boolean {
  return shot.role === "speaker" && shot.speaker !== "both" && shot.speaker !== "none";
}
