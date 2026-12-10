/**
 * Studio V46 — generate Motion text beats from scene storytelling fields.
 */

import { trimBeats } from "@/lib/story-text-beats";
import { viewerFacingOverlayText } from "@/lib/studio-visible-overlay-text";
import { detectArcPhaseForIndex } from "@/lib/studio-story-arc";
import type { SceneOverlayTemplate } from "@/lib/story-overlay-templates";
import type {
  MotionSceneTextBeatsHandoff,
  StudioTextBeatBuildResult,
} from "@/types/studio-text-beats-handoff";
import type { MotionHandoffScene } from "@/types/motion-handoff-payload";
import type { StudioSceneDetail } from "@/types/studio-api";

const AUDIO_ONLY_IGNORED = [
  "musicCue",
  "soundCue",
  "audioProduction",
  "voiceSegment",
  "voiceMetadata",
] as const;

export type StudioTextBeatSourceScene = {
  sceneId: string;
  order: number;
  title: string;
  description: string;
  action: string;
  emotion: string;
  sceneEnergy?: string;
  durationSeconds?: number;
  voiceSegmentText?: string;
};

export type BuildStudioTextBeatsInput = {
  scene: StudioTextBeatSourceScene;
  sceneIndex: number;
  sceneCount: number;
  storyboardTitle?: string;
  storyboardDescription?: string;
  aiDirectorNotes?: string;
};

function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function pickTemplate(params: {
  sceneIndex: number;
  sceneCount: number;
  action: string;
  title: string;
  arcPhase: string;
}): SceneOverlayTemplate {
  if (params.sceneIndex === 0 && clean(params.title).length > 0 && !clean(params.action)) {
    return "hero";
  }
  if (params.arcPhase === "climax" && clean(params.action)) {
    return "hero";
  }
  return "scene";
}

export function studioSceneDetailToBeatSource(scene: StudioSceneDetail): StudioTextBeatSourceScene {
  return {
    sceneId: scene.id,
    order: scene.order,
    title: scene.title,
    description: scene.description,
    action: scene.action,
    emotion: scene.emotion,
    sceneEnergy: scene.sceneEnergy,
    durationSeconds: scene.durationSeconds,
  };
}

export function motionHandoffSceneToBeatSource(scene: MotionHandoffScene): StudioTextBeatSourceScene {
  return {
    sceneId: scene.sceneId,
    order: scene.order,
    title: scene.title,
    description: scene.description,
    action: scene.action,
    emotion: scene.emotion,
    sceneEnergy: scene.sceneEnergy ?? scene.studioContext.sceneEnergy,
    durationSeconds: scene.durationSeconds,
    voiceSegmentText: scene.voiceSegment?.text?.trim(),
  };
}

/** Build Motion-ready text beats from Studio scene storytelling fields. */
export function buildStudioTextBeats(input: BuildStudioTextBeatsInput): StudioTextBeatBuildResult {
  const { scene, sceneIndex, sceneCount } = input;
  const usedFields: string[] = [];
  const ignoredFields: string[] = [
    ...AUDIO_ONLY_IGNORED,
    "title",
    "description",
    "action",
    "emotion",
    "aiDirectorNotes",
    "storyboardTitle",
    "storyboardDescription",
  ];

  const title = clean(scene.title);
  const action = clean(scene.action);
  const arcPhase = detectArcPhaseForIndex(sceneIndex, sceneCount);

  const voiceLine = viewerFacingOverlayText(clean(scene.voiceSegmentText ?? ""));
  if (voiceLine) {
    usedFields.push("voiceSegment");
    const voiceIndex = ignoredFields.indexOf("voiceSegment");
    if (voiceIndex >= 0) {
      ignoredFields.splice(voiceIndex, 1);
    }
  }
  const headlineBeats: string[] = [];
  const titleBeats: string[] = [];
  const subtitleBeats = trimBeats(voiceLine ? [voiceLine] : []);
  const beatLines = subtitleBeats;
  const heroTextBeats: string[] = [];
  const heroText = "";
  const heroFinaleText = "";
  const finaleTextBeats: string[] = [];

  if (arcPhase !== "opening") {
    usedFields.push("storyIntelligence");
  }

  const template = pickTemplate({
    sceneIndex,
    sceneCount,
    action,
    title,
    arcPhase,
  });

  const handoff: MotionSceneTextBeatsHandoff = {
    headlineBeats,
    titleBeats,
    subtitleBeats,
    heroTextBeats,
    finaleTextBeats,
    beatLines,
    heroText,
    heroFinaleText,
    template,
    source: "studio_auto",
    usedFields: [...new Set(usedFields)],
    ignoredFields: [...new Set(ignoredFields)],
  };

  return {
    ...handoff,
    sceneId: scene.sceneId,
    order: scene.order,
  };
}

export function buildStudioTextBeatsForHandoffScene(
  scene: MotionHandoffScene,
  context: {
    sceneIndex: number;
    sceneCount: number;
    storyboardTitle: string;
    storyboardDescription: string;
    aiDirectorNotes?: string;
  }
): StudioTextBeatBuildResult {
  return buildStudioTextBeats({
    scene: motionHandoffSceneToBeatSource(scene),
    sceneIndex: context.sceneIndex,
    sceneCount: context.sceneCount,
    storyboardTitle: context.storyboardTitle,
    storyboardDescription: context.storyboardDescription,
    aiDirectorNotes: context.aiDirectorNotes,
  });
}

export function hasStudioTextBeatsContent(beats: MotionSceneTextBeatsHandoff | null | undefined): boolean {
  if (!beats) {
    return false;
  }
  return (
    beats.headlineBeats.length > 0 ||
    beats.titleBeats.length > 0 ||
    beats.subtitleBeats.length > 0 ||
    beats.heroTextBeats.length > 0 ||
    beats.finaleTextBeats.length > 0 ||
    beats.beatLines.length > 0 ||
    beats.heroText.trim().length > 0 ||
    beats.heroFinaleText.trim().length > 0
  );
}
