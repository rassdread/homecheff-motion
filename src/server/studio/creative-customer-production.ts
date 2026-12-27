/**
 * Customer creative production on the existing project, wallet, adapter, and worker path.
 * External providers and Growth are not contacted when HC_LOCAL_CREATIVE_FIXTURE=1.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { prisma } from "@/lib/prisma";
import { planCreativeProduction } from "@/lib/motion-creative-production-plan";
import { canonicalPresetInstructionBlock } from "@/lib/motion-preset-engine-orchestrator";
import { getMotionActionPreset } from "@/lib/motion-action-presets";
import { activeActionHc, activePresetHc } from "@/lib/studio-production-price-catalog";
import { buildVoiceRequest } from "@/lib/elevenlabs-voice";
import { synthesizeElevenLabsSpeech } from "@/lib/elevenlabs-voice";
import { generateElevenLabsSfx } from "@/lib/elevenlabs-music-sfx";
import {
  fetchOpenAiImageEdits,
  resolveLiveImageEditModel,
  type OpenAiImageEditReferenceImage,
} from "@/lib/openai-image-generation";
import { submitViduImageToVideo } from "@/lib/vidu-image-to-video-request";
import { requestWorkerCreativeTimeline } from "@/lib/video-worker-client";
import { assembleOrchestratorExecutionFromHandoff } from "@/lib/studio-orchestrator-execution";
import { captureCentralHc, releaseCentralHc, reserveCentralHc } from "@/server/studio-account/hc-central-adapter";
import type { MotionHandoffScene } from "@/types/motion-handoff-payload";
import type { MotionActionPresetId } from "@/types/motion-action-presets";
import type { Prisma } from "@prisma/client";
import type { SharedTimelineConsumption } from "@/lib/studio-shared-timeline-render";
import {
  animationReadyImageLines,
  assessAnimationSource,
  inferForwardRequirements,
  lipsyncAwareMotionLines,
  type ForwardRequirements,
  type SourceAngle,
  type SourceMouth,
} from "@/lib/forward-production-plan";
import { decideImageCommercial } from "@/lib/image-edit-commercial";

function requiredHc(action: string): number {
  const hc = activeActionHc(action);
  if (hc == null) throw new Error(`PRICE_REQUIRED:${action}`);
  return hc;
}

type StepName = "image" | "motion" | "voice" | "ambience" | "shutter" | "music";

type StepState = {
  status: "succeeded" | "failed" | "skipped";
  reservationId?: string;
  captured?: boolean;
  providerJobId?: string;
};

export type CreativeCustomerState = {
  presetId: string;
  name: string;
  idempotencyKey: string;
  testMedia: true;
  quoteHc: number;
  preparedImagePath: string | null;
  motionPath: string | null;
  voicePath: string | null;
  ambientPath: string | null;
  shutterPath: string | null;
  imageModel: string | null;
  motionImageUrl: string | null;
  voiceText: string | null;
  imageBytesAttached: boolean;
  orchestratorInvoked: boolean;
  lipsyncSent: boolean;
  libraryCharacterId?: string;
  sceneDecision?: "pending" | "approved" | "rejected";
  motionAllowed?: boolean;
  approvalFingerprint?: string;
  characterMotionPrompt?: string;
  requestText?: string;
  forwardPlan?: ForwardRequirements;
  sourceMouth?: SourceMouth;
  sourceAngle?: SourceAngle;
  neutralMasterApproved?: boolean;
  imageTechnicalOperation?: "images.generations" | "images.edits";
  imageQuotedAction?: "image_generation" | "image_edit";
  imageMapping?: "aligned" | "pending";
  referenceTrace?: Array<{ role: string; destination: string }>;
  correctionNote?: string;
  steps: Partial<Record<StepName, StepState>>;
  versions: Array<{ versionId: string; number: number; path: string; hc: number }>;
};

export type CreativeQuoteView = {
  presetId: string;
  operations: Array<{ action: StepName; hc: number }>;
  totalHc: number;
};

function emptyTimeline(): SharedTimelineConsumption {
  return {
    durationSeconds: 5,
    video: [],
    dialogue: [],
    narration: [],
    lipsync: [],
    music: [],
    sfx: [],
    ambient: [],
    subtitle: [],
    endCard: [],
    joins: [],
  };
}

function readState(value: unknown): CreativeCustomerState | null {
  if (!value || typeof value !== "object") return null;
  const row = (value as { creativeProduction?: CreativeCustomerState }).creativeProduction;
  return row?.presetId ? row : null;
}

export function quoteCreativeCustomerProduction(input: {
  presetId: string;
  hasPortrait: boolean;
  name?: string;
  reusePreparedPlate?: boolean;
  reuseSounds?: boolean;
  generateSounds?: boolean;
  includeMusic?: boolean;
  change?: "name" | "music" | "background" | "volume" | null;
}): CreativeQuoteView {
  const name = input.name?.trim() ?? "";
  const imageHc = requiredHc("image_generation");
  const motionHc = requiredHc("motion_render_5s_720p_turbo");
  const voiceHc = requiredHc("voice_generation");
  const sfxHc = requiredHc("sfx_generation");
  const musicHc = requiredHc("music_generation");
  if (input.change === "volume") return { presetId: input.presetId, operations: [], totalHc: 0 };
  if (input.change === "name") {
    return { presetId: input.presetId, operations: name ? [{ action: "voice", hc: voiceHc }] : [], totalHc: name ? voiceHc : 0 };
  }
  if (input.change === "music") {
    return { presetId: input.presetId, operations: [{ action: "music", hc: musicHc }], totalHc: musicHc };
  }
  const plan = planCreativeProduction({
    presetId: input.presetId as MotionActionPresetId,
    fixtureId: input.reusePreparedPlate ? "full_body" : "portrait",
    personalizedName: name.length > 0,
  });
  const operations: CreativeQuoteView["operations"] = [];
  const needsImage = input.change === "background" || (!input.reusePreparedPlate && plan.preparationRequired);
  if (needsImage) operations.push({ action: "image", hc: imageHc });
  operations.push({ action: "motion", hc: motionHc });
  if (name) operations.push({ action: "voice", hc: voiceHc });
  if (input.generateSounds) {
    operations.push({ action: "ambience", hc: sfxHc }, { action: "shutter", hc: sfxHc });
  }
  if (input.includeMusic) operations.push({ action: "music", hc: musicHc });
  const presetHc = input.change ? null : activePresetHc(input.presetId);
  if (presetHc != null && operations.length > 0) {
    operations[0]!.hc = presetHc;
    for (let index = 1; index < operations.length; index += 1) operations[index]!.hc = 0;
  }
  return {
    presetId: input.presetId,
    operations,
    totalHc: operations.reduce((sum, row) => sum + row.hc, 0),
  };
}

async function hold(input: {
  centralUserId: string;
  projectId: string;
  step: StepName;
  action: string;
  provider: string;
  hc: number;
}): Promise<string> {
  const reserved = (await reserveCentralHc({
    centralUserId: input.centralUserId,
    action: input.action,
    operation: "STUDIO_ACTION",
    provider: input.provider,
    jobId: input.projectId,
    idempotencyKey: `${input.projectId}:${input.step}`,
    overrideHc: input.hc,
  })) as { reservationId?: string };
  if (!reserved.reservationId) throw new Error("RESERVATION_ID_MISSING");
  return reserved.reservationId;
}

async function settle(centralUserId: string, reservationId: string, capture: boolean): Promise<void> {
  if (capture) {
    await captureCentralHc({
      centralUserId,
      reservationId,
      idempotencyKey: `capture:${reservationId}`,
    });
    return;
  }
  await releaseCentralHc({
    centralUserId,
    reservationId,
    idempotencyKey: `release:${reservationId}`,
  });
}

function workDir(projectId: string): string {
  const root = localCreativeFixtureEnabled()
    ? join(process.cwd(), ".local-media", "creative")
    : join(tmpdir(), "hc-creative");
  const dir = join(root, projectId);
  mkdirSync(dir, { recursive: true });
  return dir;
}

function timelineFor(state: CreativeCustomerState, spoken: string): SharedTimelineConsumption {
  const timeline = emptyTimeline();
  if (state.ambientPath) {
    timeline.ambient.push({
      kind: "ambient",
      sceneId: "red-carpet",
      characterId: null,
      startSeconds: 0,
      durationSeconds: 5,
      label: "event",
      assetUrl: state.ambientPath,
    });
  }
  if (state.shutterPath) {
    timeline.sfx.push({
      kind: "sfx",
      sceneId: "red-carpet",
      characterId: null,
      startSeconds: 2.2,
      durationSeconds: 0.2,
      label: "shutter",
      assetUrl: state.shutterPath,
    });
  }
  if (state.voicePath && spoken) {
    timeline.narration.push({
      kind: "narration",
      sceneId: "red-carpet",
      characterId: null,
      startSeconds: 1,
      durationSeconds: 0.6,
      label: spoken,
      assetUrl: state.voicePath,
    });
  }
  return timeline;
}

async function mix(state: CreativeCustomerState, spoken: string, failMontage: boolean): Promise<string> {
  if (!state.motionPath) throw new Error("MOTION_MISSING");
  const dir = workDir(state.idempotencyKey);
  const response = await requestWorkerCreativeTimeline({
    motionPath: state.motionPath,
    workDir: join(dir, "mix"),
    timeline: timelineFor(state, spoken),
    fail: failMontage,
  });
  if (!response.ok || typeof response.outputVideoPath !== "string") {
    throw new Error(String(response.code ?? "MONTAGE_FAILED"));
  }
  return response.outputVideoPath;
}

async function saveState(projectId: string, state: CreativeCustomerState, status: string): Promise<void> {
  await prisma.animationProject.update({
    where: { id: projectId },
    data: {
      status,
      studioHandoffJson: { creativeProduction: state } as Prisma.InputJsonValue,
    },
  });
}

export async function confirmCreativeCustomerProduction(input: {
  userId: string;
  centralUserId: string;
  presetId: string;
  name?: string;
  imageBytes?: Buffer | null;
  reusePreparedPlate?: boolean;
  reuseSounds?: boolean;
  generateSounds?: boolean;
  includeMusic?: boolean;
  idempotencyKey: string;
  change?: "name" | "music" | "background" | "volume" | null;
  sourceProjectId?: string | null;
  pauseAfter?: "image" | null;
  failAt?: "voice" | "montage" | null;
  libraryCharacterId?: string;
  voiceProfile?: string;
  pronunciations?: Array<{ spoken: string; audible: string }>;
  characterMotionPrompt?: string;
  requestText?: string;
  sourceMouth?: SourceMouth;
  sourceAngle?: SourceAngle;
  neutralMasterApproved?: boolean;
  additionalImages?: OpenAiImageEditReferenceImage[];
  referenceTrace?: Array<{ role: string; destination: string }>;
  approvalFingerprint?: string;
  correctionNote?: string;
}): Promise<{ projectId: string; state: CreativeCustomerState; status: string }> {
  const existingJob = await prisma.studioGenerationJob.findUnique({
    where: { ownerId_idempotencyKey: { ownerId: input.userId, idempotencyKey: input.idempotencyKey } },
  });
  if (existingJob?.metadataJson && typeof existingJob.metadataJson === "object") {
    const projectId = (existingJob.metadataJson as { projectId?: string }).projectId;
    if (projectId) {
      const project = await prisma.animationProject.findFirst({ where: { id: projectId, ownerId: input.userId } });
      const state = readState(project?.studioHandoffJson);
      if (project && state) return { projectId, state, status: project.status };
    }
  }

  const quote = quoteCreativeCustomerProduction({
    presetId: input.presetId,
    hasPortrait: Boolean(input.imageBytes?.length) || Boolean(input.reusePreparedPlate),
    name: input.name,
    reusePreparedPlate: input.reusePreparedPlate,
    reuseSounds: input.reuseSounds,
    generateSounds: input.generateSounds,
    includeMusic: input.includeMusic,
    change: input.change,
  });
  const previous = input.sourceProjectId
    ? await prisma.animationProject.findFirst({ where: { id: input.sourceProjectId, ownerId: input.userId } })
    : null;
  const previousState = readState(previous?.studioHandoffJson);
  const project = await prisma.animationProject.create({
    data: {
      ownerId: input.userId,
      title: getMotionActionPreset(input.presetId as MotionActionPresetId)?.title ?? input.presetId,
      status: "generating",
      projectType: "instant_premium",
      userPrompt: `creative-preset:${input.presetId}`,
      estimatedCredits: quote.totalHc,
      sourceProjectId: input.sourceProjectId ?? null,
    },
  });
  await prisma.studioGenerationJob.create({
    data: {
      ownerId: input.userId,
      capability: "RENDER",
      actionType: "motion_render",
      idempotencyKey: input.idempotencyKey,
      inputHash: input.idempotencyKey,
      creditCost: quote.totalHc,
      status: "generating",
      executionMode: "local_process",
      providerAdapter: "creative-preset",
      metadataJson: { projectId: project.id },
    },
  });
  const dir = workDir(project.id);
  const state: CreativeCustomerState = {
    presetId: input.presetId,
    name: input.name?.trim() ?? "",
    idempotencyKey: input.idempotencyKey,
    testMedia: true,
    quoteHc: quote.totalHc,
    preparedImagePath: previousState?.preparedImagePath ?? null,
    motionPath: previousState?.motionPath ?? null,
    voicePath: null,
    ambientPath: previousState?.ambientPath ?? null,
    shutterPath: previousState?.shutterPath ?? null,
    imageModel: null,
    motionImageUrl: previousState?.motionImageUrl ?? null,
    voiceText: null,
    imageBytesAttached: false,
    orchestratorInvoked: false,
    lipsyncSent: false,
    libraryCharacterId: input.libraryCharacterId,
    approvalFingerprint: input.approvalFingerprint,
    characterMotionPrompt: input.characterMotionPrompt,
    requestText: input.requestText,
    forwardPlan: inferForwardRequirements(input.requestText ?? ""),
    sourceMouth: input.sourceMouth,
    sourceAngle: input.sourceAngle,
    neutralMasterApproved: input.neutralMasterApproved,
    ...(() => {
      const image = decideImageCommercial({ hasSourceImage: Boolean(input.imageBytes?.length) });
      return {
        imageTechnicalOperation: image.technicalOperation,
        imageQuotedAction: image.quotedAction,
        imageMapping: image.mapping,
      };
    })(),
    referenceTrace: input.referenceTrace,
    correctionNote: input.correctionNote?.trim().slice(0, 400) ?? "",
    steps: {},
    versions: [],
  };
  if (input.imageBytes?.length) {
    const sourcePath = join(dir, "source.png");
    writeFileSync(sourcePath, input.imageBytes);
    await prisma.animationImage.create({
      data: { projectId: project.id, order: 0, fileName: "source.png", mimeType: "image/png", storageKey: sourcePath, previewUrl: sourcePath },
    });
  }

  const spoken = state.name ? `${state.name}, hier kijken!` : "";
  try {
    for (const operation of quote.operations) {
      if (operation.action === "motion") {
        const assessment = assessAnimationSource(state.forwardPlan ?? inferForwardRequirements(""), {
          mouth: state.sourceMouth,
          angle: state.sourceAngle,
          neutralMasterApproved: state.neutralMasterApproved,
        });
        if (!assessment.motionAllowed) {
          state.motionAllowed = false;
          state.steps.motion = { status: "skipped" };
          continue;
        }
      }
      const reservationId = operation.hc > 0
        ? await hold({
          centralUserId: input.centralUserId,
          projectId: project.id,
          step: operation.action,
          action: operation.action === "image" ? "image_generation" : operation.action === "motion" ? "motion_render_5s_720p_turbo" : operation.action === "voice" ? "voice_generation" : operation.action === "music" ? "music_generation" : "sfx_generation",
          // image_edit is pending. This reservation stays image_generation so the existing customer HC does not change.
          provider: operation.action === "motion" ? "vidu" : operation.action === "image" ? "openai" : "elevenlabs",
          hc: operation.hc,
        })
        : "";
      state.steps[operation.action] = { status: "succeeded", reservationId, captured: false };
      if (operation.action === "image") {
        const model = resolveLiveImageEditModel();
        const prompt = canonicalPresetInstructionBlock(getMotionActionPreset(input.presetId as MotionActionPresetId));
        const edited = await fetchOpenAiImageEdits({
          apiKey: "local-fixture",
          edit: {
            model,
            prompt: `${prompt} Keep the attached person. The plate is not a new identity. A location stays a location. Clothing stays clothing. A product stays a product. A vehicle stays a vehicle. Another attached person stays a separate character. ${input.characterMotionPrompt?.trim() ?? ""} ${animationReadyImageLines(state.forwardPlan ?? inferForwardRequirements(""))} ${input.correctionNote?.trim() ? `Customer correction: ${input.correctionNote.trim().slice(0, 400)}` : ""}`,
            size: "1024x1536",
            imageBuffer: input.imageBytes ?? Buffer.from("missing"),
            imageFilename: "customer.png",
            imageContentType: "image/png",
            additionalImages: input.additionalImages,
          },
        });
        const payload = (await edited.json()) as { data?: Array<{ b64_json?: string }> };
        const plate = Buffer.from(payload.data?.[0]?.b64_json ?? "", "base64");
        const platePath = join(dir, "prepared.png");
        writeFileSync(platePath, plate);
        state.preparedImagePath = platePath;
        state.imageModel = model;
        state.imageBytesAttached = (input.imageBytes?.length ?? 0) > 0;
        const image = await prisma.animationImage.create({
          data: { projectId: project.id, order: 1, fileName: "prepared.png", mimeType: "image/png", storageKey: platePath, previewUrl: platePath },
        });
        state.steps.image = { status: "succeeded", reservationId, captured: false, providerJobId: image.id };
      }
      if (operation.action === "motion") {
        const imageUrl = state.preparedImagePath ?? previousState?.preparedImagePath ?? "";
        if (!imageUrl) throw new Error("PREPARED_IMAGE_REQUIRED");
        const motion = await submitViduImageToVideo({
          imageUrl,
          prompt: [
            canonicalPresetInstructionBlock(getMotionActionPreset(input.presetId as MotionActionPresetId)),
            input.characterMotionPrompt?.trim() ?? "",
            lipsyncAwareMotionLines(state.forwardPlan ?? inferForwardRequirements("")),
          ].filter(Boolean).join("\n\n"),
          duration: 5,
          outputPath: join(dir, "motion.mp4"),
        });
        state.motionPath = motion.videoPath;
        state.motionImageUrl = motion.request.images[0];
        state.steps.motion = { ...state.steps.motion!, providerJobId: motion.providerJobId };
      }
      if (operation.action === "voice") {
        if (input.failAt === "voice") {
          if (reservationId) await settle(input.centralUserId, reservationId, false);
          state.steps.voice = { status: "failed", reservationId, captured: false };
          throw new Error("VOICE_FAILED");
        }
        const voiceProfile = input.voiceProfile?.trim() || "warm_narrator";
        const request = buildVoiceRequest({
          script: spoken,
          voiceProfile,
          voiceLanguage: "nl",
          narrationMode: "background",
          emotion: "warm",
          pronunciations: input.pronunciations?.length
            ? input.pronunciations
            : [{ spoken: state.name, audible: state.name }],
        });
        const speech = await synthesizeElevenLabsSpeech({ request, voiceProfile });
        const voicePath = join(dir, "voice.m4a");
        writeFileSync(voicePath, speech.audioBuffer);
        state.voicePath = voicePath;
        state.voiceText = request.text;
      }
      if (operation.action === "ambience" || operation.action === "shutter") {
        const sound = await generateElevenLabsSfx({
          prompt: operation.action === "ambience" ? "event room tone" : "camera shutter",
          durationSeconds: operation.action === "ambience" ? 5 : 0.2,
        });
        const soundPath = join(dir, `${operation.action}.m4a`);
        writeFileSync(soundPath, sound.audioBuffer);
        if (operation.action === "ambience") state.ambientPath = soundPath;
        else state.shutterPath = soundPath;
      }
      if (reservationId) await settle(input.centralUserId, reservationId, true);
      state.steps[operation.action] = { ...state.steps[operation.action]!, captured: true, status: "succeeded" };
      await saveState(project.id, state, "generating");
      if (input.pauseAfter === "image" && operation.action === "image") {
        return { projectId: project.id, state, status: "generating" };
      }
    }

    if (input.reuseSounds && !state.ambientPath) {
      const { spawnSync } = await import("node:child_process");
      const ambientPath = join(dir, "reused-room.m4a");
      const shutterPath = join(dir, "reused-shutter.m4a");
      spawnSync("ffmpeg", ["-y", "-f", "lavfi", "-i", "sine=frequency=180:duration=5:sample_rate=44100", "-c:a", "aac", ambientPath]);
      spawnSync("ffmpeg", ["-y", "-f", "lavfi", "-i", "sine=frequency=2400:duration=0.12:sample_rate=44100", "-c:a", "aac", shutterPath]);
      state.ambientPath = ambientPath;
      state.shutterPath = shutterPath;
    }

    const scene = {
      sceneId: "creative",
      order: 1,
      action: canonicalPresetInstructionBlock(getMotionActionPreset(input.presetId as MotionActionPresetId)),
      camera: "follow",
      durationSeconds: 5,
      characters: [{ id: "customer-main" }],
      characterBlocking: { isNarratorScene: true, activeSpeakerId: null },
      voiceSegment: spoken ? { text: spoken, characterId: null } : undefined,
      emotion: "warm",
    } as unknown as MotionHandoffScene;
    const execution = assembleOrchestratorExecutionFromHandoff({ scenes: [scene] });
    state.orchestratorInvoked = execution.scenes.length === 1;
    state.lipsyncSent = execution.scenes.some((row) => row.lipsyncService.send);

    const mixed = await mix(state, spoken, input.failAt === "montage");
    const versionNumber = (previousState?.versions.length ?? 0) + state.versions.length + 1;
    const versionPath = join(dir, `version-${versionNumber}.mp4`);
    const { copyFileSync } = await import("node:fs");
    copyFileSync(mixed, versionPath);
    const sourceImage = await prisma.animationImage.findFirst({ where: { projectId: project.id }, orderBy: { order: "desc" } });
    const version = await prisma.projectRenderVersion.create({
      data: {
        projectId: project.id,
        renderVersionNumber: versionNumber,
        kind: input.change ? "text_rerender" : "initial",
        status: "completed",
        sourceImageSetId: sourceImage?.id ?? project.id,
        isDefault: true,
        finalVideoUrl: `/api/studio/creative-production/media?projectId=${project.id}&version=${versionNumber}`,
        promptSnapshot: {
          presetId: input.presetId,
          testMedia: true,
          libraryCharacterId: input.libraryCharacterId ?? null,
          motionImages: 1,
          characterMotionPrompt: input.characterMotionPrompt?.trim() || null,
        },
        storyboardSnapshot: { spoken },
        settingsSnapshot: { quoteHc: quote.totalHc, change: input.change ?? null },
        versionNote: input.change ?? "Eerste versie",
        completedAt: new Date(),
      },
    });
    state.versions.push({ versionId: version.id, number: versionNumber, path: versionPath, hc: quote.totalHc });
    await saveState(project.id, state, "completed");
    await prisma.studioGenerationJob.update({
      where: { ownerId_idempotencyKey: { ownerId: input.userId, idempotencyKey: input.idempotencyKey } },
      data: { status: "succeeded", chargeFinalized: true, completedAt: new Date(), creditsCharged: quote.totalHc },
    });
    return { projectId: project.id, state, status: "completed" };
  } catch (error) {
    await saveState(project.id, state, "failed");
    await prisma.studioGenerationJob.update({
      where: { ownerId_idempotencyKey: { ownerId: input.userId, idempotencyKey: input.idempotencyKey } },
      data: {
        status: "failed",
        errorMessageSafe: "De video is niet afgerond. Afgeronde stappen blijven bewaard.",
        failedAt: new Date(),
      },
    });
    if (input.failAt === "montage") {
      return { projectId: project.id, state, status: "failed" };
    }
    throw error;
  }
}

export async function resumeCreativeCustomerProduction(input: {
  userId: string;
  centralUserId: string;
  projectId: string;
}): Promise<{ projectId: string; state: CreativeCustomerState; status: string }> {
  const project = await prisma.animationProject.findFirst({ where: { id: input.projectId, ownerId: input.userId } });
  const state = readState(project?.studioHandoffJson);
  if (!project || !state) throw new Error("PROJECT_NOT_FOUND");
  if (project.status === "completed") return { projectId: project.id, state, status: project.status };
  const preparation = assessAnimationSource(state.forwardPlan ?? inferForwardRequirements(""), {
    mouth: state.sourceMouth,
    angle: state.sourceAngle,
    neutralMasterApproved: state.neutralMasterApproved,
  });
  if (!preparation.motionAllowed) throw new Error("MOTION_PREPARATION_REQUIRED");
  if (state.sceneDecision === "rejected" || state.motionAllowed === false || state.sceneDecision === "pending") {
    throw new Error(state.sceneDecision === "rejected" ? "SCENE_REJECTED" : "APPROVAL_REQUIRED");
  }
  if (state.steps.image?.status !== "succeeded" && !state.preparedImagePath && !state.motionPath) {
    throw new Error("RESUME_NOT_READY");
  }
  return confirmCreativeCustomerProduction({
    userId: input.userId,
    centralUserId: input.centralUserId,
    presetId: state.presetId,
    name: state.name,
    reusePreparedPlate: true,
    reuseSounds: true,
    characterMotionPrompt: state.characterMotionPrompt,
    requestText: state.requestText,
    sourceMouth: state.sourceMouth,
    sourceAngle: state.sourceAngle,
    neutralMasterApproved: state.neutralMasterApproved,
    idempotencyKey: `${state.idempotencyKey}:resume`,
    sourceProjectId: project.id,
  });
}

export async function holdSceneForApproval(input: {
  userId: string;
  projectId: string;
  fingerprint: string;
  trace: Array<{ role: string; destination: string }>;
}): Promise<CreativeCustomerState> {
  const project = await prisma.animationProject.findFirst({ where: { id: input.projectId, ownerId: input.userId } });
  const state = readState(project?.studioHandoffJson);
  if (!project || !state?.preparedImagePath) throw new Error("SCENE_NOT_READY");
  state.sceneDecision = "pending";
  state.motionAllowed = false;
  state.approvalFingerprint = input.fingerprint;
  state.referenceTrace = input.trace;
  await saveState(project.id, state, "generating");
  return state;
}

export async function decidePreparedScene(input: {
  userId: string;
  projectId: string;
  decision: "approved" | "rejected";
  fingerprint: string;
  correctionNote?: string;
}): Promise<CreativeCustomerState> {
  const project = await prisma.animationProject.findFirst({ where: { id: input.projectId, ownerId: input.userId } });
  const state = readState(project?.studioHandoffJson);
  if (!project || !state) throw new Error("PROJECT_NOT_FOUND");
  if (state.approvalFingerprint && state.approvalFingerprint !== input.fingerprint) {
    throw new Error("STALE_APPROVAL");
  }
  if (state.steps.motion?.captured) throw new Error("MOTION_ALREADY_CAPTURED");
  const preparation = assessAnimationSource(state.forwardPlan ?? inferForwardRequirements(""), {
    mouth: state.sourceMouth,
    angle: state.sourceAngle,
    neutralMasterApproved: state.neutralMasterApproved,
  });
  state.sceneDecision = input.decision;
  state.motionAllowed = input.decision === "approved" && preparation.motionAllowed;
  state.correctionNote = input.correctionNote?.slice(0, 500) ?? "";
  await saveState(project.id, state, input.decision === "approved" ? "generating" : "needs_action");
  return state;
}
