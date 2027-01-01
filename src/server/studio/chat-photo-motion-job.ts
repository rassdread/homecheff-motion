import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Prisma, StudioGenerationJob } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { LIVE_PRODUCTION_CAPABILITY } from "@/lib/studio-live-queue";
import { activeActionHc, quoteMotionProjectHc } from "@/lib/studio-production-price-catalog";
import { generateElevenLabsSfx } from "@/lib/elevenlabs-music-sfx";
import { fitPlateToSourceRatio, preparePresetScenePlate } from "@/server/studio/chat-preset-plate";
import sharp from "sharp";
import { q3Turbo1080Quote } from "@/lib/studio-2-vidu-quote";
import { resolveFfmpegBinaries } from "@/lib/ffmpeg/resolve-app-ffmpeg";
import { paidLiveGenerationAllowed } from "@/lib/studio-live-paid-gate";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { isPrivateBlobConfigured, uploadCustomerMediaBlob } from "@/lib/vercel-blob-config";
import { isViduRealCallsEnabled } from "@/server/video-providers/vidu-config";
import { ViduVideoProvider } from "@/server/video-providers/vidu";
import { getViduCreditBalance } from "@/server/video-providers/vidu-credits";
import { reserveLiveCustomerHc, settleLiveCustomerHc } from "@/server/studio/live-customer-hc";
import { boundedMedia, privateChatPhoto, type ChatPhotoMotionQuote } from "@/server/studio/chat-photo-motion-quote";
import { mixPresetSoundtrackOntoVideo } from "@/server/studio/chat-preset-soundtrack-mix";
import { isHcCentralAdapterReady } from "@/server/studio-account/hc-central-adapter";

export const CHAT_PHOTO_MOTION_ADAPTER = "studio-chat-photo-motion-v1";

export function chatPhotoMotionWorkerReady() {
  return !process.env.VERCEL && process.env.LIVE_PRODUCTION_POLLER !== "0" &&
    process.env.LIVE_PRODUCTION_POLLER !== "local" && paidLiveGenerationAllowed("motion", null) &&
    isViduRealCallsEnabled() && Boolean(process.env.VIDU_API_KEY?.trim()) &&
    isPrivateBlobConfigured() && isHcCentralAdapterReady() && !localCreativeFixtureEnabled() &&
    (activeActionHc("motion_render_5s_1080p_turbo") ?? 0) > 0;
}

export async function enqueueChatPhotoMotion(ownerId: string, quote: ChatPhotoMotionQuote) {
  const idempotencyKey = `chat-photo-motion:${quote.hash}`;
  const row = await prisma.studioGenerationJob.upsert({
    where: { ownerId_idempotencyKey: { ownerId, idempotencyKey } },
    update: {},
    create: {
      ownerId, idempotencyKey, capability: LIVE_PRODUCTION_CAPABILITY, actionType: "MOTION_RENDER",
      status: "queued", executionMode: "async_poll", providerAdapter: CHAT_PHOTO_MOTION_ADAPTER,
      inputHash: quote.hash, inputSnapshotJson: quote, creditCost: quote.priceHc,
    },
  });
  return { ok: true, queued: true, jobId: row.id, projectId: row.id, status: row.status };
}

export async function readChatPhotoMotion(ownerId: string, id: string) {
  const row = await prisma.studioGenerationJob.findFirst({ where: { ownerId, id, providerAdapter: CHAT_PHOTO_MOTION_ADAPTER } });
  if (!row) return null;
  const complete = row.status === "succeeded";
  const meta = (row.metadataJson ?? {}) as { phase?: string };
  return {
    ok: true, status: complete ? "completed" : row.status === "failed" ? "failed" : "animating",
    phase: complete ? "ready" : row.status === "failed" ? "failed" : meta.phase ?? (row.providerJobId ? "video" : "received"),
    projectId: row.id,
    videoUrl: complete ? motionMediaUrl(row.id) : null,
    hcReserved: row.creditsReserved, hcConsumed: row.creditsCharged, code: row.errorCode || null,
  };
}

const motionMediaUrl = (id: string) => `/api/studio/creative-production/media?projectId=${encodeURIComponent(id)}&version=1`;
const exec = promisify(execFile);

async function checkMotionVideo(bytes: Buffer, quote: ChatPhotoMotionQuote, ratio: number, allowAudio = false) {
  const bins = await resolveFfmpegBinaries();
  if (!bins.ffprobeExists) throw new Error("MOTION_RESULT_UNREADABLE");
  const dir = await mkdtemp(join(tmpdir(), "studio-motion-"));
  try {
    const file = join(dir, "clip.mp4");
    await writeFile(file, bytes);
    const { stdout } = await exec(bins.ffprobePath, ["-v", "error", "-protocol_whitelist", "file",
      "-show_entries", "stream=codec_type,width,height:format=duration,format_name", "-of", "json", file], { timeout: 15_000 });
    const result = JSON.parse(stdout) as {
      streams?: Array<{ codec_type: string; width: number; height: number }>;
      format?: { duration: string; format_name: string };
    };
    const video = result.streams?.find((stream) => stream.codec_type === "video");
    const duration = Number(result.format?.duration);
    if (!video || !result.format?.format_name.split(",").includes("mp4") || !Number.isFinite(duration) ||
        Math.abs(duration - quote.durationSeconds) > 0.1 || (!allowAudio && result.streams?.some((stream) => stream.codec_type === "audio")) ||
        (allowAudio && !result.streams?.some((stream) => stream.codec_type === "audio")) ||
        Math.min(video.width, video.height) < 1072 || Math.abs(video.width / video.height / ratio - 1) > 0.02) {
      throw new Error("MOTION_RESULT_UNREADABLE");
    }
    return { width: video.width, height: video.height, duration };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

type Output = Awaited<ReturnType<typeof checkMotionVideo>> & { url: string };
type Checkpoint = {
  submitStarted?: boolean;
  output?: Output;
  ratio?: number;
  terminalError?: string;
  phase?: "received" | "prepare" | "video" | "audio" | "montage" | "ready";
  plateUrl?: string;
  plateHash?: string;
};

async function motionDurationShortfall(bytes: Buffer, durationSeconds: number): Promise<number> {
  const bins = await resolveFfmpegBinaries();
  const dir = await mkdtemp(join(tmpdir(), "studio-motion-duration-"));
  try {
    const file = join(dir, "clip.mp4");
    await writeFile(file, bytes);
    const { stdout } = await exec(bins.ffprobePath, ["-v", "error", "-show_entries", "format=duration", "-of", "json", file], { timeout: 15_000 });
    const duration = Number((JSON.parse(stdout) as { format?: { duration?: string } }).format?.duration);
    return Number.isFinite(duration) ? durationSeconds - duration : durationSeconds;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function padMotionDuration(bytes: Buffer, durationSeconds: number): Promise<Buffer> {
  const bins = await resolveFfmpegBinaries();
  const dir = await mkdtemp(join(tmpdir(), "studio-motion-pad-"));
  try {
    const input = join(dir, "in.mp4");
    const output = join(dir, "out.mp4");
    await writeFile(input, bytes);
    await exec(bins.ffmpegPath, ["-y", "-i", input, "-vf", `tpad=stop_mode=clone:stop_duration=${durationSeconds}`, "-t", String(durationSeconds), "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", output], { timeout: 30_000 });
    const { readFile } = await import("node:fs/promises");
    return await readFile(output);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function expectedPresetHc(quote: ChatPhotoMotionQuote): number | null {
  if (!quote.presetId) return quoteMotionProjectHc({ resolution: "1080p", durationSeconds: quote.durationSeconds });
  const motion = activeActionHc("motion_render_8s_1080p_turbo");
  if (motion == null) return null;
  let total = motion;
  if (quote.preparePlate) {
    const plate = activeActionHc("image_generation");
    if (plate == null) return null;
    total += plate;
  }
  if (quote.ambiencePrompt) {
    const sfx = activeActionHc("sfx_generation");
    if (sfx == null) return null;
    total += sfx;
  }
  return total;
}

const motionServices = {
  db: prisma,
  ready: chatPhotoMotionWorkerReady,
  photo: privateChatPhoto,
  balance: getViduCreditBalance,
  reserve: reserveLiveCustomerHc,
  settle: settleLiveCustomerHc,
  provider: () => new ViduVideoProvider(),
  inspect: checkMotionVideo,
  mix: mixPresetSoundtrackOntoVideo,
  upload: uploadCustomerMediaBlob,
};

/** Reclaiming a job may resume polling or billing, but can never submit twice. */
export async function runChatPhotoMotionJob(job: StudioGenerationJob, services = motionServices) {
  const { id, ownerId } = job;
  const { db } = services;
  const quote = job.inputSnapshotJson as ChatPhotoMotionQuote;
  let state = (job.metadataJson ?? {}) as Checkpoint;
  let reservationId = job.creditReservationId;
  const claim = { id, status: "generating", attempt: job.attempt + 1 };
  async function save(data: Prisma.StudioGenerationJobUpdateManyMutationInput, next = state) {
    const updated = await db.studioGenerationJob.updateMany({ where: claim, data: { ...data, metadataJson: next } });
    if (updated.count !== 1) throw new Error("JOB_CLAIM_LOST");
    state = next;
  }
  async function fail(code: string) {
    await save({}, { ...state, terminalError: code });
    if (reservationId) await services.settle({ userId: ownerId, reservationId, capture: false });
    await save({ status: "failed", errorCode: code, failedAt: new Date(), creditsReserved: 0 });
  }
  if (state.terminalError) return fail(state.terminalError);
  if (!state.output && Date.now() - job.createdAt.getTime() > 45 * 60_000) return fail("MOTION_TIMED_OUT");
  if (!state.output && !services.ready()) return fail("PAID_VIDEO_UNAVAILABLE");

  const provider = services.provider();
  if (!job.providerJobId) {
    if (state.submitStarted) return fail("VIDU_SUBMISSION_UNCONFIRMED");
    const expectedHc = expectedPresetHc(quote);
    if (expectedHc !== quote.priceHc) return fail("QUOTE_CHANGED");
    const source = await services.photo(ownerId, quote.imageId).catch(() => null);
    if (!source || quote.sourceHash !== source.sourceHash) return fail("MOTION_PHOTO_CHANGED");
    await save({}, { ...state, phase: quote.preparePlate ? "prepare" : "video" });
    let jpeg = await source.image.rotate().jpeg({ quality: 90 }).toBuffer().catch(() => null);
    if (quote.preparePlate && quote.platePrompt) {
      const plate = await preparePresetScenePlate({
        ownerId, imageId: quote.imageId, prompt: quote.platePrompt, extraImageIds: quote.extraImageIds,
      }).catch(() => null);
      if (!plate) return fail("PRESET_PLATE_UNAVAILABLE");
      jpeg = await fitPlateToSourceRatio(plate, source.ratio).catch(() => plate);
      const storedPlate = await services.upload({
        pathname: `production/${ownerId}/${id}/plate.jpg`, body: jpeg, contentType: "image/jpeg",
        addRandomSuffix: false, allowOverwrite: true, context: { uploadTarget: "studio-chat-motion", provider: "vercel_blob" },
      });
      await save({}, { ...state, phase: "video", plateUrl: storedPlate.url });
    }
    if (!jpeg || jpeg.length >= 10 * 1024 * 1024) return fail("MOTION_PHOTO_REQUIRED");
    const startMeta = await sharp(jpeg).metadata().catch(() => null);
    const startRatio = startMeta?.width && startMeta.height ? startMeta.width / startMeta.height : source.ratio;
    const balance = await services.balance({ bypassCache: true });
    if (!balance.ok || balance.credits == null || balance.credits < q3Turbo1080Quote(quote.durationSeconds).credits) return fail("MOTION_CAPACITY_UNAVAILABLE");
    const account = await db.user.findUnique({ where: { id: ownerId }, select: { centralUserId: true, isActive: true } });
    if (!account?.centralUserId || !account.isActive) return fail("MOTION_ACCOUNT_UNAVAILABLE");
    if (!reservationId) {
      const reserved = await services.reserve({
        userId: ownerId, projectId: id, quoteHash: quote.hash, totalHc: quote.priceHc, centralOnly: true,
      }).catch((error: unknown) => {
        if (error instanceof Error && error.message === "INSUFFICIENT_HC") return null;
        throw error;
      });
      if (!reserved) return fail("INSUFFICIENT_HC");
      reservationId = reserved.reservationId;
      await save({ creditReservationId: reservationId, creditsReserved: quote.priceHc });
    }
    await save({}, { ...state, submitStarted: true, ratio: startRatio });
    const providerJobId = await provider.createImageToVideoJob({
      imageUrl: `data:image/jpeg;base64,${jpeg.toString("base64")}`, prompt: quote.prompt, duration: quote.durationSeconds,
    }).catch(() => null);
    if (!providerJobId) return fail("VIDU_SUBMISSION_UNCONFIRMED");
    await save({ status: "queued", providerJobId, errorCode: "" });
    return;
  }

  if (!state.output) {
    const result = await provider.getVideoJobStatus(job.providerJobId);
    if (result.status === "failed") return fail("MOTION_PROVIDER_FAILED");
    if (result.status !== "completed") return save({ status: "queued", errorCode: "" });
    if (!result.outputVideoUrl || !state.ratio) return fail("MOTION_RESULT_UNREADABLE");
    const remote = new URL(result.outputVideoUrl);
    if (remote.protocol !== "https:" || remote.port || remote.username || remote.password) return fail("MOTION_RESULT_UNREADABLE");
    let bytes = await boundedMedia(await fetch(remote, { redirect: "error", signal: AbortSignal.timeout(45_000) }), 80 * 1024 * 1024);
    let measured = await services.inspect(bytes, quote, state.ratio).catch(() => null);
    if (!measured) {
      const shortfall = await motionDurationShortfall(bytes, quote.durationSeconds).catch(() => null);
      if (shortfall != null && shortfall > 0.75) return fail("MOTION_DURATION_SHORT");
      const padded = await padMotionDuration(bytes, quote.durationSeconds).catch(() => null);
      measured = padded ? await services.inspect(padded, quote, state.ratio).catch(() => null) : null;
      if (!padded || !measured) return fail("MOTION_RESULT_UNREADABLE");
      bytes = padded;
    }
    let deliver = bytes;
    let finished = measured;
    if (quote.soundtrack || quote.ambiencePrompt) {
      await save({}, { ...state, phase: "audio" });
      const ambience = quote.ambiencePrompt
        ? await generateElevenLabsSfx({ prompt: quote.ambiencePrompt, durationSeconds: quote.durationSeconds }).then((row) => row.audioBuffer).catch(() => null)
        : null;
      if (quote.ambiencePrompt && !ambience) return fail("PRESET_SOUNDTRACK_UNAVAILABLE");
      await save({}, { ...state, phase: "montage" });
      const mixed = await services.mix({ video: bytes, durationSeconds: quote.durationSeconds, soundtrack: quote.soundtrack ?? null, ambience }).catch(() => null);
      if (!mixed) return fail("PRESET_SOUNDTRACK_UNAVAILABLE");
      const mixedMeasured = await services.inspect(mixed, quote, state.ratio, true).catch(() => null);
      if (!mixedMeasured) return fail("MOTION_RESULT_UNREADABLE");
      deliver = mixed;
      finished = mixedMeasured;
    }
    const stored = await services.upload({
      pathname: `production/${ownerId}/${id}/motion.mp4`, body: deliver, contentType: "video/mp4",
      addRandomSuffix: false, allowOverwrite: true, context: { uploadTarget: "studio-chat-motion", provider: "vercel_blob" },
    });
    await save({}, { ...state, output: { ...finished, url: stored.url } });
  }
  const output = state.output!;
  if (!reservationId) return fail("MOTION_ACCOUNT_UNAVAILABLE");
  await services.settle({ userId: ownerId, reservationId, capture: true });
  // The blob is durable before capture. The private project, version and job become visible together.
  await db.$transaction(async (tx) => {
    const completed = await tx.studioGenerationJob.updateMany({
      where: claim,
      data: { status: "succeeded", completedAt: new Date(), chargeFinalized: true, creditsReserved: 0, creditsCharged: quote.priceHc, errorCode: "" },
    });
    if (completed.count !== 1) throw new Error("JOB_CLAIM_LOST");
    await tx.animationProject.create({
      data: {
        id, ownerId, status: "completed", title: quote.title || (quote.presetId ? "Presetvideo" : "Fotoanimatie"), projectType: "instant_premium",
        instantOutputDurationSeconds: quote.durationSeconds,
        studioHandoffJson: {
          customerPhotoMotion: true, importedMasterUrl: output.url, presetId: quote.presetId ?? null,
          sourceAssetId: quote.imageId, plateUrl: state.plateUrl ?? null, soundtrack: quote.soundtrack ?? null,
          ambiencePrompt: quote.ambiencePrompt ?? null,
          qc: { technicalMedia: true, creativeActionVerified: false },
        },
        renderVersions: { create: {
          renderVersionNumber: 1, kind: "initial", status: "completed", isDefault: true,
          sourceImageSetId: id, finalVideoUrl: motionMediaUrl(id), cleanVideoUrl: motionMediaUrl(id),
          promptSnapshot: { quoteHash: quote.hash, presetId: quote.presetId ?? null },
          storyboardSnapshot: { sourceAssetId: quote.imageId, plateUrl: state.plateUrl ?? null, extraImageIds: quote.extraImageIds ?? [] },
          settingsSnapshot: {
            importedMasterUrl: output.url, fullUrl: output.url, standaloneUrl: output.url,
            width: output.width, height: output.height, durationSeconds: output.duration,
            sourceAssetId: quote.imageId, plateUrl: state.plateUrl ?? null,
          },
          completedAt: new Date(),
        } },
      },
    });
  });
}
