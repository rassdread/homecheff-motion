/**
 * Chooses an existing Motion engine. It does not call a provider.
 * A body action is never sent as a camera push-in on one repeated frame.
 */

import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";

export type MotionEngineId = "start_end" | "multiframe" | "img2video" | "reuse_edit" | "blocked_missing_assets";

export type MotionRequestKind = "camera" | "character" | "continuous" | "multiframe" | "existing_edit";

const STILL_HC = STUDIO_NL_HC_ACTION_TARGETS.image_generation;
const MOTION_HC = STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo;

const CHARACTER_ACTION =
  /walk|stroll|\bloop\b|wandel|lopen|opstaan|stand up|gaat zitten|sit down|pluk|pick|verzamel|wijst|point|draag|carry|gebaar|gesture|oprapen|oppak/;

const CAMERA_ONLY =
  /push in|pull out|inzoom|uitzoom|\bpan\b|camera (?:volgt|reposition|move)|establishing/;

export type MotionRoute = {
  engine: MotionEngineId;
  kind: MotionRequestKind;
  estimatedHc: number;
  missing: string[];
  /** Paid engines stay planned until a separate confirmation. This assignment does not start them. */
  execute: boolean;
  reason: string;
};

function characterSegments(text: string): number {
  const value = text.toLowerCase();
  let count = 0;
  if (/walk|stroll|\bloop\b|wandel|lopen|opstaan|stand up/.test(value)) count += 1;
  if (/pluk|pick|verzamel|collect/.test(value)) count += 1;
  if (/wijst|point|gebaar|gesture/.test(value)) count += 1;
  return Math.max(1, count);
}

export function selectMotionEngine(input: {
  requestText: string;
  startImageUrl?: string | null;
  endImageUrl?: string | null;
  frameCount?: number;
  existingMediaOnly?: boolean;
  /** Semantic roles of uploaded images. Identity plus a place is not a start/end pair. */
  imageRoles?: string[] | null;
}): MotionRoute {
  const text = input.requestText.toLowerCase();
  if (input.existingMediaOnly) {
    return {
      engine: "reuse_edit",
      kind: "existing_edit",
      estimatedHc: 0,
      missing: [],
      execute: true,
      reason: "Existing media. No provider generation.",
    };
  }
  const frames = input.frameCount ?? 0;
  if (frames >= 3) {
    return {
      engine: "multiframe",
      kind: "multiframe",
      estimatedHc: MOTION_HC,
      missing: [],
      execute: false,
      reason: "Several approved frames use the existing multiframe job.",
    };
  }
  const roles = (input.imageRoles ?? []).map((role) => role.toLowerCase());
  const hasIdentity = roles.some((role) => /identity|person|character/.test(role));
  const hasPlaceOrProduct = roles.some((role) => /location|environment|background|stadium|product/.test(role));
  const explicitFrames = roles.some((role) => role === "start" || role === "end" || role === "start_frame" || role === "end_frame");
  if (hasIdentity && hasPlaceOrProduct && !explicitFrames) {
    return {
      engine: "blocked_missing_assets",
      kind: "character",
      estimatedHc: 0,
      missing: ["unsupported-reference-combination"],
      execute: false,
      reason:
        "An identity reference and a place or product are not start and end frames. reference2video is not available, so this combination is not sent as a transformation.",
    };
  }
  const character = CHARACTER_ACTION.test(text);
  const camera = CAMERA_ONLY.test(text) || /\bcamera\b/.test(text);
  const start = input.startImageUrl?.trim() || "";
  const end = input.endImageUrl?.trim() || "";
  const distinctEnds = Boolean(start) && Boolean(end) && start !== end;

  if (character) {
    if (!distinctEnds) {
      const segments = characterSegments(text);
      const stills = segments + 1;
      const missing = ["approved-start-frame"];
      if (segments > 1) missing.push("approved-intermediate-frame");
      missing.push("approved-end-frame");
      return {
        engine: "blocked_missing_assets",
        kind: "character",
        estimatedHc: stills * STILL_HC + segments * MOTION_HC,
        missing,
        execute: false,
        reason:
          segments > 1
            ? "Consecutive actions share the frame between them. Each still is counted once, then each action uses start-end."
            : "Character movement needs two different approved frames. The same frame is not sent as a push-in.",
      };
    }
    return {
      engine: "start_end",
      kind: "continuous",
      estimatedHc: MOTION_HC,
      missing: [],
      execute: false,
      reason: "Approved start and end frames use the existing start-end job.",
    };
  }

  if (camera && !character) {
    return {
      engine: "start_end",
      kind: "camera",
      estimatedHc: MOTION_HC,
      missing: start ? [] : ["approved-start-frame"],
      execute: false,
      reason: "Camera movement uses start-end. It is not a substitute for walking.",
    };
  }

  if (start && !end) {
    return {
      engine: "img2video",
      kind: "character",
      estimatedHc: MOTION_HC,
      missing: [],
      execute: false,
      reason: "One approved plate uses the existing single-image motion call.",
    };
  }

  return {
    engine: "blocked_missing_assets",
    kind: "character",
    estimatedHc: 0,
    missing: ["request"],
    execute: false,
    reason: "No existing engine matches this request yet.",
  };
}

export type CustomerProductionRequest =
  | {
      kind: "existing-j-cut" | "earlier-speech";
      execute: true;
      estimatedHc: 0;
      leadSeconds: number;
      summary: string;
    }
  | {
      kind: "paid-character-motion";
      execute: false;
      estimatedHc: number;
      missing: string[];
      summary: string;
    };

/** A spoken lead such as "0,35 seconden", kept inside the existing wide shot. */
function spokenLeadSeconds(value: string): number | null {
  const match = value.match(/(\d+(?:[.,]\d+)?)\s*second/);
  if (!match?.[1]) return null;
  const seconds = Number(match[1].replace(",", "."));
  if (!Number.isFinite(seconds) || seconds < 0.1 || seconds > 1.5) return null;
  return Math.round(seconds * 100) / 100;
}

/**
 * Ordinary wording, not a fixed sentence.
 * A paid plan is returned for review and is not an execution order.
 */
export function interpretCustomerProductionRequest(text: string): CustomerProductionRequest | null {
  const value = text.toLowerCase();
  const moving = /lopen|walk|pluk|pick|verzamel|opstaan|stand up/.test(value);
  const existing =
    /geen nieuwe|niet generer|do not generate|no new generation|uitsluitend bestaande|only existing/.test(value) ||
    (/bestaande/.test(value) && /beeld|video|montage|geluid|bestanden/.test(value));
  const spoken = spokenLeadSeconds(value);
  if (
    !moving &&
    spoken != null &&
    (existing || /spreken|close-up|close up|montage|punchline|stem/.test(value))
  ) {
    const label = spoken.toFixed(2).replace(".", ",");
    return {
      kind: spoken > 0.25 ? "earlier-speech" : "existing-j-cut",
      execute: true,
      estimatedHc: 0,
      leadSeconds: spoken,
      summary: `Bestaande beelden en stem behouden. De stem begint ${label} seconden voor de close-up. Nieuwe montageversie. Benodigd: 0 HC.`,
    };
  }
  if (!moving && /nog iets eerder|nog eerder|still earlier|even earlier/.test(value)) {
    return {
      kind: "earlier-speech",
      execute: true,
      estimatedHc: 0,
      leadSeconds: 0.6,
      summary: "Bestaande beelden en stem behouden. De stem begint nog eerder. Nieuwe montageversie. Benodigd: 0 HC.",
    };
  }
  const earlier = /eerder beginnen|iets eerder|start earlier|begin earlier/.test(value);
  if (earlier && !moving) {
    return {
      kind: "earlier-speech",
      execute: true,
      estimatedHc: 0,
      leadSeconds: 0.5,
      summary: "Bestaande beelden en stem behouden. De stem begint eerder. Nieuwe montageversie. Benodigd: 0 HC.",
    };
  }
  if (existing && /montage|punchline|close-up|close up|in beeld|terwijl/.test(value)) {
    return {
      kind: "existing-j-cut",
      execute: true,
      estimatedHc: 0,
      leadSeconds: 0.25,
      summary:
        "Bestaande tuinbeelden en bestaande stem hergebruiken. J-cut naar de close-up. Geen nieuwe generatie. Benodigd: 0 HC.",
    };
  }
  if (/lopen|walk|pluk|pick|verzamel|opstaan|stand up/.test(value)) {
    const route = selectMotionEngine({ requestText: text });
    return {
      kind: "paid-character-motion",
      execute: false,
      estimatedHc: route.estimatedHc,
      missing: route.missing,
      summary: `Nieuwe beweging heeft andere start- en eindbeelden nodig. Er wordt niets gegenereerd. Totaal benodigde HC: ${route.estimatedHc}.`,
    };
  }
  return null;
}

export type StudioGenerationMethod =
  | "img2video"
  | "prepare_then_img2video"
  | "start_end"
  | "multiframe"
  | "blocked";

export type StudioGenerationPlan = {
  method: StudioGenerationMethod;
  estimatedHc: number;
  execute: false;
  reason: string;
  /** Documented native route. It is not called. */
  nativeReferenceAvailable: boolean;
};

const IMAGE_HC = STUDIO_NL_HC_ACTION_TARGETS.image_generation;

/**
 * Uses selectMotionEngine. A person plus a place is prepared first.
 * It is not sent as a start frame and an end frame. reference2video stays off.
 */
export function routeStudioGeneration(input: {
  requestText: string;
  characterCount?: number;
  hasLocation?: boolean;
  hasProduct?: boolean;
  hasPreparedPlate?: boolean;
  startFrame?: string | null;
  endFrame?: string | null;
  frameCount?: number;
}): StudioGenerationPlan {
  const characters = input.characterCount ?? 0;
  const engine = selectMotionEngine({
    requestText: input.requestText,
    startImageUrl: input.startFrame,
    endImageUrl: input.endFrame,
    frameCount: input.frameCount,
    imageRoles:
      input.startFrame && input.endFrame
        ? ["start_frame", "end_frame"]
        : [
            ...(characters > 0 ? ["character"] : []),
            ...(input.hasLocation ? ["location"] : []),
            ...(input.hasProduct ? ["product"] : []),
          ],
  });
  if (engine.engine === "multiframe") {
    return {
      method: "multiframe",
      estimatedHc: engine.estimatedHc,
      execute: false,
      reason: engine.reason,
      nativeReferenceAvailable: false,
    };
  }
  if (engine.engine === "start_end" && engine.kind === "continuous") {
    return {
      method: "start_end",
      estimatedHc: engine.estimatedHc,
      execute: false,
      reason: engine.reason,
      nativeReferenceAvailable: false,
    };
  }
  if ((characters >= 2) || input.hasLocation || input.hasProduct) {
    if (input.hasPreparedPlate) {
      return {
        method: "img2video",
        estimatedHc: MOTION_HC,
        execute: false,
        reason: "An approved plate already exists. Motion uses that one image. A new scene is not generated.",
        nativeReferenceAvailable: true,
      };
    }
    return {
      method: "prepare_then_img2video",
      estimatedHc: IMAGE_HC + MOTION_HC,
      execute: false,
      reason: "Identity and a place or a second character are prepared into one plate. reference2video is documented and not called.",
      nativeReferenceAvailable: true,
    };
  }
  if (input.hasPreparedPlate || input.startFrame) {
    return {
      method: "img2video",
      estimatedHc: MOTION_HC,
      execute: false,
      reason: "One photograph uses image-to-video. No new portrait is generated.",
      nativeReferenceAvailable: false,
    };
  }
  return {
    method: "blocked",
    estimatedHc: engine.estimatedHc,
    execute: false,
    reason: engine.reason,
    nativeReferenceAvailable: false,
  };
}
