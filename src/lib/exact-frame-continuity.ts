/**
 * Exact frame continuity — shared keyframe between segments = continuation, not restart.
 */

export const EXACT_FRAME_CONTINUITY_THRESHOLD = 0.995;
export const EXPOSURE_MISMATCH_FORCE_NORMALIZE = 0.08;

export type FrameContinuityMode = "continuation" | "normal";

export type KeyframePairInput = {
  endImageId: string;
  startImageId: string;
  endPreviewUrl?: string | null;
  startPreviewUrl?: string | null;
};

export type KeyframePairScore = {
  similarity: number;
  mode: FrameContinuityMode;
  reason: string;
  phashSimilarity?: number;
  ssimScore?: number;
  exposureDelta?: number;
  luminanceEnd?: number;
  luminanceStart?: number;
};

export type SegmentJoinMode =
  | "direct_micro_stitch"
  | "optical_micro_blend"
  | "soft_continuation"
  | "normal_capcut_smooth";

export type SegmentJoinPlan = {
  segmentA: number;
  segmentB: number;
  similarity: number;
  mode: FrameContinuityMode;
  joinMode: SegmentJoinMode;
  mergeDissolveRatio: number;
  transitionSec: number;
  mergeType: string;
  reason: string;
  exposureDelta?: number;
  applyExposureCorrection?: boolean;
};

/** Quick identity check (no pixels). */
export function scoreKeyframePairQuick(input: KeyframePairInput): KeyframePairScore {
  if (input.endImageId === input.startImageId) {
    return {
      similarity: 1,
      mode: "continuation",
      reason: "same_image_id",
    };
  }
  const endUrl = input.endPreviewUrl?.trim() ?? "";
  const startUrl = input.startPreviewUrl?.trim() ?? "";
  if (endUrl && startUrl && endUrl === startUrl) {
    return {
      similarity: 1,
      mode: "continuation",
      reason: "same_preview_url",
    };
  }
  return {
    similarity: 0,
    mode: "normal",
    reason: "different_keyframes_pending_pixels",
  };
}

export function combinePixelSimilarity(phashSimilarity: number, ssimScore: number): number {
  const p = Math.max(0, Math.min(1, phashSimilarity));
  const s = Math.max(0, Math.min(1, ssimScore));
  return p * 0.55 + s * 0.45;
}

export function resolveFrameContinuityMode(similarity: number): FrameContinuityMode {
  return similarity >= EXACT_FRAME_CONTINUITY_THRESHOLD ? "continuation" : "normal";
}

export function resolveSegmentJoinMode(similarity: number): SegmentJoinMode {
  if (similarity >= 0.998) {
    return "direct_micro_stitch";
  }
  if (similarity >= 0.995) {
    return "optical_micro_blend";
  }
  if (similarity >= 0.99) {
    return "soft_continuation";
  }
  return "normal_capcut_smooth";
}

export function resolveMergeDissolveRatio(similarity: number): number {
  const mode = resolveSegmentJoinMode(similarity);
  switch (mode) {
    case "direct_micro_stitch":
      return 0.02;
    case "optical_micro_blend":
      return 0.08;
    case "soft_continuation":
      return 0.2;
    default:
      return 0.4;
  }
}

export function resolveMergeTypeLabel(similarity: number): string {
  return resolveSegmentJoinMode(similarity);
}

/** Per-join transition duration — near-zero xfade for identical keyframes. */
export function transitionSecondsForJoinMode(
  baseTransitionSec: number,
  joinMode: SegmentJoinMode,
  fps = 30
): number {
  switch (joinMode) {
    case "direct_micro_stitch":
      return 1 / fps;
    case "optical_micro_blend":
      return Math.max(2 / fps, baseTransitionSec * 0.1);
    case "soft_continuation":
      return Math.max(3 / fps, baseTransitionSec * 0.3);
    default:
      return baseTransitionSec;
  }
}

/** Scale capcut_smooth (or base) transition duration by similarity — lower dissolve when frames match. */
export function transitionSecondsForSimilarity(
  baseTransitionSec: number,
  similarity: number,
  fps = 30
): number {
  return transitionSecondsForJoinMode(
    baseTransitionSec,
    resolveSegmentJoinMode(similarity),
    fps
  );
}

export type CastPresence = {
  characterId: string;
  present: boolean;
  /** Coarse frame region. Absent when the character is off-screen or unmeasured. */
  region?: "left" | "center" | "right";
  /** Same id across shots is the same instance. A new id is a deliberate second instance. */
  instanceId?: string;
  visibility?: "visible" | "off_camera" | "occluded" | "unknown";
};

export type HeldObjectState = {
  objectId: string;
  holderId: string | null;
  visibility: "visible" | "off_camera" | "unknown";
  /** full is only valid after a collect action or an explicit time jump. */
  condition?: "empty" | "full" | "unknown";
};

/** A planned move from the existing director text. It does not invent a coordinate. */
export type PlannedCastMotion = "walk" | "turn" | "camera" | "occlusion" | "intentional_reposition";

export type CastContinuityJoin = {
  before: CastPresence[];
  after: CastPresence[];
  intentionalCloneIds?: string[];
  /** Same character is listed on both sides, but at least one side has no measured region. */
  unmeasuredCharacterIds?: string[];
  plannedMotion?: PlannedCastMotion | null;
  expectedCharacterCount?: number | null;
  positionConfidence?: "known" | "unknown";
  screenDirection?: string | null;
  movementDirection?: string | null;
  entry?: string | null;
  exit?: string | null;
  occlusion?: string | null;
  cameraDirection?: string | null;
  heldBefore?: HeldObjectState[];
  heldAfter?: HeldObjectState[];
};

export type CastJoinAssessment = {
  blocked: boolean;
  transition: "continuous_motion" | "straight_cut";
  reason:
    | "hold"
    | "entry_exit"
    | "planned_motion"
    | "intentional_clone"
    | "no_shared_character"
    | "unexplained_reposition"
    | "unknown_position";
};

/** A region is usable only when a detector or a reviewed frame supplied it. */
export type CastPositionSource = "observed_frame" | "vision_box";

export type ObservedCastMember = {
  characterId: string;
  present?: boolean;
  centerX?: number | null;
  region?: CastPresence["region"] | null;
  confidence?: number | null;
  source?: CastPositionSource | null;
};

export const CAST_POSITION_MIN_CONFIDENCE = 0.5;

export function regionFromCenterX(centerX: number): CastPresence["region"] | null {
  if (!Number.isFinite(centerX) || centerX < 0 || centerX > 1) return null;
  if (centerX < 1 / 3) return "left";
  if (centerX < 2 / 3) return "center";
  return "right";
}

/**
 * Index-based composition slots are not observations.
 * Missing coordinates stay unknown instead of becoming left, center, or right.
 */
export function castPresenceFromObservation(member: ObservedCastMember): CastPresence | null {
  const characterId = member.characterId.trim();
  if (!characterId) return null;
  if (member.present === false) return { characterId, present: false };
  if (member.source !== "observed_frame" && member.source !== "vision_box") return null;
  if (typeof member.confidence !== "number" || member.confidence < CAST_POSITION_MIN_CONFIDENCE) {
    return null;
  }
  const region =
    member.region ??
    (typeof member.centerX === "number" ? regionFromCenterX(member.centerX) : null);
  if (!region) return null;
  return { characterId, present: true, region };
}

function presentIds(slots: CastPresence[]): string[] {
  return slots.filter((slot) => slot.present).map((slot) => slot.characterId);
}

function movementFromRegions(before: CastPresence[], after: CastPresence[]): string | null {
  const afterById = new Map(after.map((slot) => [slot.characterId, slot]));
  const moves = before.flatMap((slot) => {
    const next = afterById.get(slot.characterId);
    if (!slot.present || !slot.region || !next?.present || !next.region || next.region === slot.region) {
      return [];
    }
    return [`${slot.characterId}:${slot.region}->${next.region}`];
  });
  return moves.length > 0 ? moves.join("; ") : null;
}

export type CastContinuityScene = {
  members: ObservedCastMember[];
  /** Existing scene action or camera text. Used only to recognise a planned move. */
  directionText?: string;
};

const PLANNED_MOTIONS = new Set<PlannedCastMotion>([
  "walk",
  "turn",
  "camera",
  "occlusion",
  "intentional_reposition",
]);

export function movementIntentFromDirection(text: string): PlannedCastMotion | null {
  const value = text.toLowerCase();
  if (/occlud|behind|hidden|verborgen|gedeeltelijk/.test(value)) return "occlusion";
  // A body action stays a body action when the sentence also mentions the camera.
  if (/walk|stroll|\bloop\b|wandel|lopen|opstaan|stand up|pluk|pick/.test(value)) return "walk";
  if (/\bturn\b|draai/.test(value)) return "turn";
  if (/camera|pan\b|dolly|tracking|close-up|close up|over-the-shoulder|shot\/reverse|push in|inzoom/.test(value)) {
    return "camera";
  }
  return null;
}

function sceneInput(scene: ObservedCastMember[] | CastContinuityScene | undefined): CastContinuityScene {
  if (!scene) return { members: [] };
  if (Array.isArray(scene)) return { members: scene };
  return { members: scene.members ?? [], directionText: scene.directionText };
}

function splitObservations(members: ObservedCastMember[]): {
  measured: CastPresence[];
  unmeasuredIds: string[];
} {
  const measured: CastPresence[] = [];
  const unmeasuredIds: string[] = [];
  for (const member of members) {
    const characterId = member.characterId.trim();
    if (!characterId) continue;
    const presence = castPresenceFromObservation(member);
    if (presence?.present && presence.region) {
      measured.push(presence);
      continue;
    }
    if (presence && !presence.present) {
      measured.push(presence);
      continue;
    }
    unmeasuredIds.push(characterId);
  }
  return { measured, unmeasuredIds };
}

export function buildCastContinuityJoins(
  scenes: Array<ObservedCastMember[] | CastContinuityScene>
): Array<CastContinuityJoin | null> {
  const joins: Array<CastContinuityJoin | null> = [];
  for (let index = 0; index < scenes.length - 1; index += 1) {
    const beforeScene = sceneInput(scenes[index]);
    const afterScene = sceneInput(scenes[index + 1]);
    const beforeSplit = splitObservations(beforeScene.members);
    const afterSplit = splitObservations(afterScene.members);
    const before = beforeSplit.measured;
    const after = afterSplit.measured;
    const beforeListed = new Set([
      ...before.filter((slot) => slot.present).map((slot) => slot.characterId),
      ...beforeSplit.unmeasuredIds,
    ]);
    const afterListed = new Set([
      ...after.filter((slot) => slot.present).map((slot) => slot.characterId),
      ...afterSplit.unmeasuredIds,
    ]);
    const shared = [...beforeListed].filter((id) => afterListed.has(id));
    const unmeasuredCharacterIds = shared.filter((id) => {
      const start = before.find((slot) => slot.characterId === id);
      const end = after.find((slot) => slot.characterId === id);
      return !start?.region || !end?.region;
    });
    const positioned = shared.length > 0 && unmeasuredCharacterIds.length === 0;
    const beforeIds = new Set(presentIds(before));
    const afterIds = new Set(presentIds(after));
    const entry = [...afterIds].filter((id) => !beforeListed.has(id));
    const exit = [...beforeIds].filter((id) => !afterListed.has(id));
    const plannedMotion = movementIntentFromDirection(
      `${beforeScene.directionText ?? ""} ${afterScene.directionText ?? ""}`
    );
    joins.push({
      before,
      after,
      unmeasuredCharacterIds,
      plannedMotion,
      expectedCharacterCount: shared.length > 0 ? shared.length : null,
      positionConfidence: positioned ? "known" : "unknown",
      screenDirection: null,
      movementDirection: movementFromRegions(before, after),
      entry: entry.length > 0 ? entry.join(",") : null,
      exit: exit.length > 0 ? exit.join(",") : null,
      occlusion: plannedMotion === "occlusion" ? shared.join(",") || null : null,
      cameraDirection: plannedMotion === "camera" ? "planned" : null,
    });
  }
  return joins;
}

function regionChanged(join: CastContinuityJoin, characterId: string): boolean {
  const before = join.before.find((slot) => slot.characterId === characterId);
  const after = join.after.find((slot) => slot.characterId === characterId);
  return Boolean(
    before?.present &&
      before.region &&
      after?.present &&
      after.region &&
      after.region !== before.region
  );
}

export function assessCastJoin(join: CastContinuityJoin): CastJoinAssessment {
  const clones = new Set(join.intentionalCloneIds ?? []);
  const unmeasured = (join.unmeasuredCharacterIds ?? []).filter((id) => !clones.has(id));
  if (unmeasured.length > 0) {
    return { blocked: true, transition: "straight_cut", reason: "unknown_position" };
  }
  const movedIds = [
    ...new Set([...join.before, ...join.after].map((slot) => slot.characterId)),
  ].filter((id) => regionChanged(join, id));
  const unexplained = movedIds.filter((id) => !clones.has(id));
  if (unexplained.length > 0 && join.plannedMotion && PLANNED_MOTIONS.has(join.plannedMotion)) {
    return { blocked: false, transition: "continuous_motion", reason: "planned_motion" };
  }
  if (unexplained.length > 0) {
    return { blocked: true, transition: "straight_cut", reason: "unexplained_reposition" };
  }
  if (movedIds.length > 0) {
    return { blocked: false, transition: "continuous_motion", reason: "intentional_clone" };
  }
  const beforeIds = new Set(presentIds(join.before));
  const afterIds = new Set(presentIds(join.after));
  const shared = [...beforeIds].filter((id) => afterIds.has(id));
  if (shared.length === 0 && (beforeIds.size > 0 || afterIds.size > 0)) {
    return { blocked: false, transition: "continuous_motion", reason: "entry_exit" };
  }
  if (shared.length === 0) {
    return { blocked: false, transition: "continuous_motion", reason: "no_shared_character" };
  }
  return { blocked: false, transition: "continuous_motion", reason: "hold" };
}

const OBJECT_CHANGE = /neer|aside|wegleg|put down|oprap|oppak|pick|pluk|pak |verzamel|collect/;

/**
 * An object may change holder only when the action says so.
 * Off-camera is not the same as gone. A full basket needs a collect action.
 */
export function assessObjectContinuity(input: {
  before: HeldObjectState[];
  after: HeldObjectState[];
  actionText: string;
}): { ok: boolean; code: "unchanged" | "action_changed" | "silent_transform" | "filled_early" | "off_camera" } {
  const action = OBJECT_CHANGE.test(input.actionText.toLowerCase());
  for (const next of input.after) {
    const prev = input.before.find((row) => row.objectId === next.objectId);
    if (next.condition === "full" && !action && prev?.condition !== "full") {
      return { ok: false, code: "filled_early" };
    }
    if (!prev) continue;
    if (prev.holderId !== next.holderId && !action) {
      return { ok: false, code: "silent_transform" };
    }
    if (next.visibility === "off_camera") {
      return { ok: true, code: "off_camera" };
    }
  }
  const beforeIds = new Set(input.before.map((row) => row.objectId));
  const replaced = input.after.some((row) => !beforeIds.has(row.objectId));
  if (replaced && input.before.length > 0 && !action) {
    return { ok: false, code: "silent_transform" };
  }
  if (action) return { ok: true, code: "action_changed" };
  return { ok: true, code: "unchanged" };
}

/** Occlusion and off-camera keep the instance. A clone request is the only second instance. */
export function expectedInstances(input: {
  characterId: string;
  present: boolean;
  visibility?: CastPresence["visibility"];
  intentionalClone?: boolean;
}): { count: number; sameInstance: boolean } {
  if (input.intentionalClone) return { count: 2, sameInstance: false };
  if (!input.present && input.visibility !== "occluded" && input.visibility !== "off_camera") {
    return { count: 0, sameInstance: false };
  }
  return { count: 1, sameInstance: true };
}

export function interpolationBlockedByCast(
  joins: Array<CastContinuityJoin | null>
): number[] {
  return joins.flatMap((join, index) => (join && assessCastJoin(join).blocked ? [index] : []));
}

/**
 * A generative blend duplicates a character when the same id is visible on
 * both sides in different regions, and that move was not requested as a clone.
 * An exit, an entry, or a same-region hold is not a duplicate.
 */
export function sameCharacterWouldDuplicate(input: {
  before: CastPresence[];
  after: CastPresence[];
  intentionalCloneIds?: string[];
}): boolean {
  const clones = new Set(input.intentionalCloneIds ?? []);
  const afterById = new Map(input.after.map((slot) => [slot.characterId, slot]));
  for (const before of input.before) {
    if (!before.present || !before.region || clones.has(before.characterId)) continue;
    const after = afterById.get(before.characterId);
    if (!after?.present || !after.region) continue;
    if (after.region !== before.region) return true;
  }
  return false;
}

const REGIONS = new Set(["left", "center", "right"]);

function isRegion(value: unknown): value is CastPresence["region"] {
  return typeof value === "string" && REGIONS.has(value);
}

/** Reads optional per-join cast positions stored on the project handoff. */
export function readCastContinuityFromHandoff(
  handoff: unknown
): Array<CastContinuityJoin | null> {
  if (!handoff || typeof handoff !== "object" || Array.isArray(handoff)) return [];
  const raw = (handoff as Record<string, unknown>).castContinuityJoins;
  if (!Array.isArray(raw)) return [];
  return raw.map((join) => {
    if (!join || typeof join !== "object" || Array.isArray(join)) return null;
    const record = join as Record<string, unknown>;
    const parse = (value: unknown): CastPresence[] => {
      if (!Array.isArray(value)) return [];
      return value.flatMap((slot) => {
        if (!slot || typeof slot !== "object") return [];
        const row = slot as Record<string, unknown>;
        const characterId = typeof row.characterId === "string" ? row.characterId.trim() : "";
        if (!characterId) return [];
        return [{
          characterId,
          present: row.present !== false,
          region: isRegion(row.region) ? row.region : undefined,
        }];
      });
    };
    const clones = Array.isArray(record.intentionalCloneIds)
      ? record.intentionalCloneIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : undefined;
    const textOrNull = (value: unknown): string | null =>
      typeof value === "string" && value.trim() ? value.trim() : null;
    return {
      before: parse(record.before),
      after: parse(record.after),
      intentionalCloneIds: clones,
      expectedCharacterCount:
        typeof record.expectedCharacterCount === "number" ? record.expectedCharacterCount : null,
      positionConfidence: record.positionConfidence === "known" ? "known" : "unknown",
      unmeasuredCharacterIds: Array.isArray(record.unmeasuredCharacterIds)
        ? record.unmeasuredCharacterIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
        : [],
      plannedMotion:
        typeof record.plannedMotion === "string" && PLANNED_MOTIONS.has(record.plannedMotion as PlannedCastMotion)
          ? (record.plannedMotion as PlannedCastMotion)
          : null,
      screenDirection: textOrNull(record.screenDirection),
      movementDirection: textOrNull(record.movementDirection),
      entry: textOrNull(record.entry),
      exit: textOrNull(record.exit),
      occlusion: textOrNull(record.occlusion),
      cameraDirection: textOrNull(record.cameraDirection),
    };
  });
}

export type ObservedCastFrame = {
  timeSeconds: number;
  cast: CastPresence[];
  duplicateCharacterIds?: string[];
};

/**
 * A free recovery cut removes the window where the same character is visible twice.
 * The cut starts at the last clean frame before the defect and ends at the first clean frame after it.
 */
export function planObservedDuplicateCut(frames: ObservedCastFrame[]): {
  cutStartSeconds: number;
  cutEndSeconds: number;
  characterIds: string[];
} | null {
  const ordered = [...frames].sort((a, b) => a.timeSeconds - b.timeSeconds);
  const bad = ordered.filter((frame) => (frame.duplicateCharacterIds?.length ?? 0) > 0);
  if (bad.length === 0) return null;
  const firstBad = bad[0]!.timeSeconds;
  const lastBad = bad[bad.length - 1]!.timeSeconds;
  const before = ordered.filter((frame) => frame.timeSeconds < firstBad);
  const after = ordered.filter((frame) => frame.timeSeconds > lastBad);
  const cutStartSeconds = before.length > 0 ? before[before.length - 1]!.timeSeconds : firstBad;
  const cutEndSeconds = after.length > 0 ? after[0]!.timeSeconds : lastBad;
  if (cutEndSeconds <= cutStartSeconds) return null;
  const characterIds = [...new Set(bad.flatMap((frame) => frame.duplicateCharacterIds ?? []))];
  return { cutStartSeconds, cutEndSeconds, characterIds };
}

export function chooseContinuityTransition(input: {
  before: CastPresence[];
  after: CastPresence[];
  intentionalCloneIds?: string[];
  unmeasuredCharacterIds?: string[];
  plannedMotion?: PlannedCastMotion | null;
}): "straight_cut" | "continuous_motion" {
  return assessCastJoin(input).transition;
}

export function buildSegmentJoinPlan(params: {
  segmentA: number;
  segmentB: number;
  score: KeyframePairScore;
  baseTransitionSec: number;
  fps?: number;
  castContinuity?: {
    before: CastPresence[];
    after: CastPresence[];
    intentionalCloneIds?: string[];
  };
}): SegmentJoinPlan {
  const { segmentA, segmentB, score, baseTransitionSec, fps = 30 } = params;
  const similarity = Math.max(0, Math.min(1, score.similarity));
  const mode = resolveFrameContinuityMode(similarity);
  const joinMode = resolveSegmentJoinMode(similarity);
  const mergeDissolveRatio = resolveMergeDissolveRatio(similarity);
  const transitionSec = transitionSecondsForJoinMode(baseTransitionSec, joinMode, fps);
  const exposureDelta = score.exposureDelta;
  const repositioned = params.castContinuity
    ? assessCastJoin(params.castContinuity).blocked
    : false;
  if (repositioned) {
    return {
      segmentA,
      segmentB,
      similarity,
      mode,
      joinMode: "direct_micro_stitch",
      mergeDissolveRatio: 0,
      transitionSec: 1 / fps,
      mergeType: "straight_cut",
      reason: "same_character_repositioned",
      exposureDelta,
      applyExposureCorrection: false,
    };
  }
  return {
    segmentA,
    segmentB,
    similarity,
    mode,
    joinMode,
    mergeDissolveRatio,
    transitionSec,
    mergeType: resolveMergeTypeLabel(similarity),
    reason: score.reason,
    exposureDelta,
    applyExposureCorrection: shouldApplyJoinExposureCorrection(score),
  };
}

export function shouldApplyJoinExposureCorrection(score: KeyframePairScore): boolean {
  if (
    typeof score.luminanceEnd === "number" &&
    typeof score.luminanceStart === "number" &&
    Number.isFinite(score.luminanceEnd) &&
    Number.isFinite(score.luminanceStart)
  ) {
    const delta = Math.abs(score.luminanceEnd - score.luminanceStart);
    return delta >= 0.03 || shouldForceExposureNormalize(delta);
  }
  return (
    typeof score.exposureDelta === "number" &&
    Number.isFinite(score.exposureDelta) &&
    (score.exposureDelta >= 0.03 || shouldForceExposureNormalize(score.exposureDelta))
  );
}

/** Compact Vidu line (priority 1/2) — only when continuation mode. */
export const EXACT_FRAME_CONTINUATION_PROMPT_LINE =
  "EXACT FRAME CONTINUATION: Continue existing motion, lighting, atmosphere, and camera momentum from the previous scene — do not reset or restart the world; keep the same flow, speed, energy, and direction.";

export function buildExactFrameContinuationPromptLine(mode: FrameContinuityMode): string {
  return mode === "continuation" ? EXACT_FRAME_CONTINUATION_PROMPT_LINE : "";
}

export function shouldForceExposureNormalize(exposureDelta: number | undefined): boolean {
  return (
    typeof exposureDelta === "number" &&
    Number.isFinite(exposureDelta) &&
    exposureDelta > EXPOSURE_MISMATCH_FORCE_NORMALIZE
  );
}
