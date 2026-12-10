import { applyStorySceneTextOverlay } from "@/server/animation-export/story-text-overlay";
import { buildStudioTextBeats, type StudioTextBeatSourceScene } from "@/lib/build-studio-text-beats";
import { buildStudioDirectorAudioSuggestions } from "@/lib/studio-director-audio-suggestions";
import { viewerFacingOverlayText } from "@/lib/studio-visible-overlay-text";
import { planCompositionRecovery } from "@/lib/studio-composition-recovery";
import { getActionCost } from "@/server/studio-account/studio-action-cost-registry";
import { prisma } from "@/lib/prisma";
import type { InstantSceneText } from "@/lib/story-overlay-templates";
import type { StudioStoryboardDetail } from "@/types/studio-api";

/** Services the Orchestrator finish step calls. The overlay function burns the ASS itself. */
export const ORCHESTRATOR_OVERLAY_SERVICES = [
  "applyStorySceneTextOverlay",
  "buildStoryOverlayAss",
  "burnStoryTextOverlay",
] as const;

export type WorkerOverlayReadiness =
  | { ok: true }
  | { ok: false; code: "WORKER_LIBASS_MISSING" | "WORKER_IMAGE_STALE" };

/**
 * A production text burn is allowed only when the running worker image matches
 * this app commit and reports the subtitle filters. A health payload without
 * those filters is the older image and must not receive a merge.
 */
export function assessProductionWorkerOverlay(input: {
  appCommit: string | null;
  workerCommit: string | null;
  hasSubtitles?: boolean | null;
  hasAss?: boolean | null;
  fontReadable?: boolean | null;
}): WorkerOverlayReadiness {
  if (input.hasSubtitles !== true || input.hasAss !== true || input.fontReadable !== true) {
    return { ok: false, code: "WORKER_LIBASS_MISSING" };
  }
  const appCommit = input.appCommit?.trim() ?? "";
  const workerCommit = input.workerCommit?.trim() ?? "";
  if (!appCommit || !workerCommit || appCommit !== workerCommit) {
    return { ok: false, code: "WORKER_IMAGE_STALE" };
  }
  return { ok: true };
}

export type OrchestratorOverlayFinishResult = {
  ok: boolean;
  services: string[];
  outputVideoPath: string;
  error?: string;
};

export function planPricedCompositionRecovery(input: {
  requestedAspect: string;
  stillWidth: number;
  stillHeight: number;
  safeCrop: boolean;
  identityMatchesPlan: boolean;
}) {
  return planCompositionRecovery({
    ...input,
    imageEditCredits: getActionCost("image_edit")?.defaultCreditCost ?? null,
    imageGenerationCredits: getActionCost("image_generation")?.defaultCreditCost ?? null,
  });
}

export function selectOrchestratorSceneTexts(input: {
  scenes: StudioTextBeatSourceScene[];
  narrationScript?: string;
  brandName?: string;
}): InstantSceneText[] {
  const spoken = (input.narrationScript ?? "")
    .split(/\n+|(?<=[.!?])\s+/)
    .map((line) => viewerFacingOverlayText(line))
    .filter((line) => line.length > 0);
  const sceneCount = input.scenes.length;
  const brand = viewerFacingOverlayText(input.brandName ?? "");
  return input.scenes.flatMap((scene, sceneIndex) => {
    const beats = buildStudioTextBeats({ scene, sceneIndex, sceneCount });
    const heroText = viewerFacingOverlayText(scene.title);
    const subtitle =
      beats.subtitleBeats[0] ||
      spoken[sceneIndex] ||
      viewerFacingOverlayText(scene.description);
    if (!heroText && !subtitle) {
      return [];
    }
    return [{
      template: beats.template,
      heroText,
      subtitle,
      finaleFooter: sceneIndex === sceneCount - 1 && brand ? brand : undefined,
    }];
  });
}

export async function prepareOrchestratorProjectFinish(input: {
  projectId: string;
  ownerId: string;
  sceneTexts?: InstantSceneText[];
}): Promise<{
  ok: boolean;
  services: string[];
  sceneTexts: InstantSceneText[];
  directorSuggestionCount: number;
  error?: string;
}> {
  const services = ["selectOrchestratorSceneTexts"];
  const project = await prisma.animationProject.findFirst({
    where: { id: input.projectId, ownerId: input.ownerId },
    select: { id: true, studioSourceStoryboardId: true },
  });
  if (!project) {
    return {
      ok: false,
      services,
      sceneTexts: [],
      directorSuggestionCount: 0,
      error: "PROJECT_NOT_FOUND",
    };
  }

  let sceneTexts = input.sceneTexts ?? [];
  let directorSuggestionCount = 0;
  const storyboardId = project.studioSourceStoryboardId;
  if (storyboardId) {
    const storyboard = await prisma.studioStoryboard.findFirst({
      where: { id: storyboardId, ownerId: input.ownerId },
      include: { scenes: { orderBy: { order: "asc" } } },
    });
    if (storyboard) {
      if (sceneTexts.length === 0) {
        sceneTexts = selectOrchestratorSceneTexts({
          scenes: storyboard.scenes.map((scene) => ({
            sceneId: scene.id,
            order: scene.order,
            title: scene.title,
            description: scene.description,
            action: scene.action,
            emotion: scene.emotion,
            sceneEnergy: scene.sceneEnergy,
            durationSeconds: scene.durationSeconds,
          })),
          narrationScript: storyboard.voiceNarrationScript,
          brandName: storyboard.title,
        });
      }
      const suggestions = buildStudioDirectorAudioSuggestions({
        storyboard: {
          voiceEnabled: storyboard.voiceEnabled,
          scenes: storyboard.scenes,
        } as unknown as StudioStoryboardDetail,
      });
      directorSuggestionCount = suggestions.length;
      services.push("buildStudioDirectorAudioSuggestions");
      const music = suggestions.find((item) => item.kind === "music");
      const effect = suggestions.find((item) => item.kind === "sound_effect");
      const notes: { musicNotes?: string; soundNotes?: string; audioNotes?: string } = {};
      if (!storyboard.musicNotes.trim() && music) notes.musicNotes = music.instruction;
      if (!storyboard.soundNotes.trim() && effect) notes.soundNotes = effect.instruction;
      if (!storyboard.audioNotes.trim() && suggestions.length > 0) {
        notes.audioNotes = suggestions.map((item) => item.instruction).join("\n");
      }
      if (Object.keys(notes).length > 0) {
        await prisma.studioStoryboard.update({
          where: { id: storyboard.id },
          data: notes,
        });
      }
    }
  }

  if (sceneTexts.length === 0) {
    return {
      ok: false,
      services,
      sceneTexts,
      directorSuggestionCount,
      error: "NO_VIEWER_TEXT",
    };
  }

  await prisma.animationProject.update({
    where: { id: project.id },
    data: { instantSceneTexts: sceneTexts },
  });
  return { ok: true, services, sceneTexts, directorSuggestionCount };
}

/**
 * Orchestrator finish uses the same story-overlay burner as the manual editor.
 * It does not select a fixed sky position and it does not call a provider.
 */
export async function finishOrchestratorWithExistingOverlay(input: {
  inputVideoPath: string;
  outputVideoPath: string;
  sceneTexts: InstantSceneText[];
  durationSeconds: number;
  width: number;
  height: number;
  workDir: string;
  aspectRatio?: string;
  projectId?: string;
}): Promise<OrchestratorOverlayFinishResult> {
  const services = ["applyStorySceneTextOverlay"];
  try {
    const applied = await applyStorySceneTextOverlay({
      inputVideoPath: input.inputVideoPath,
      outputVideoPath: input.outputVideoPath,
      sceneTexts: input.sceneTexts,
      durationSeconds: input.durationSeconds,
      width: input.width,
      height: input.height,
      workDir: input.workDir,
      adaptiveOverlay: true,
      projectId: input.projectId,
      aspectRatio: input.aspectRatio,
    });
    if (!applied) {
      return {
        ok: false,
        services,
        outputVideoPath: input.outputVideoPath,
        error: "NO_VIEWER_TEXT",
      };
    }
    return {
      ok: true,
      services: [...ORCHESTRATOR_OVERLAY_SERVICES],
      outputVideoPath: input.outputVideoPath,
    };
  } catch (error) {
    return {
      ok: false,
      services,
      outputVideoPath: input.outputVideoPath,
      error: error instanceof Error ? error.message : "OVERLAY_FAILED",
    };
  }
}
