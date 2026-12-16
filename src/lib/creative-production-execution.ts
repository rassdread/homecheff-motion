/**
 * Runs a confirmed creative quote through the existing request builders.
 * External providers and the wallet are not called. FFmpeg writes a local file.
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { selectReusableCue } from "@/lib/creative-reusable-audio";
import { planScenePreparation } from "@/lib/creative-scene-preparation";
import type { CreativeConfirmation, CreativeQuote } from "@/lib/creative-production-quote";
import { planCreativeTiming } from "@/lib/creative-production-timing";
import { buildVoiceRequest } from "@/lib/elevenlabs-voice";
import { canonicalPresetInstructionBlock } from "@/lib/motion-preset-engine-orchestrator";
import { getMotionActionPreset } from "@/lib/motion-action-presets";
import { prepareOpenAiImageGenerationsBody, resolveLiveImageModel } from "@/lib/openai-image-generation";
import { assembleOrchestratorExecutionFromHandoff } from "@/lib/studio-orchestrator-execution";
import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import { buildViduImageToVideoRequestBody } from "@/lib/vidu-image-to-video-request";
import type { MotionHandoffScene } from "@/types/motion-handoff-payload";

const IMAGE_HC = STUDIO_NL_HC_ACTION_TARGETS.image_generation;
const MOTION_HC = STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo;
const VOICE_HC = STUDIO_NL_HC_ACTION_TARGETS.voice_generation;
const SFX_HC = STUDIO_NL_HC_ACTION_TARGETS.sfx_generation;
const MUSIC_HC = STUDIO_NL_HC_ACTION_TARGETS.music_generation;

export type CreativeProductionVersion = {
  versionId: string;
  outputPath: string;
  durationSeconds: number;
  channels: number;
  reusedAssetIds: string[];
  capturedHc: number;
  testMedia: true;
};

export type CreativeProductionRun = {
  status: "ready" | "failed" | "rejected";
  customerStatus: "Klaar" | "Mislukt" | "Actie nodig";
  providerCalls: 0;
  walletReservations: 0;
  hcConsumed: 0;
  orchestratorInvoked: boolean;
  imageRequest: Record<string, unknown> | null;
  motionRequest: ReturnType<typeof buildViduImageToVideoRequestBody> | null;
  voiceRequest: ReturnType<typeof buildVoiceRequest> | null;
  lipsyncSent: boolean;
  financial: { reservedHc: number; capturedHc: number; releasedHc: number };
  versions: CreativeProductionVersion[];
  activeVersionId: string | null;
  motionAssetId: string | null;
  preparedAssetId: string | null;
  identityAssetId: string;
};

type StoredRun = CreativeProductionRun & { idempotencyKey: string };

const runs = new Map<string, StoredRun>();

export function resetCreativeProductionRuns(): void {
  runs.clear();
}

function run(command: string, args: string[]): void {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr || `${command} failed`);
}

function probe(path: string): { durationSeconds: number; channels: number } {
  const probeResult = spawnSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration:stream=codec_type,channels", "-of", "json", path],
    { encoding: "utf8" }
  );
  if (probeResult.status !== 0) throw new Error(probeResult.stderr || "ffprobe failed");
  const parsed = JSON.parse(probeResult.stdout) as {
    format?: { duration?: string };
    streams?: { codec_type?: string; channels?: number }[];
  };
  const durationSeconds = Number(parsed.format?.duration ?? 0);
  const channels = parsed.streams?.find((stream) => stream.codec_type === "audio")?.channels ?? 0;
  if (durationSeconds <= 0 || durationSeconds > 30) throw new Error(`Bad duration ${durationSeconds}`);
  return { durationSeconds, channels };
}

function hashFile(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

export function executeConfirmedCreativeProduction(input: {
  confirmation: CreativeConfirmation;
  quote: CreativeQuote;
  idempotencyKey: string;
  outputDir: string;
  identityAssetId: string;
  environmentAssetId?: string | null;
  name?: string;
  reusePreparedPlate?: boolean;
  reuseSounds?: boolean;
  generateSounds?: boolean;
  includeMusic?: boolean;
  change?: "name" | "music" | "background" | null;
  previousMotionPath?: string | null;
  failAt?: "preparation" | "motion" | "voice" | "montage" | null;
}): CreativeProductionRun {
  const existing = runs.get(input.idempotencyKey);
  if (existing) return existing;
  mkdirSync(input.outputDir, { recursive: true });

  const refused = input.confirmation.status !== "authorized_mock" && input.confirmation.status !== "duplicate";
  if (refused || input.confirmation.hcConsumed !== 0) {
    const rejected: CreativeProductionRun = emptyRun(input.identityAssetId, "rejected", "Actie nodig");
    runs.set(input.idempotencyKey, { ...rejected, idempotencyKey: input.idempotencyKey });
    return rejected;
  }

  const preset = getMotionActionPreset("red_carpet_moment");
  const prompt = canonicalPresetInstructionBlock(preset);
  const name = input.name?.trim() ?? "";
  const spoken = name ? `${name}, hier kijken!` : "";
  const preparation = planScenePreparation({
    identityAssetId: input.identityAssetId,
    environmentAssetId: input.environmentAssetId ?? "fixture-red-carpet-location",
    identityAlreadyPrepared: Boolean(input.reusePreparedPlate),
  });
  const needsImage = preparation.route === "prepare_then_img2video" && !input.reusePreparedPlate && input.change !== "name" && input.change !== "music";
  const needsMotion = input.change !== "name" && input.change !== "music";
  const needsVoice = spoken.length > 0 && input.change !== "music";
  const soundCount = input.generateSounds ? 2 : 0;
  const musicCount = input.includeMusic ? 1 : 0;
  const reservedHc =
    (needsImage ? IMAGE_HC : 0) +
    (needsMotion ? MOTION_HC : 0) +
    (needsVoice ? VOICE_HC : 0) +
    soundCount * SFX_HC +
    musicCount * MUSIC_HC;

  if (input.quote.hc < reservedHc && input.change == null) {
    const rejected = emptyRun(input.identityAssetId, "rejected", "Actie nodig");
    runs.set(input.idempotencyKey, { ...rejected, idempotencyKey: input.idempotencyKey });
    return rejected;
  }

  const imageRequest = needsImage
    ? prepareOpenAiImageGenerationsBody({
        model: resolveLiveImageModel(),
        size: "1024x1536",
        prompt: [
          prompt,
          `Identity reference ${input.identityAssetId} stays the same person.`,
          "Environment reference is the red carpet. Do not copy the face onto photographers.",
          "The prepared plate is not a new identity.",
        ].join(" "),
      })
    : null;

  if (input.failAt === "preparation") {
    return storeFailure(input, reservedHc, 0, imageRequest, null, null);
  }

  const plateId = input.reusePreparedPlate ? input.identityAssetId : preparation.motionImageAssetId;
  const motionRequest = needsMotion
    ? buildViduImageToVideoRequestBody({
        imageUrl: `fixture://${plateId}`,
        prompt,
        duration: 5,
      })
    : null;
  if (motionRequest && motionRequest.images[0] === `fixture://${input.identityAssetId}` && needsImage) {
    throw new Error("Motion received the original selfie after a prepared plate was required.");
  }
  if (input.failAt === "motion") return storeFailure(input, reservedHc, needsImage ? IMAGE_HC : 0, imageRequest, motionRequest, null);

  const voiceRequest = needsVoice
    ? buildVoiceRequest({
        script: spoken,
        voiceProfile: "warm_narrator",
        voiceLanguage: "nl",
        narrationMode: "background",
        emotion: "warm",
        pronunciations: [{ spoken: name, audible: name }],
      })
    : null;
  if (input.failAt === "voice") {
    return storeFailure(input, reservedHc, (needsImage ? IMAGE_HC : 0) + (needsMotion ? MOTION_HC : 0), imageRequest, motionRequest, voiceRequest);
  }

  const scene = {
    sceneId: "red-carpet",
    order: 1,
    action: prompt,
    camera: preset?.motionSettings.cameraMotion ?? "",
    durationSeconds: 5,
    characters: [{ id: "customer-main" }],
    characterBlocking: { isNarratorScene: true, activeSpeakerId: null },
    voiceSegment: spoken ? { text: spoken, characterId: null } : undefined,
    emotion: "warm",
  } as unknown as MotionHandoffScene;
  const execution = assembleOrchestratorExecutionFromHandoff({ scenes: [scene] });
  const lipsyncSent = execution.scenes.some((row) => row.lipsyncService.send);

  const ambience = input.reuseSounds || input.generateSounds ? selectReusableCue("fixture-event-ambience") : null;
  const shutter = input.reuseSounds || input.generateSounds ? selectReusableCue("fixture-camera-shutter") : null;
  const timing = planCreativeTiming({
    durationSeconds: 5,
    segments: 1,
    spokenSeconds: spoken ? 1.2 : 0,
    nextHasSpeech: false,
    previousHasSpeech: Boolean(spoken),
  });

  const motionPath = join(input.outputDir, "motion.mp4");
  if (needsMotion || !input.previousMotionPath) {
    run("ffmpeg", ["-y", "-f", "lavfi", "-i", "color=c=0x143028:s=320x180:d=5", "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", motionPath]);
  }
  const sourceMotion = needsMotion || !input.previousMotionPath ? motionPath : input.previousMotionPath;
  if (!sourceMotion || !existsSync(sourceMotion)) throw new Error("Motion asset missing");

  if (input.failAt === "montage") {
    return storeFailure(
      input,
      reservedHc,
      (needsImage ? IMAGE_HC : 0) + (needsMotion ? MOTION_HC : 0) + (needsVoice ? VOICE_HC : 0),
      imageRequest,
      motionRequest,
      voiceRequest
    );
  }

  const versionId = `red-carpet-${runs.size + 1}`;
  const outputPath = join(input.outputDir, `${versionId}.mp4`);
  const namePath = join(input.outputDir, `${versionId}-name.m4a`);
  const roomPath = join(input.outputDir, `${versionId}-room.m4a`);
  if (spoken) {
    run("ffmpeg", ["-y", "-f", "lavfi", "-i", "sine=frequency=523:duration=0.6:sample_rate=44100", "-c:a", "aac", namePath]);
  }
  if (ambience && shutter) {
    run("ffmpeg", [
      "-y",
      "-f", "lavfi", "-i", "sine=frequency=180:duration=5:sample_rate=44100",
      "-f", "lavfi", "-i", "sine=frequency=2400:duration=0.08:sample_rate=44100",
      "-filter_complex", "[0:a]aformat=channel_layouts=stereo[room];[1:a]aformat=channel_layouts=stereo,adelay=2200|2200[click];[room][click]amix=inputs=2:duration=first:dropout_transition=0[a]",
      "-map", "[a]", "-c:a", "aac", roomPath,
    ]);
  } else if (ambience) {
    run("ffmpeg", ["-y", "-f", "lavfi", "-i", "sine=frequency=180:duration=5:sample_rate=44100", "-c:a", "aac", roomPath]);
  }
  const delayMs = Math.round((spoken ? 1 : 0) * 1000);
  const filter = spoken && ambience
    ? `[1:a]aformat=channel_layouts=stereo,volume=0.25[room];[2:a]aformat=channel_layouts=stereo,adelay=${delayMs}|${delayMs}[name];[room][name]amix=inputs=2:duration=first:dropout_transition=0[a]`
    : spoken
      ? `[1:a]aformat=channel_layouts=stereo,adelay=${delayMs}|${delayMs}[a]`
      : ambience
        ? `[1:a]aformat=channel_layouts=stereo,volume=0.25[a]`
        : "";
  const args = ["-y", "-i", sourceMotion];
  if (ambience) args.push("-i", roomPath);
  if (spoken) args.push("-i", namePath);
  if (filter) {
    args.push("-filter_complex", filter, "-map", "0:v", "-map", "[a]");
  } else {
    args.push("-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-map", "0:v", "-map", "1:a", "-shortest");
  }
  args.push("-t", String(timing.clipSeconds), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", outputPath);
  run("ffmpeg", args);
  const media = probe(outputPath);
  const capturedHc = reservedHc;
  const version: CreativeProductionVersion = {
    versionId,
    outputPath,
    durationSeconds: media.durationSeconds,
    channels: media.channels,
    reusedAssetIds: [
      ...(needsMotion ? [] : [sourceMotion]),
      ...(ambience && !input.generateSounds ? [ambience.id] : []),
      ...(shutter && !input.generateSounds ? [shutter.id] : []),
    ],
    capturedHc,
    testMedia: true,
  };
  const result: CreativeProductionRun = {
    status: "ready",
    customerStatus: "Klaar",
    providerCalls: 0,
    walletReservations: 0,
    hcConsumed: 0,
    orchestratorInvoked: execution.scenes.length === 1,
    imageRequest,
    motionRequest,
    voiceRequest,
    lipsyncSent,
    financial: { reservedHc, capturedHc, releasedHc: 0 },
    versions: [version],
    activeVersionId: versionId,
    motionAssetId: sourceMotion,
    preparedAssetId: plateId,
    identityAssetId: input.identityAssetId,
  };
  void timing;
  runs.set(input.idempotencyKey, { ...result, idempotencyKey: input.idempotencyKey });
  return result;
}

function emptyRun(identityAssetId: string, status: CreativeProductionRun["status"], customerStatus: CreativeProductionRun["customerStatus"]): CreativeProductionRun {
  return {
    status,
    customerStatus,
    providerCalls: 0,
    walletReservations: 0,
    hcConsumed: 0,
    orchestratorInvoked: false,
    imageRequest: null,
    motionRequest: null,
    voiceRequest: null,
    lipsyncSent: false,
    financial: { reservedHc: 0, capturedHc: 0, releasedHc: 0 },
    versions: [],
    activeVersionId: null,
    motionAssetId: null,
    preparedAssetId: null,
    identityAssetId,
  };
}

function storeFailure(
  input: { idempotencyKey: string; identityAssetId: string },
  reservedHc: number,
  capturedHc: number,
  imageRequest: Record<string, unknown> | null,
  motionRequest: CreativeProductionRun["motionRequest"],
  voiceRequest: CreativeProductionRun["voiceRequest"]
): CreativeProductionRun {
  const result: CreativeProductionRun = {
    ...emptyRun(input.identityAssetId, "failed", "Mislukt"),
    imageRequest,
    motionRequest,
    voiceRequest,
    financial: { reservedHc, capturedHc, releasedHc: Math.max(0, reservedHc - capturedHc) },
  };
  runs.set(input.idempotencyKey, { ...result, idempotencyKey: input.idempotencyKey });
  return result;
}

export function creativeProductionStatus(idempotencyKey: string): CreativeProductionRun | null {
  return runs.get(idempotencyKey) ?? null;
}

export function motionFileHash(path: string): string {
  return hashFile(path);
}
