/**
 * Connects the existing Director, speech roles, continuity joins, and audio clock
 * into one execution record the motion job can read.
 * No new creative engine and no provider call.
 */

import {
  assessCastJoin,
  buildCastContinuityJoins,
  type CastContinuityJoin,
  type PlannedCastMotion,
} from "@/lib/exact-frame-continuity";
import { buildSceneTimelineSegments } from "@/lib/studio-audio-mix-timeline";
import { applyApprovedDialoguePersonality } from "@/lib/studio-approved-character-voices";
import { resolveVoiceModelRoute, type VoiceModelRoute } from "@/lib/studio-voice-model-route";
import { applyVoicePerformance, type VoicePerformanceMark } from "@/lib/studio-voice-performance";
import type { SegmentTransitionType } from "@/lib/segment-transition-types";
import type { SharedTimelineConsumption } from "@/lib/studio-shared-timeline-render";
export type { SharedTimelineConsumption };
import { classifySpeechRole, type SpeechRole } from "@/lib/studio-voice-profiles";
import { selectMotionEngine, type MotionRoute } from "@/lib/studio-motion-route";
import type { MotionHandoffPayload, MotionHandoffScene } from "@/types/motion-handoff-payload";

/**
 * Hedra and SadTalker drive one face. Multi-character dialogue uses a close-up
 * of the speaker instead of lipsync on every visible face.
 */
export const LIPSYNC_PROVIDER_SUPPORTS_MULTIPLE_FACES = false;

export type CinematicTransition =
  | "continuous_motion"
  | "hard_cut"
  | "match_cut"
  | "reaction_shot"
  | "cutaway"
  | "close_up"
  | "shot_reverse"
  | "over_the_shoulder"
  | "camera_move"
  | "crossfade"
  | "generative_interpolation";

export type LipsyncCoverage = "none" | "single_face" | "shot_reverse";

export type LipsyncServiceDecision = {
  send: boolean;
  reason: string;
  providerInput: "single_still_and_audio" | null;
  targetCharacterId: string | null;
};

export type OrchestratorSceneExecution = {
  sceneId: string;
  characterIds: string[];
  speakerCharacterId: string | null;
  speechRole: SpeechRole;
  lipsyncTargetCharacterId: string | null;
  listeningCharacterIds: string[];
  speakingGesture: boolean;
  lipsyncCoverage: LipsyncCoverage;
  lipsyncService: LipsyncServiceDecision;
  emotion: string;
  cameraDirection: string;
  motionPrompt: string;
  dialogueText: string | null;
  narrationText: string | null;
  /** Spoken line without delivery tags. Subtitles use this. */
  voiceRequestText?: string | null;
  voiceRoute?: VoiceModelRoute | null;
  voicePerformance?: VoicePerformanceMark[];
};

export type OrchestratorJoinExecution = {
  fromSceneId: string;
  toSceneId: string;
  transition: CinematicTransition;
  generativeAllowed: boolean;
  reason: string;
  plannedMotion: PlannedCastMotion | null;
  motion?: MotionRoute;
  audioLeadSeconds?: number;
  audioTailSeconds?: number;
};

export type OrchestratorTimelineCue = {
  kind:
    | "video"
    | "dialogue"
    | "narration"
    | "lipsync"
    | "music"
    | "sfx"
    | "ambient"
    | "subtitle"
    | "transition"
    | "end_card";
  sceneId: string | null;
  characterId: string | null;
  startSeconds: number;
  durationSeconds: number;
  label: string;
  /** Existing media. A lipsync result URL is not a new provider request. */
  assetUrl?: string | null;
};

export type OrchestratorExecution = {
  version: 1;
  singleTimeline: true;
  lipsyncProviderSupportsMultipleFaces: boolean;
  scenes: OrchestratorSceneExecution[];
  joins: OrchestratorJoinExecution[];
  timeline: OrchestratorTimelineCue[];
  durationSeconds: number;
};

const EXECUTION_MARKER = "Orchestrator execution:";

export function assignCanonicalSpeaker(input: {
  characterIds: string[];
  voiceCharacterId?: string | null;
  activeSpeakerId?: string | null;
  blockingSpeakerId?: string | null;
  narratorScene?: boolean;
}): string | null {
  if (input.narratorScene) return null;
  const cast = new Set(input.characterIds.map((id) => id.trim()).filter(Boolean));
  for (const candidate of [input.voiceCharacterId, input.activeSpeakerId, input.blockingSpeakerId]) {
    const id = candidate?.trim() ?? "";
    if (id && cast.has(id)) return id;
  }
  return null;
}

export function selectLipsyncTarget(input: {
  speakerCharacterId: string | null;
  visibleCharacterIds: string[];
  narrationMode?: string | null;
  providerSupportsMultipleFaces?: boolean;
}): {
  speechRole: SpeechRole;
  lipsyncTargetCharacterId: string | null;
  listeningCharacterIds: string[];
  speakingGesture: boolean;
  lipsyncCoverage: LipsyncCoverage;
} {
  const visible = input.visibleCharacterIds.map((id) => id.trim()).filter(Boolean);
  const speaker = input.speakerCharacterId?.trim() ?? "";
  const speakerVisible = speaker.length > 0 && visible.includes(speaker);
  const speechRole = classifySpeechRole({
    narrationMode: speaker ? null : input.narrationMode ?? "narrator",
    speakerCharacterId: speaker || null,
    speakerVisible,
  });
  const listeningCharacterIds = visible.filter((id) => id !== speaker);
  if (speechRole !== "on_screen_dialogue") {
    return {
      speechRole,
      lipsyncTargetCharacterId: null,
      listeningCharacterIds,
      speakingGesture: false,
      lipsyncCoverage: "none",
    };
  }
  const multipleFaces = visible.length > 1;
  const multiFaceProvider = input.providerSupportsMultipleFaces === true;
  return {
    speechRole,
    lipsyncTargetCharacterId: speaker,
    listeningCharacterIds,
    speakingGesture: true,
    lipsyncCoverage: multipleFaces && !multiFaceProvider ? "shot_reverse" : "single_face",
  };
}

export function selectCinematicTransition(input: {
  join: CastContinuityJoin | null;
  directionText: string;
}): { transition: CinematicTransition; generativeAllowed: boolean; reason: string } {
  if (!input.join) {
    return { transition: "hard_cut", generativeAllowed: false, reason: "unknown_position" };
  }
  const assessment = assessCastJoin(input.join);
  if (assessment.reason === "unknown_position" || assessment.reason === "unexplained_reposition") {
    return { transition: "hard_cut", generativeAllowed: false, reason: assessment.reason };
  }
  if (assessment.reason === "intentional_clone" || (input.join.intentionalCloneIds?.length ?? 0) > 0) {
    return { transition: "hard_cut", generativeAllowed: false, reason: "intentional_clone" };
  }
  const text = input.directionText.toLowerCase();
  const planned = input.join.plannedMotion ?? null;
  if (planned === "occlusion") {
    return { transition: "cutaway", generativeAllowed: false, reason: "occlusion" };
  }
  if (planned === "camera") {
    if (/shot\/reverse|reverse shot|shot reverse/.test(text)) {
      return { transition: "shot_reverse", generativeAllowed: true, reason: "camera" };
    }
    if (/over-the-shoulder|over the shoulder|\bots\b/.test(text)) {
      return { transition: "over_the_shoulder", generativeAllowed: true, reason: "camera" };
    }
    if (/close-up|close up/.test(text)) {
      return { transition: "close_up", generativeAllowed: true, reason: "camera" };
    }
    return { transition: "camera_move", generativeAllowed: true, reason: "camera" };
  }
  if (planned === "walk" || planned === "turn" || planned === "intentional_reposition") {
    return { transition: "continuous_motion", generativeAllowed: true, reason: "planned_motion" };
  }
  if (assessment.reason === "entry_exit") {
    return { transition: "continuous_motion", generativeAllowed: true, reason: "entry_exit" };
  }
  if (/reaction/.test(text)) {
    return { transition: "reaction_shot", generativeAllowed: false, reason: "reaction" };
  }
  if (/match cut/.test(text)) {
    return { transition: "match_cut", generativeAllowed: false, reason: "match_cut" };
  }
  if (/crossfade|dissolve/.test(text)) {
    return { transition: "crossfade", generativeAllowed: false, reason: "crossfade" };
  }
  if (assessment.blocked) {
    return { transition: "hard_cut", generativeAllowed: false, reason: assessment.reason };
  }
  return { transition: "continuous_motion", generativeAllowed: true, reason: assessment.reason };
}

/**
 * Hedra and SadTalker both take one still plus one audio file.
 * They do not accept an existing video or a face index.
 * A multi-face scene therefore does not become a provider request.
 */
export function decideLipsyncServiceRequest(input: {
  speechRole: SpeechRole;
  lipsyncCoverage: LipsyncCoverage;
  targetCharacterId: string | null;
  speakerStillUrl?: string | null;
  audioUrl?: string | null;
}): LipsyncServiceDecision {
  if (input.speechRole !== "on_screen_dialogue" || !input.targetCharacterId) {
    return {
      send: false,
      reason: input.speechRole === "external_narration" ? "external_narration" : "no_visible_speaker",
      providerInput: null,
      targetCharacterId: null,
    };
  }
  if (input.lipsyncCoverage === "shot_reverse") {
    return {
      send: false,
      reason: "shot_reverse_required",
      providerInput: null,
      targetCharacterId: input.targetCharacterId,
    };
  }
  const still = input.speakerStillUrl?.trim() ?? "";
  const audio = input.audioUrl?.trim() ?? "";
  if (!still.startsWith("http") || !audio.startsWith("http")) {
    return {
      send: false,
      reason: "media_missing",
      providerInput: "single_still_and_audio",
      targetCharacterId: input.targetCharacterId,
    };
  }
  return {
    send: true,
    reason: "single_face_ready",
    providerInput: "single_still_and_audio",
    targetCharacterId: input.targetCharacterId,
  };
}

export type LipsyncExecutionHandoff = {
  execute: false;
  decision: LipsyncServiceDecision;
  request: {
    imageUrl: string;
    audioUrl: string;
    aspectRatio: "9:16";
    providerInput: "single_still_and_audio";
  } | null;
};

/** Builds the existing single-still request and does not call the provider. */
export function buildLipsyncExecutionHandoff(input: {
  speechRole: SpeechRole;
  lipsyncCoverage: LipsyncCoverage;
  targetCharacterId: string | null;
  speakerStillUrl?: string | null;
  audioUrl?: string | null;
}): LipsyncExecutionHandoff {
  const decision = decideLipsyncServiceRequest(input);
  const imageUrl = input.speakerStillUrl?.trim() ?? "";
  const audioUrl = input.audioUrl?.trim() ?? "";
  return {
    execute: false,
    decision,
    request: decision.send
      ? {
          imageUrl,
          audioUrl,
          aspectRatio: "9:16",
          providerInput: "single_still_and_audio",
        }
      : null,
  };
}

/** Places a finished lipsync file on the shared timeline. Does not start a job. */
export function placeLipsyncResultOnTimeline(
  execution: OrchestratorExecution,
  result: {
    sceneId: string;
    characterId: string;
    videoUrl: string;
    startSeconds: number;
    durationSeconds: number;
  }
): OrchestratorExecution {
  let placed = false;
  const timeline = execution.timeline.map((cue) => {
    if (
      cue.kind === "lipsync" &&
      cue.sceneId === result.sceneId &&
      cue.characterId === result.characterId
    ) {
      placed = true;
      return {
        ...cue,
        assetUrl: result.videoUrl,
        startSeconds: result.startSeconds,
        durationSeconds: result.durationSeconds,
        label: "result",
      };
    }
    return cue;
  });
  if (!placed) {
    timeline.push({
      kind: "lipsync",
      sceneId: result.sceneId,
      characterId: result.characterId,
      startSeconds: result.startSeconds,
      durationSeconds: result.durationSeconds,
      label: "result",
      assetUrl: result.videoUrl,
    });
  }
  return { ...execution, timeline };
}

function directionTextForScene(scene: MotionHandoffScene): string {
  return [scene.action, scene.camera, scene.cameraMovement, scene.shotType, scene.description]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join(" ");
}

function speechWindow(
  sceneStart: number,
  sceneDuration: number,
  voice: { startSeconds?: number; durationSeconds?: number } | undefined
): { startSeconds: number; durationSeconds: number } {
  if (!voice || typeof voice.durationSeconds !== "number" || !Number.isFinite(voice.durationSeconds)) {
    return { startSeconds: sceneStart, durationSeconds: sceneDuration };
  }
  const duration = Math.min(Math.max(0.1, voice.durationSeconds), sceneDuration);
  const raw = typeof voice.startSeconds === "number" && Number.isFinite(voice.startSeconds) ? voice.startSeconds : 0;
  const sceneEnd = sceneStart + sceneDuration;
  if (raw >= sceneStart && raw < sceneEnd) {
    return { startSeconds: raw, durationSeconds: Math.min(duration, sceneEnd - raw) };
  }
  const startSeconds = sceneStart + Math.max(0, raw);
  return {
    startSeconds,
    durationSeconds: Math.min(duration, Math.max(0.1, sceneEnd - startSeconds)),
  };
}

export function assembleOrchestratorExecutionFromHandoff(
  payload: Pick<MotionHandoffPayload, "scenes" | "castContinuityJoins">,
  options?: { providerSupportsMultipleFaces?: boolean }
): OrchestratorExecution {
  const scenes = [...payload.scenes].sort((a, b) => a.order - b.order);
  const providerSupportsMultipleFaces =
    options?.providerSupportsMultipleFaces ?? LIPSYNC_PROVIDER_SUPPORTS_MULTIPLE_FACES;
  const joins =
    payload.castContinuityJoins ??
    buildCastContinuityJoins(
      scenes.map((scene) => ({
        members: scene.characters.map((character) => ({ characterId: character.id })),
        directionText: directionTextForScene(scene),
      }))
    );

  const sceneExecutions: OrchestratorSceneExecution[] = scenes.map((scene) => {
    const characterIds = scene.characters.map((character) => character.id).filter(Boolean);
    const speakerCharacterId = assignCanonicalSpeaker({
      characterIds,
      voiceCharacterId: scene.voiceSegment?.characterId,
      activeSpeakerId: scene.activeSpeaker,
      blockingSpeakerId: scene.characterBlocking?.activeSpeakerId,
      narratorScene: scene.characterBlocking?.isNarratorScene === true,
    });
    const hasNarration =
      scene.characterBlocking?.isNarratorScene === true || Boolean(scene.voiceSegment?.text?.trim());
    const lipsync = selectLipsyncTarget({
      speakerCharacterId,
      visibleCharacterIds: characterIds,
      narrationMode: speakerCharacterId ? null : hasNarration ? "narrator" : null,
      providerSupportsMultipleFaces,
    });
    const spokenRaw = scene.voiceSegment?.text?.trim() || null;
    const spoken =
      spokenRaw && speakerCharacterId
        ? applyApprovedDialoguePersonality(speakerCharacterId, spokenRaw)
        : spokenRaw;
    const voiceRoute = spoken
      ? resolveVoiceModelRoute({
          characterId: speakerCharacterId,
          textLength: spoken.length,
          production: speakerCharacterId ? "expressive_dialogue" : "narration",
        })
      : null;
    const voicePerformance =
      spoken && voiceRoute?.ok
        ? applyVoicePerformance({
            spokenText: spoken,
            modelId: voiceRoute.modelId,
            emotion: scene.emotion,
          })
        : null;
    const lipsyncService = decideLipsyncServiceRequest({
      speechRole: lipsync.speechRole,
      lipsyncCoverage: lipsync.lipsyncCoverage,
      targetCharacterId: lipsync.lipsyncTargetCharacterId,
    });
    return {
      sceneId: scene.sceneId,
      characterIds,
      speakerCharacterId,
      speechRole: lipsync.speechRole,
      lipsyncTargetCharacterId: lipsync.lipsyncTargetCharacterId,
      listeningCharacterIds: lipsync.listeningCharacterIds,
      speakingGesture: lipsync.speakingGesture,
      lipsyncCoverage: lipsync.lipsyncCoverage,
      lipsyncService,
      emotion: scene.emotion?.trim() || "",
      cameraDirection: [scene.camera, scene.cameraMovement, scene.shotType]
        .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
        .join(" "),
      motionPrompt: scene.action?.trim() || "",
      dialogueText: lipsync.speechRole === "on_screen_dialogue" || lipsync.speechRole === "off_screen_dialogue" ? spoken : null,
      narrationText: lipsync.speechRole === "external_narration" ? spoken : null,
      voiceRequestText: voicePerformance?.requestText ?? spoken,
      voiceRoute: voiceRoute?.ok ? voiceRoute : null,
      voicePerformance: voicePerformance?.marks ?? [],
    };
  });

  const joinExecutions: OrchestratorJoinExecution[] = scenes.slice(0, -1).map((scene, index) => {
    const next = scenes[index + 1]!;
    const directionText = `${directionTextForScene(scene)} ${directionTextForScene(next)}`.trim();
    const join = joins[index] ?? null;
    const selected = selectCinematicTransition({
      join,
      directionText,
    });
    const motion = selectMotionEngine({
      requestText: `${directionText} ${scene.action ?? ""} ${next.action ?? ""}`,
      existingMediaOnly: false,
    });
    const sidesKnown =
      join?.positionConfidence === "known" &&
      join.before.some((slot) => slot.region) &&
      join.after.some((slot) => slot.region);
    const sameSides =
      !sidesKnown ||
      join.before.every((slot) => {
        const after = join.after.find((row) => row.characterId === slot.characterId);
        return !slot.region || !after?.region || after.region === slot.region;
      });
    const nextSpeaks = Boolean(next.voiceSegment?.text?.trim());
    const audioLeadSeconds = sameSides && nextSpeaks ? 0.25 : 0;
    const audioTailSeconds = sameSides && !nextSpeaks ? 0.2 : 0;
    return {
      fromSceneId: scene.sceneId,
      toSceneId: next.sceneId,
      transition: selected.transition,
      generativeAllowed: selected.generativeAllowed,
      reason: selected.reason,
      plannedMotion: join?.plannedMotion ?? null,
      motion,
      audioLeadSeconds,
      audioTailSeconds,
    };
  });

  const segments = buildSceneTimelineSegments(
    scenes.map((scene) => ({
      id: scene.sceneId,
      order: scene.order,
      durationSeconds: scene.durationSeconds,
    }))
  );
  const timeline: OrchestratorTimelineCue[] = [];
  segments.forEach((segment, index) => {
    const scene = scenes[index]!;
    const execution = sceneExecutions[index]!;
    timeline.push({
      kind: "video",
      sceneId: scene.sceneId,
      characterId: null,
      startSeconds: segment.startSeconds,
      durationSeconds: segment.durationSeconds,
      label: scene.title?.trim() || scene.sceneId,
    });
    const speech = speechWindow(segment.startSeconds, segment.durationSeconds, scene.voiceSegment);
    if (execution.dialogueText) {
      timeline.push({
        kind: "dialogue",
        sceneId: scene.sceneId,
        characterId: execution.speakerCharacterId,
        startSeconds: speech.startSeconds,
        durationSeconds: speech.durationSeconds,
        label: execution.dialogueText,
      });
    }
    if (execution.narrationText) {
      timeline.push({
        kind: "narration",
        sceneId: scene.sceneId,
        characterId: null,
        startSeconds: speech.startSeconds,
        durationSeconds: speech.durationSeconds,
        label: execution.narrationText,
      });
    }
    if (execution.lipsyncTargetCharacterId && execution.speakingGesture) {
      timeline.push({
        kind: "lipsync",
        sceneId: scene.sceneId,
        characterId: execution.lipsyncTargetCharacterId,
        startSeconds: speech.startSeconds,
        durationSeconds: speech.durationSeconds,
        label: execution.lipsyncCoverage,
      });
    }
    const spokenLabel = execution.dialogueText || execution.narrationText;
    if (spokenLabel) {
      timeline.push({
        kind: "subtitle",
        sceneId: scene.sceneId,
        characterId: execution.speakerCharacterId,
        startSeconds: speech.startSeconds,
        durationSeconds: speech.durationSeconds,
        label: spokenLabel,
      });
    }
    if (scene.musicCue) {
      timeline.push({
        kind: "music",
        sceneId: scene.sceneId,
        characterId: null,
        startSeconds: segment.startSeconds,
        durationSeconds: segment.durationSeconds,
        label: "music",
      });
    }
    if (scene.soundCue) {
      timeline.push({
        kind: "sfx",
        sceneId: scene.sceneId,
        characterId: null,
        startSeconds: segment.startSeconds,
        durationSeconds: segment.durationSeconds,
        label: "sfx",
      });
      if ((scene.soundCue.ambientRecommendation?.length ?? 0) > 0) {
        timeline.push({
          kind: "ambient",
          sceneId: scene.sceneId,
          characterId: null,
          startSeconds: segment.startSeconds,
          durationSeconds: segment.durationSeconds,
          label: "ambient",
        });
      }
    }
    const join = joinExecutions[index];
    if (join) {
      timeline.push({
        kind: "transition",
        sceneId: scene.sceneId,
        characterId: null,
        startSeconds: segment.startSeconds + segment.durationSeconds,
        durationSeconds: 0,
        label: join.transition,
      });
    }
  });

  const durationSeconds =
    segments.length === 0
      ? 0
      : segments[segments.length - 1]!.startSeconds + segments[segments.length - 1]!.durationSeconds;

  return {
    version: 1,
    singleTimeline: true,
    lipsyncProviderSupportsMultipleFaces: providerSupportsMultipleFaces,
    scenes: sceneExecutions,
    joins: joinExecutions,
    timeline,
    durationSeconds,
  };
}

function compactSceneDirection(scene: OrchestratorSceneExecution): string {
  const speaker = scene.speakerCharacterId ? `Speaker ${scene.speakerCharacterId}` : "No on-screen speaker";
  const lipsync = scene.lipsyncTargetCharacterId
    ? `Lipsync only ${scene.lipsyncTargetCharacterId} (${scene.lipsyncCoverage})`
    : "No lipsync";
  const listening =
    scene.listeningCharacterIds.length > 0
      ? `Listening ${scene.listeningCharacterIds.join(",")}`
      : "No listeners";
  const gesture = scene.speakingGesture ? "Speaking gesture on the speaker only" : "No speaking gesture";
  return `${speaker}. ${lipsync}. ${listening}. ${gesture}. Camera ${scene.cameraDirection || "unspecified"}. Emotion ${scene.emotion || "unspecified"}.`;
}

export function directorMotionBlockForSegment(
  handoff: { orchestratorExecution?: OrchestratorExecution | null } | null | undefined,
  segmentIndex: number
): string {
  const execution = handoff?.orchestratorExecution;
  if (!execution || segmentIndex < 0) return "";
  const from = execution.scenes[segmentIndex];
  const to = execution.scenes[segmentIndex + 1];
  const join = execution.joins[segmentIndex];
  const parts: string[] = [];
  if (from) parts.push(compactSceneDirection(from));
  if (to) parts.push(compactSceneDirection(to));
  if (join) {
    parts.push(
      `Transition ${join.transition}. Generative interpolation ${join.generativeAllowed ? "allowed" : "blocked"} (${join.reason}).`
    );
  }
  return parts.join(" ").slice(0, 700);
}

export function attachOrchestratorExecution(payload: MotionHandoffPayload): MotionHandoffPayload {
  const execution = assembleOrchestratorExecutionFromHandoff(payload);
  const byScene = new Map(execution.scenes.map((scene) => [scene.sceneId, scene]));
  return {
    ...payload,
    orchestratorExecution: execution,
    scenes: payload.scenes.map((scene) => {
      const row = byScene.get(scene.sceneId);
      const existing = scene.executionPrompt?.trim() ?? "";
      if (!row || existing.includes(EXECUTION_MARKER)) return scene;
      const line = `${EXECUTION_MARKER} ${compactSceneDirection(row)}`;
      return {
        ...scene,
        executionPrompt: existing ? `${existing}\n\n${line}` : line,
      };
    }),
  };
}

/** Compact handoff stored on a production project so the next motion job can read the execution. */
export function executionHandoffForStorage(payload: MotionHandoffPayload): Record<string, unknown> {
  return {
    version: payload.version,
    storyboardId: payload.storyboardId,
    title: payload.title,
    promptStyleProfile: payload.promptStyleProfile,
    continuityStrength: payload.continuityStrength,
    castContinuityJoins: payload.castContinuityJoins,
    orchestratorExecution: payload.orchestratorExecution,
    scenes: payload.scenes.map((scene) => ({
      sceneId: scene.sceneId,
      order: scene.order,
      title: scene.title,
      durationSeconds: scene.durationSeconds,
      action: scene.action,
      emotion: scene.emotion,
      camera: scene.camera,
      cameraMovement: scene.cameraMovement,
      shotType: scene.shotType,
      characters: scene.characters ?? [],
      props: scene.props ?? [],
      location: scene.location ?? null,
      voiceSegment: scene.voiceSegment,
      activeSpeaker: scene.activeSpeaker,
      characterBlocking: scene.characterBlocking
        ? {
            sceneId: scene.characterBlocking.sceneId,
            activeSpeakerId: scene.characterBlocking.activeSpeakerId,
            isNarratorScene: scene.characterBlocking.isNarratorScene,
          }
        : undefined,
      musicCue: scene.musicCue,
      soundCue: scene.soundCue,
      executionPrompt: scene.executionPrompt,
    })),
  };
}

/** Local montage transition. A blocked generative join stays a straight cut. */
export function cinematicTransitionToSegmentType(
  transition: string,
  generativeAllowed: boolean
): SegmentTransitionType {
  if (!generativeAllowed) {
    return transition === "crossfade" ? "soft_crossfade" : "straight_cut";
  }
  if (transition === "continuous_motion" || transition === "camera_move") {
    return "motion_blend";
  }
  if (transition === "crossfade") return "soft_crossfade";
  return "straight_cut";
}

/** Reads the one shared timeline the worker merge is allowed to place. */
export function readOrchestratorExecution(handoff: unknown): OrchestratorExecution | null {
  if (!handoff || typeof handoff !== "object" || Array.isArray(handoff)) return null;
  const raw = (handoff as Record<string, unknown>).orchestratorExecution;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as OrchestratorExecution;
  if (row.singleTimeline !== true || !Array.isArray(row.timeline) || !Array.isArray(row.joins)) {
    return null;
  }
  return row;
}

export function consumeSharedTimeline(
  execution: OrchestratorExecution | null | undefined
): SharedTimelineConsumption | null {
  if (!execution || execution.singleTimeline !== true) return null;
  const cues = (kind: OrchestratorTimelineCue["kind"]) =>
    execution.timeline.filter((cue) => cue.kind === kind);
  return {
    durationSeconds: execution.durationSeconds,
    video: cues("video"),
    dialogue: cues("dialogue"),
    narration: cues("narration"),
    lipsync: cues("lipsync"),
    music: cues("music"),
    sfx: cues("sfx"),
    ambient: cues("ambient"),
    subtitle: cues("subtitle"),
    endCard: cues("end_card"),
    joins: execution.joins.map((join) => ({
      fromSceneId: join.fromSceneId,
      toSceneId: join.toSceneId,
      segmentTransition: cinematicTransitionToSegmentType(join.transition, join.generativeAllowed),
      generativeAllowed: join.generativeAllowed,
    })),
  };
}
