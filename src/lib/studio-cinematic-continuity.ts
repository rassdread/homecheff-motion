/**
 * Scene, shot and transition planning for the existing comedy montage.
 * It extends the shared timeline. It does not start a provider job.
 * Unmeasured fields stay unknown. Existing footage is not described as a new action.
 */

import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import { COMEDY_PICTURE_ORDER } from "@/lib/studio-generative-montage";

export type ScreenSide = "left" | "right";

export type TransitionKind =
  | "hard-cut"
  | "j-cut"
  | "l-cut"
  | "reaction"
  | "establishing"
  | "match-on-action"
  | "motion-continuation"
  | "crossfade"
  | "fade-black";

export type FootageKind = "existing-motion" | "existing-still-hold" | "existing-voice" | "missing";

export type SceneState = {
  sceneId: string;
  locationId: string;
  /** Observed from the existing garden frames. Not a light meter reading. */
  timeOfDay: "day" | "unknown";
  lighting: "sun" | "unknown";
  weather: "unknown";
  characters: Array<{
    characterId: string;
    characterVersion: string;
    screenSide: ScreenSide | "unknown";
    screenSideSource: "observed-frame" | "unmeasured";
    holding: string | "unknown" | null;
    gazeToward: string | "unknown";
  }>;
};

export type PlannedShot = {
  shotId: string;
  sceneId: string;
  narration: string;
  footage: FootageKind;
  existingAssetId: string | null;
  speakerId: string | null;
  spokenAudio: string | null;
  visibleText: string | null;
  transitionIn: TransitionKind;
  audioLeadSeconds: number;
  audioTailSeconds: number;
  fade: false;
  screenFlipBlocked: boolean;
};

export type TransitionPlan = {
  kind: TransitionKind;
  fade: false;
  audioLeadSeconds: number;
  audioTailSeconds: number;
  reason: string;
};

export function planShotTransition(input: {
  sameLocation: boolean;
  sameScreenSides: boolean;
  directorMotivatedFlip: boolean;
  nextHasDialogue: boolean;
  establishing: boolean;
}): TransitionPlan | { blocked: true; reason: string } {
  if (!input.sameScreenSides && !input.directorMotivatedFlip) {
    return {
      blocked: true,
      reason: "The 180-degree line would put a character on the other side of the frame.",
    };
  }
  if (input.establishing) {
    return { kind: "establishing", fade: false, audioLeadSeconds: 0, audioTailSeconds: 0, reason: "Open on the existing garden." };
  }
  if (input.sameLocation && input.nextHasDialogue) {
    return {
      kind: "j-cut",
      fade: false,
      audioLeadSeconds: 0.25,
      audioTailSeconds: 0,
      reason: "The next line starts just before the hard cut. No fade and no zoom.",
    };
  }
  return {
    kind: "hard-cut",
    fade: false,
    audioLeadSeconds: 0,
    audioTailSeconds: 0.2,
    reason: "Same place, hard cut. The picture may hold briefly after the line.",
  };
}

const GARDEN = "existing-garden";

/**
 * Nine-scene reading of the approved comedy.
 * Walking, picking and the return are not in the paid clips.
 */
export function comedyContinuityPlan(): PlannedShot[] {
  return [
    {
      shotId: "arrival",
      sceneId: "arrival",
      narration: "Rasta walks through the garden towards CHEFF.",
      footage: "missing",
      existingAssetId: null,
      speakerId: null,
      spokenAudio: null,
      visibleText: null,
      transitionIn: "establishing",
      audioLeadSeconds: 0,
      audioTailSeconds: 0,
      fade: false,
      screenFlipBlocked: false,
    },
    {
      shotId: "presentation",
      sceneId: "presentation",
      narration: "Rasta is already beside CHEFF and holds the buds. This is the existing two-shot, not a generated walk.",
      footage: "existing-motion",
      existingAssetId: "nl-motion-garden-discovery",
      speakerId: "rasta",
      spokenAudio: "Kijk brother, alles zelf gekweekt! Helemaal biologisch. Kan dit ook op HomeCheff?",
      visibleText: "Kijk brother, alles zelf gekweekt! Helemaal biologisch. Kan dit ook op HomeCheff?",
      transitionIn: "hard-cut",
      audioLeadSeconds: 0,
      audioTailSeconds: 0,
      fade: false,
      screenFlipBlocked: false,
    },
    {
      shotId: "misunderstanding",
      sceneId: "misunderstanding",
      narration: "CHEFF answers in the same garden.",
      footage: "existing-voice",
      existingAssetId: "nl-lipsync-cheff-misunderstanding",
      speakerId: "cheff",
      spokenAudio: "Mon dieu! Rasta, niet dát soort planten!",
      visibleText: "Mon dieu! Rasta, niet dát soort planten!",
      transitionIn: "j-cut",
      audioLeadSeconds: 0.25,
      audioTailSeconds: 0,
      fade: false,
      screenFlipBlocked: false,
    },
    {
      shotId: "question",
      sceneId: "question",
      narration: "Rasta's approved Donovan Wilson line. CHEFF does not speak.",
      footage: "existing-voice",
      existingAssetId: "nl-lipsync-rasta-grown",
      speakerId: "rasta",
      spokenAudio: "Maar brother, het heet toch GROWN?",
      visibleText: "Maar brother, het heet toch GROWN?",
      transitionIn: "j-cut",
      audioLeadSeconds: 0.25,
      audioTailSeconds: 0,
      fade: false,
      screenFlipBlocked: false,
    },
    {
      shotId: "punchline",
      sceneId: "punchline",
      narration: "CHEFF's approved Victor line on the existing close-up. The pause is inside that recording.",
      footage: "existing-motion",
      existingAssetId: "nl-lipsync-cheff-punchline",
      speakerId: "cheff",
      spokenAudio: "GROWN, mon ami. Niet blown!",
      visibleText: "GROWN, mon ami. Niet blowen!",
      transitionIn: "j-cut",
      audioLeadSeconds: 0.25,
      audioTailSeconds: 0,
      fade: false,
      screenFlipBlocked: false,
    },
    {
      shotId: "reveal",
      sceneId: "reveal",
      narration: "The line exists. A camera move onto the vegetables was not generated.",
      footage: "existing-voice",
      existingAssetId: "nl-lipsync-cheff-reveal",
      speakerId: "cheff",
      spokenAudio: "Die tomaten, paprika's en pepers mogen er wél op!",
      visibleText: "Die tomaten, paprika's en pepers mogen er wél op!",
      transitionIn: "hard-cut",
      audioLeadSeconds: 0,
      audioTailSeconds: 0,
      fade: false,
      screenFlipBlocked: false,
    },
    {
      shotId: "vegetable-insert",
      sceneId: "reveal",
      narration: "The camera following CHEFF's hand to the vegetables was not generated.",
      footage: "missing",
      existingAssetId: null,
      speakerId: null,
      spokenAudio: null,
      visibleText: null,
      transitionIn: "match-on-action",
      audioLeadSeconds: 0,
      audioTailSeconds: 0,
      fade: false,
      screenFlipBlocked: false,
    },
    {
      shotId: "picking",
      sceneId: "picking",
      narration: "Rasta puts the buds aside and picks vegetables. That action is not in the paid clips.",
      footage: "missing",
      existingAssetId: null,
      speakerId: null,
      spokenAudio: null,
      visibleText: null,
      transitionIn: "match-on-action",
      audioLeadSeconds: 0,
      audioTailSeconds: 0,
      fade: false,
      screenFlipBlocked: false,
    },
    {
      shotId: "return",
      sceneId: "return",
      narration: "The closing line exists. The walk back is a separate missing shot.",
      footage: "existing-voice",
      existingAssetId: "nl-lipsync-rasta-basket",
      speakerId: "rasta",
      spokenAudio: "Oké brother… tomaatjes dan!",
      visibleText: "Oké brother… tomaatjes dan!",
      transitionIn: "hard-cut",
      audioLeadSeconds: 0,
      audioTailSeconds: 0.2,
      fade: false,
      screenFlipBlocked: false,
    },
    {
      shotId: "return-walk",
      sceneId: "return",
      narration: "Rasta walking back with the basket was not generated.",
      footage: "missing",
      existingAssetId: null,
      speakerId: null,
      spokenAudio: null,
      visibleText: null,
      transitionIn: "hard-cut",
      audioLeadSeconds: 0,
      audioTailSeconds: 0,
      fade: false,
      screenFlipBlocked: false,
    },
    {
      shotId: "end-card",
      sceneId: "end-card",
      narration: "Niet alles wat groeit, mag erop.",
      footage: "existing-still-hold",
      existingAssetId: "end-card",
      speakerId: null,
      spokenAudio: null,
      visibleText: "Niet alles wat groeit, mag erop.",
      transitionIn: "hard-cut",
      audioLeadSeconds: 0,
      audioTailSeconds: 0,
      fade: false,
      screenFlipBlocked: false,
    },
  ];
}

export function comedySceneState(): SceneState {
  return {
    sceneId: "garden-conversation",
    locationId: GARDEN,
    timeOfDay: "day",
    lighting: "sun",
    weather: "unknown",
    characters: [
      {
        characterId: "rasta",
        characterVersion: "longer-dreadlocks",
        screenSide: "left",
        screenSideSource: "observed-frame",
        holding: "cannabis-buds",
        gazeToward: "cheff",
      },
      {
        characterId: "cheff",
        characterVersion: "punchline-isolate-v1",
        screenSide: "right",
        screenSideSource: "observed-frame",
        holding: null,
        gazeToward: "rasta",
      },
    ],
  };
}

export type ContinuityIssue = {
  code: "screen-flip" | "missing-action" | "object-dropped" | "unmotivated-zoom";
  shotId: string;
  detail: string;
};

export function validateContinuityPlan(shots: PlannedShot[], state: SceneState): ContinuityIssue[] {
  const issues: ContinuityIssue[] = [];
  const rasta = state.characters.find((character) => character.characterId === "rasta");
  for (const shot of shots) {
    if (shot.footage === "missing") {
      issues.push({
        code: "missing-action",
        shotId: shot.shotId,
        detail: shot.narration,
      });
    }
    if (shot.screenFlipBlocked) {
      issues.push({
        code: "screen-flip",
        shotId: shot.shotId,
        detail: "Character sides would reverse.",
      });
    }
    if (shot.shotId === "picking" && rasta?.holding === "cannabis-buds") {
      issues.push({
        code: "object-dropped",
        shotId: shot.shotId,
        detail: "The buds are still in Rasta's hands in the last observed frame. Putting them aside has not been filmed.",
      });
    }
  }
  return issues;
}

export type CustomerContinuityAction =
  | "plan-hard-cuts"
  | "camera-follow"
  | "keep-both-in-frame"
  | "listener-rest"
  | "recompose-transition"
  | "replace-voice-only";

export function continuityActionForInstruction(text: string): CustomerContinuityAction | null {
  const value = text.toLowerCase();
  if (value.includes("vloeiend") || value.includes("natuurlijker")) return "recompose-transition";
  if (value.includes("volg") && value.includes("camera")) return "camera-follow";
  if (value.includes("beide") && value.includes("beeld")) return "keep-both-in-frame";
  if (value.includes("luisteraar") || value.includes("zonder mee te praten")) return "listener-rest";
  if (value.includes("vervang alleen de stem") || value.includes("behoud de beweging")) return "replace-voice-only";
  return null;
}

export type RerenderScope = "subtitles" | "voice" | "object" | "transition" | "full";

export function rerenderScope(change: RerenderScope): { preserve: string[]; rerun: string[] } {
  if (change === "subtitles") {
    return { preserve: ["motion", "voice", "facial"], rerun: ["subtitle-overlay"] };
  }
  if (change === "voice") {
    return { preserve: ["motion", "mouth-assets"], rerun: ["voice", "viseme-timing"] };
  }
  if (change === "object") {
    return { preserve: ["unrelated-shots"], rerun: ["object-continuity"] };
  }
  if (change === "transition") {
    return { preserve: ["source-clips"], rerun: ["local-compose"] };
  }
  return { preserve: [], rerun: ["full-production"] };
}

/** Missing filmed actions, priced on the existing 5-second turbo row. Not a new tariff. */
export function missingComedyMotionHc(): { clips: number; hcEach: number; totalHc: number } {
  const clips = comedyContinuityPlan().filter((shot) => shot.footage === "missing").length;
  const hcEach = STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo;
  return { clips, hcEach, totalHc: clips * hcEach };
}

export function currentMontageIsConcat(): boolean {
  return COMEDY_PICTURE_ORDER.every((shot) => shot.role === "motion" || shot.role === "lipsync");
}

export const VIDU_CAPABILITY_RECORD = [
  {
    name: "image-to-video",
    endpoint: "POST /ent/v2/img2video",
    implemented: false,
    accountGenerationTested: false,
  },
  {
    name: "reference-to-video",
    endpoint: "POST /ent/v2/reference2video",
    implemented: false,
    accountGenerationTested: false,
  },
  {
    name: "start-end-frame",
    endpoint: "POST /ent/v2/start-end2video",
    implemented: true,
    accountGenerationTested: false,
  },
  {
    name: "multiframe",
    endpoint: "POST /ent/v2/multiframe",
    implemented: true,
    accountGenerationTested: false,
  },
  {
    name: "video-extension",
    endpoint: "POST /ent/v2/extend",
    implemented: false,
    accountGenerationTested: false,
  },
] as const;
