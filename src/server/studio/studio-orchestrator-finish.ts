import { applyStorySceneTextOverlay } from "@/server/animation-export/story-text-overlay";
import { buildStudioTextBeats, type StudioTextBeatSourceScene } from "@/lib/build-studio-text-beats";
import { buildStudioDirectorAudioSuggestions } from "@/lib/studio-director-audio-suggestions";
import { viewerFacingOverlayText } from "@/lib/studio-visible-overlay-text";
import {
  buildMotionSubtitleHandoff,
  buildMotionVoiceMetadata,
  type StoryboardSubtitleRow,
  type StoryboardVoiceRow,
} from "@/lib/attach-voice-handoff";
import {
  buildMotionStudioAudioExportFromHandoff,
  mergeMotionAudioExportIntoHandoffStorage,
  readMotionAudioExportFromHandoffJson,
} from "@/lib/motion-voice-export";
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
 * Worker images that implement the current render contract: narration mux,
 * ASS picture text, and a separate subtitle burn. A Studio-only commit may
 * keep using one of these images. An unknown worker commit stays refused.
 */
export const RENDER_CONTRACT_WORKER_COMMITS = [
  "2fd4b4a500a03b2b273ab21bdc7f21b8a07bf938",
  "7d1ac9b470a5106a177ee0521dfaacbe1d83a9d7",
] as const;

function commitsReferToSameRevision(left: string, right: string): boolean {
  return left === right || left.startsWith(right) || right.startsWith(left);
}

/**
 * A production text burn is allowed when the worker reports subtitle filters
 * and either matches this app commit or is a known compatible render image.
 * Missing filters or an unknown commit stay refused.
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
  if (!appCommit || !workerCommit) {
    return { ok: false, code: "WORKER_IMAGE_STALE" };
  }
  if (commitsReferToSameRevision(appCommit, workerCommit)) {
    return { ok: true };
  }
  const compatible = RENDER_CONTRACT_WORKER_COMMITS.some((commit) =>
    commitsReferToSameRevision(workerCommit, commit)
  );
  if (!compatible) {
    return { ok: false, code: "WORKER_IMAGE_STALE" };
  }
  return { ok: true };
}

export function spokenViewerLines(narrationScript: string | undefined): string[] {
  return (narrationScript ?? "")
    .split(/\n+|(?<=[.!?])\s+/)
    .map((line) => viewerFacingOverlayText(line))
    .filter((line) => line.length > 0);
}

/** A short commercial hook. The full spoken sentence stays on the subtitle track. */
export function marketingHookFromSpokenLine(line: string): string {
  const comma = line.indexOf(",");
  if (comma < 8) return "";
  const hook = line.slice(0, comma).trim();
  const rest = line.slice(comma + 1).trim();
  if (hook.length < 8 || rest.length < 8) return "";
  return hook;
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
  const spoken = spokenViewerLines(input.narrationScript);
  const sceneCount = input.scenes.length;
  const brand = viewerFacingOverlayText(input.brandName ?? "");
  const brandIsSpoken = spoken.some((line) => line.toLowerCase() === brand.toLowerCase());
  return input.scenes.flatMap((scene, sceneIndex) => {
    const beats = buildStudioTextBeats({ scene, sceneIndex, sceneCount });
    const spokenLine = spoken[sceneIndex] ?? "";
    const heroText = marketingHookFromSpokenLine(spokenLine);
    if (!heroText && !(sceneIndex === sceneCount - 1 && brand && !brandIsSpoken)) {
      return [];
    }
    return [{
      template: beats.template,
      heroText,
      subtitle: "",
      finaleFooter: sceneIndex === sceneCount - 1 && brand && !brandIsSpoken ? brand : undefined,
    }];
  });
}

/**
 * A text rebuild must keep the storyboard narration that already exists.
 * Writes the canonical voice onto the project handoff the merge already muxes.
 * Does not generate speech.
 */
export async function attachExistingNarrationExport(input: {
  projectId: string;
  studioHandoffJson: unknown;
  storyboard: Pick<
    StudioStoryboardDetail,
    "voiceEnabled" | "voiceLanguage" | "voiceProfile" | "voiceStyle"
  >;
  voice: StoryboardVoiceRow | null;
  subtitle: StoryboardSubtitleRow | null;
}): Promise<boolean> {
  const existing = readMotionAudioExportFromHandoffJson(input.studioHandoffJson);
  const readySubtitle = buildMotionSubtitleHandoff(input.subtitle);
  if (existing?.voiceAudioUrl?.trim()) {
    if (!readySubtitle?.available || existing.subtitleMode === "burn_in") {
      return false;
    }
    const base =
      input.studioHandoffJson &&
      typeof input.studioHandoffJson === "object" &&
      !Array.isArray(input.studioHandoffJson)
        ? (input.studioHandoffJson as Record<string, unknown>)
        : {};
    await prisma.animationProject.update({
      where: { id: input.projectId },
      data: {
        studioHandoffJson: mergeMotionAudioExportIntoHandoffStorage(base, {
          ...existing,
          subtitlesEnabled: true,
          subtitleMode: "burn_in",
          subtitleTrack: readySubtitle,
        }) as object,
      },
    });
    return true;
  }
  const voiceMetadata = buildMotionVoiceMetadata(
    {
      ...input.storyboard,
      voiceEnabled: input.storyboard.voiceEnabled || input.voice?.status === "completed",
    },
    input.voice
  );
  if (!voiceMetadata.audioUrl) {
    return false;
  }
  const subtitleTrack = readySubtitle;
  const settings = buildMotionStudioAudioExportFromHandoff({
    voiceMetadata,
    subtitleTrack: subtitleTrack ?? undefined,
    subtitleAvailability: Boolean(subtitleTrack?.available),
  });
  settings.subtitleMode = subtitleTrack?.available ? "burn_in" : "off";
  const base =
    input.studioHandoffJson &&
    typeof input.studioHandoffJson === "object" &&
    !Array.isArray(input.studioHandoffJson)
      ? (input.studioHandoffJson as Record<string, unknown>)
      : {};
  await prisma.animationProject.update({
    where: { id: input.projectId },
    data: {
      studioHandoffJson: mergeMotionAudioExportIntoHandoffStorage(base, settings) as object,
    },
  });
  return true;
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
    select: { id: true, studioSourceStoryboardId: true, studioHandoffJson: true },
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
      const preferredVoice = storyboard.voiceLanguage
        ? await prisma.studioStoryboardVoice.findFirst({
            where: {
              storyboardId: storyboard.id,
              status: "completed",
              language: storyboard.voiceLanguage,
            },
          })
        : null;
      const voice =
        preferredVoice ??
        (await prisma.studioStoryboardVoice.findFirst({
          where: { storyboardId: storyboard.id, status: "completed" },
          orderBy: { updatedAt: "desc" },
        }));
      const subtitle = voice
        ? await prisma.studioStoryboardSubtitleTrack.findFirst({
            where: { storyboardId: storyboard.id, language: voice.language },
          })
        : null;
      const attached = await attachExistingNarrationExport({
        projectId: project.id,
        studioHandoffJson: project.studioHandoffJson,
        storyboard,
        voice,
        subtitle,
      });
      if (attached) {
        services.push("attachExistingNarrationExport");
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
