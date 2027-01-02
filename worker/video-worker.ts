import express from "express";
import {
  checkVideoFfmpegCapability,
  toVideoHealthResponse,
} from "../src/lib/video-ffmpeg-capability";
import { getVideoWorkerSecret } from "../src/lib/video-render-mode";
import { isPrivateBlobConfigured, logBlobConfigStatus } from "../src/lib/vercel-blob-config";
import { paidLiveGenerationAllowed } from "../src/lib/studio-live-paid-gate";
import { isViduRealCallsEnabled } from "../src/server/video-providers/vidu-config";
import {
  runInstantPremiumWorkerProcess,
  runInstantPremiumWorkerRetryOverlay,
} from "../src/server/instant-premium/worker-job";
import { reuseRouteError } from "../src/lib/studio-reuse-media-request";
import {
  executeReuseMediaProduction,
  type ReuseMediaSettings,
} from "../src/server/studio/reuse-media-production";
import { assembleOwnedChatMedia } from "../src/server/studio/chat-media-montage";
import { executeExistingContinuityEdit } from "../src/server/studio/existing-continuity-edit";
import { finishComedyMontage } from "../src/server/studio/generative-montage-production";
import { failLiveMontage, finishLiveCaptionRevision, finishLiveMontage } from "../src/server/studio/live-montage-job";
import { finishOwnedMontage } from "../src/server/studio/owned-montage-job";
import { parseLiveCaptionEdit } from "../src/lib/studio-live-caption-revision";
import { parseLiveTimelineEdit } from "../src/lib/studio-live-timeline-edit";
import { assembleLiveDialogue } from "../src/server/studio/live-dialogue-job";
import {
  buildProofCompactPlayback,
  extractDialogueFaceFrames,
  prepareCheffSpeakerFace,
} from "../src/server/studio/directed-dialogue-job";
import { runLanguageExportWorkerRender } from "../src/server/instant-premium/language-export-worker-job";
import { installWorkerFfmpegPaths } from "../src/worker/video-tools/resolve-worker-ffmpeg";
import { STUDIO_RELEASE_CONTRACT } from "../src/lib/studio-release-compatibility";
import { activeActionHc } from "../src/lib/studio-production-price-catalog";
import {
  callbackFromResult,
  executeMarketplaceVideoJob,
  notifyMarketplaceCallback,
} from "../src/server/marketplace-video/run-marketplace-video-job";
import {
  MARKETPLACE_VIDEO_NAMESPACE,
  isMarketplaceJobId,
  marketplaceJobAdmission,
  parseMarketplaceJobRequest,
} from "../src/server/marketplace-video/marketplace-video-job";

logBlobConfigStatus("instant-premium-video-worker");

void import("../src/server/animation-export/local-vision/vision-setup-validation").then(
  ({ logVisionSetupWarningsOnce }) => logVisionSetupWarningsOnce()
);

async function startWorker(): Promise<void> {
  try {
    await installWorkerFfmpegPaths();
  } catch (error) {
    console.error("[video-worker]", {
      phase: "ffmpeg_install_failed",
      error: error instanceof Error ? error.message : String(error),
    });
  }
  app.listen(port, "0.0.0.0", () => {
    console.info("[video-worker]", { phase: "listening", port });
  });
  const { startLiveProductionPoller } = await import("../src/server/studio/live-production-queue");
  startLiveProductionPoller();
  const { recoverAbandonedTempDirs } = await import("../src/lib/studio-job-temp-storage");
  void recoverAbandonedTempDirs({ activeJobDirs: [] }).catch(() => undefined);
}

const port = Number.parseInt(String(process.env.PORT || "8090"), 10) || 8090;
const RUNNING = new Set<string>();
const LANGUAGE_EXPORT_RUNNING = new Set<string>();
let marketplaceVideoActive = 0;

function requireWorkerAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const secret = getVideoWorkerSecret();
  if (!secret) {
    res.status(503).json({ error: "VIDEO_WORKER_SECRET is not configured." });
    return;
  }
  const header = req.headers.authorization?.trim();
  if (header !== `Bearer ${secret}`) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

const app = express();
app.use(express.json({ limit: "1mb" }));

function workerSourceCommit(): string | null {
  return (
    process.env.RENDER_GIT_COMMIT?.trim() ||
    process.env.VERCEL_GIT_COMMIT_SHA?.trim() ||
    process.env.SOURCE_COMMIT_SHA?.trim() ||
    null
  );
}

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "instant-premium-video-worker",
    sourceCommitSha: workerSourceCommit(),
    releaseContract: STUDIO_RELEASE_CONTRACT,
    catalog1080pHc: activeActionHc("motion_render_5s_1080p_turbo"),
  });
});

app.get("/health/video", async (_req, res) => {
  const report = await checkVideoFfmpegCapability();
  const { chatPhotoMotionWorkerReady } = await import("../src/server/studio/chat-photo-motion-job");
  const body = {
    ...toVideoHealthResponse(report),
    service: "instant-premium-video-worker",
    sourceCommitSha: workerSourceCommit(),
    releaseContract: STUDIO_RELEASE_CONTRACT,
    catalog1080pHc: activeActionHc("motion_render_5s_1080p_turbo"),
    localMontageQueue: process.env.LIVE_PRODUCTION_POLLER !== "0" && !process.env.VERCEL,
    chatPhotoMotionQueue: chatPhotoMotionWorkerReady(),
    customerPaidVideoQueue: process.env.LIVE_PRODUCTION_POLLER !== "0" && process.env.LIVE_PRODUCTION_POLLER !== "local" &&
      !process.env.VERCEL && paidLiveGenerationAllowed("plate", null) && paidLiveGenerationAllowed("motion", null) &&
      isViduRealCallsEnabled() && Boolean(process.env.VIDU_API_KEY?.trim()) && isPrivateBlobConfigured(),
  };
  res.status(body.ok ? 200 : 503).json(body);
});

app.get("/health/vision", async (req, res) => {
  const probe = req.query.probe === "1" || req.query.probe === "true";
  const { getVisionSetupDiagnostics } = await import(
    "../src/server/animation-export/local-vision/vision-setup-validation"
  );
  const diagnostics = await getVisionSetupDiagnostics(probe);
  res.status(diagnostics.ok ? 200 : 503).json({
    ...diagnostics,
    service: "instant-premium-video-worker",
  });
});

app.post("/vision/detect", requireWorkerAuth, async (req, res) => {
  const startedAt = Date.now();
  const body = (req.body ?? {}) as {
    imageUrl?: string;
    imagePath?: string;
    imageBase64?: string;
  };

  const { withVisionDetectTempPath } = await import(
    "../src/server/animation-export/local-vision/vision-detect-input"
  );
  const { detectObjectsForEditor } = await import(
    "../src/server/animation-export/local-vision/object-detector"
  );

  try {
    const result = await withVisionDetectTempPath(body, async (tempPath) =>
      detectObjectsForEditor(tempPath)
    );
    const inferenceMs = Date.now() - startedAt;
    res.status(result.failed ? 503 : 200).json({
      ...result,
      inferenceMs,
      detectedAt: new Date().toISOString(),
      backend: "local",
      service: "instant-premium-video-worker",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    res.status(400).json({
      detections: [],
      failed: true,
      error: message,
      inferenceMs: Date.now() - startedAt,
      detectedAt: new Date().toISOString(),
      backend: "local",
      service: "instant-premium-video-worker",
    });
  }
});

app.post(
  "/jobs/instant-premium/:projectId/process",
  requireWorkerAuth,
  async (req, res) => {
    const projectId = String(req.params.projectId ?? "").trim();
    if (!projectId) {
      res.status(400).json({ error: "projectId is required." });
      return;
    }
    if (RUNNING.has(projectId)) {
      res.status(200).json({ ok: true, projectId, status: "running" });
      return;
    }
    if (marketplaceJobAdmission({ studioActive: 0, marketplaceActive: marketplaceVideoActive }) === "busy") {
      res.status(429).json({ ok: false, namespace: "STUDIO_RENDER", code: "BUSY" });
      return;
    }
    RUNNING.add(projectId);
    try {
      const force = Boolean(req.body?.force);
      const result = await runInstantPremiumWorkerProcess(projectId, { force });
      res.status(result.ok ? 200 : 500).json(result);
    } catch (error) {
      res.status(500).json({
        ok: false,
        projectId,
        status: "failed",
        message: error instanceof Error ? error.message : "Worker process failed.",
      });
    } finally {
      RUNNING.delete(projectId);
    }
  }
);

app.post(
  "/jobs/instant-premium/:projectId/retry-overlay",
  requireWorkerAuth,
  async (req, res) => {
    const projectId = String(req.params.projectId ?? "").trim();
    if (!projectId) {
      res.status(400).json({ error: "projectId is required." });
      return;
    }
    if (RUNNING.has(projectId)) {
      res.status(200).json({ ok: true, projectId, status: "running" });
      return;
    }
    if (marketplaceJobAdmission({ studioActive: 0, marketplaceActive: marketplaceVideoActive }) === "busy") {
      res.status(429).json({ ok: false, namespace: "STUDIO_RENDER", code: "BUSY" });
      return;
    }
    RUNNING.add(projectId);
    try {
      const result = await runInstantPremiumWorkerRetryOverlay(projectId);
      res.status(result.ok ? 200 : 500).json(result);
    } catch (error) {
      res.status(500).json({
        ok: false,
        projectId,
        status: "failed",
        message: error instanceof Error ? error.message : "Retry overlay failed.",
      });
    } finally {
      RUNNING.delete(projectId);
    }
  }
);

app.post("/jobs/creative-timeline/process", requireWorkerAuth, async (req, res) => {
  if (req.body?.fail === true) {
    res.status(500).json({ ok: false, code: "MONTAGE_FAILED" });
    return;
  }
  const motionPath = String(req.body?.motionPath ?? "");
  const workDir = String(req.body?.workDir ?? "");
  const timeline = req.body?.timeline;
  if (!motionPath || !workDir || !timeline) {
    res.status(400).json({ ok: false, code: "MALFORMED" });
    return;
  }
  const jobKey = `timeline:${motionPath}`;
  if (RUNNING.has(jobKey)) {
    res.status(200).json({ ok: true, code: "RUNNING" });
    return;
  }
  RUNNING.add(jobKey);
  try {
    const { applySharedTimelineToMergedVideo } = await import(
      "../src/server/instant-premium/apply-shared-timeline"
    );
    const { probeVideoSegment } = await import(
      "../src/server/instant-premium/segment-transition"
    );
    const probed = await probeVideoSegment(motionPath);
    const result = await applySharedTimelineToMergedVideo({
      mergedVideoPath: motionPath,
      workDir,
      timeline,
      width: probed?.width ?? 320,
      height: probed?.height ?? 180,
    });
    res.json({ ok: true, outputVideoPath: result.outputVideoPath, audioMixed: result.audioMixed });
  } catch (error) {
    res.status(500).json({
      ok: false,
      code: "MONTAGE_FAILED",
      message: error instanceof Error ? error.message : "Montage failed",
    });
  } finally {
    RUNNING.delete(jobKey);
  }
});

app.post("/jobs/library-vision/process", requireWorkerAuth, async (req, res) => {
  const { ownerId, assetId } = req.body ?? {};
  if (![ownerId, assetId].every(value => typeof value === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(value))) {
    res.status(400).json({ ok: false });
    return;
  }
  try {
    const { readLocalVision } = await import("../src/server/studio/studio-2-media-store");
    const result = await readLocalVision(ownerId, assetId);
    res.status(result.ok ? 200 : result.status).json(result);
  } catch {
    res.status(503).json({ ok: false });
  }
});

app.post("/jobs/library-export/process", requireWorkerAuth, async (req, res) => {
  const { ownerId, assetId, exportKey, clean } = req.body ?? {};
  if (![ownerId, assetId, exportKey].every(value => typeof value === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(value)) ||
      typeof clean !== "boolean" || !isPrivateBlobConfigured()) {
    res.status(400).json({ ok: false });
    return;
  }
  try {
    const { startCustomerMediaExport } = await import("../src/server/studio/studio-2-media-store");
    const result = await startCustomerMediaExport({ ownerId, assetId, exportKey, clean, origin: req.body.origin });
    res.status(result.ok ? (result.status === "ready" ? 200 : 202) : result.status).json(result);
  } catch {
    res.status(503).json({ ok: false });
  }
});

app.post("/jobs/chat-montage/process", requireWorkerAuth, async (req, res) => {
  const userId = String(req.body?.userId ?? "").trim();
  const videoAssetIds = Array.isArray(req.body?.videoAssetIds)
    ? req.body.videoAssetIds.filter((id: unknown) => typeof id === "string" && id.trim())
    : [];
  if (!userId || videoAssetIds.length < 1) {
    res.status(400).json({ ok: false, code: "MALFORMED" });
    return;
  }
  const jobKey = `chat-montage:${userId}:${videoAssetIds.join(",")}`;
  if (RUNNING.has(jobKey)) {
    res.status(200).json({ ok: true, status: "running" });
    return;
  }
  RUNNING.add(jobKey);
  try {
    const result = await assembleOwnedChatMedia({
      ownerId: userId,
      videoAssetIds,
      audioAssetId: typeof req.body?.audioAssetId === "string" ? req.body.audioAssetId : null,
      musicAssetId: typeof req.body?.musicAssetId === "string" ? req.body.musicAssetId : null,
      sfxAssetId: typeof req.body?.sfxAssetId === "string" ? req.body.sfxAssetId : null,
      musicVolume: typeof req.body?.musicVolume === "number" ? req.body.musicVolume : undefined,
      ducking: req.body?.ducking === true,
      localOnly: true,
    });
    res.status(result.ok ? 200 : result.status).json(result);
  } catch (error) {
    res.status(500).json({
      ok: false,
      code: "MONTAGE_FAILED",
      error: error instanceof Error ? error.message : "Montage failed",
    });
  } finally {
    RUNNING.delete(jobKey);
  }
});

app.post("/jobs/reuse-media/process", requireWorkerAuth, async (req, res) => {
  const userId = String(req.body?.userId ?? "").trim();
  const prompt = String(req.body?.prompt ?? "").trim();
  const projectId = String(req.body?.projectId ?? "").trim() || null;
  const settings = req.body?.settings as ReuseMediaSettings | undefined;
  if (!userId || !prompt || !settings || !Array.isArray(settings.imageKeys)) {
    res.status(400).json({ ok: false, code: "MALFORMED" });
    return;
  }
  const jobKey = `reuse:${userId}:${projectId ?? "new"}`;
  if (RUNNING.has(jobKey)) {
    res.status(200).json({ ok: true, status: "running" });
    return;
  }
  RUNNING.add(jobKey);
  try {
    const result = await executeReuseMediaProduction({ userId, prompt, projectId, settings });
    res.status(200).json(result);
  } catch (error) {
    const code = error instanceof Error ? error.message : "REUSE_FAILED";
    const status =
      code === "ASSET_NOT_OWNED" || code === "PROJECT_NOT_FOUND"
        ? 403
        : code === "SUBTITLES_NEED_TEXT" || code === "SUBTITLES_MISSING"
          ? 422
          : 500;
    res.status(status).json(reuseRouteError(code));
  } finally {
    RUNNING.delete(jobKey);
  }
});

app.post("/jobs/continuity-edit/process", requireWorkerAuth, async (req, res) => {
  const userId = String(req.body?.userId ?? "").trim();
  const projectId = String(req.body?.projectId ?? "").trim();
  const prompt = String(req.body?.prompt ?? "").trim();
  if (!userId || !projectId || !prompt) {
    res.status(400).json({ ok: false, code: "MALFORMED", providerCalls: 0, creditsConsumed: 0 });
    return;
  }
  const jobKey = `continuity:${userId}:${projectId}`;
  if (RUNNING.has(jobKey)) {
    res.status(200).json({ ok: true, code: "RUNNING", providerCalls: 0, creditsConsumed: 0 });
    return;
  }
  RUNNING.add(jobKey);
  try {
    await installWorkerFfmpegPaths();
    const result = await executeExistingContinuityEdit({ userId, projectId, prompt });
    res.status(result.ok ? 200 : result.code === "PROJECT_NOT_FOUND" ? 403 : 409).json(result);
  } catch (error) {
    res.status(500).json({
      ok: false,
      code: error instanceof Error ? error.message : "EDIT_FAILED",
      providerCalls: 0,
      creditsConsumed: 0,
    });
  } finally {
    RUNNING.delete(jobKey);
  }
});

app.post("/jobs/comedy-montage/face-frame", requireWorkerAuth, async (req, res) => {
  const userId = String(req.body?.userId ?? "").trim();
  const projectId = String(req.body?.projectId ?? "").trim();
  const slot = req.body?.slot === "proof" ? "proof" : req.body?.slot === "handoff" ? "handoff" : "";
  if (!userId || !projectId || !slot) {
    res.status(400).json({ ok: false, code: "MALFORMED", viduCalled: false, creditsConsumed: 0 });
    return;
  }
  try {
    await installWorkerFfmpegPaths();
    const result = await extractDialogueFaceFrames({ userId, projectId, slot });
    res.status(result.ok ? 200 : result.status).json({
      ok: result.ok,
      already: result.ok ? result.already : false,
      code: result.ok ? "FACE_FRAME_READY" : result.code,
      viduCalled: false,
      creditsConsumed: 0,
      faces: result.ok ? result.faces : null,
      proofFaceHandoffBy: result.ok ? result.job.proofFaceHandoffBy : null,
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "FACE_FRAME_REQUIRED";
    res.status(500).json({ ok: false, code, viduCalled: false, creditsConsumed: 0 });
  }
});

app.post("/jobs/comedy-montage/speaker-face", requireWorkerAuth, async (req, res) => {
  const userId = String(req.body?.userId ?? "").trim();
  const projectId = String(req.body?.projectId ?? "").trim();
  if (!userId || !projectId) {
    res.status(400).json({ ok: false, code: "MALFORMED", viduCalled: false, creditsConsumed: 0 });
    return;
  }
  try {
    await installWorkerFfmpegPaths();
    const result = await prepareCheffSpeakerFace({ userId, projectId });
    res.status(result.ok ? 200 : result.status).json({
      ok: result.ok,
      already: "already" in result && result.already === true,
      code: result.ok ? "SPEAKER_FACE_READY" : result.code,
      viduCalled: false,
      creditsConsumed: 0,
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "SPEAKER_FACE_FAILED";
    res.status(500).json({ ok: false, code, viduCalled: false, creditsConsumed: 0 });
  }
});

app.post("/jobs/comedy-montage/proof-compact", requireWorkerAuth, async (req, res) => {
  const userId = String(req.body?.userId ?? "").trim();
  const projectId = String(req.body?.projectId ?? "").trim();
  if (!userId || !projectId) {
    res.status(400).json({ ok: false, code: "MALFORMED", viduCalled: false, creditsConsumed: 0 });
    return;
  }
  const jobKey = `compact:${projectId}`;
  if (RUNNING.has(jobKey)) {
    res.status(200).json({ ok: true, code: "RUNNING", viduCalled: false, creditsConsumed: 0 });
    return;
  }
  RUNNING.add(jobKey);
  try {
    await installWorkerFfmpegPaths();
    const result = await buildProofCompactPlayback({ userId, projectId });
    res.status(result.ok ? 200 : result.status).json({
      ok: result.ok,
      already: result.ok ? result.already : false,
      code: result.ok ? "COMPACT_READY" : result.code,
      viduCalled: false,
      creditsConsumed: 0,
      pauseSeconds: result.ok ? result.job.proofCompactPauseSeconds : null,
      durationSeconds: result.ok ? result.job.proofCompactDurationSeconds : null,
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "COMPACT_MONTAGE_FAILED";
    res.status(500).json({ ok: false, code, viduCalled: false, creditsConsumed: 0 });
  } finally {
    RUNNING.delete(jobKey);
  }
});

app.post("/jobs/live-production/process", requireWorkerAuth, async (_req, res) => {
  const { processLiveProductionQueue } = await import("../src/server/studio/live-production-queue");
  const result = await processLiveProductionQueue(2);
  res.status(200).json({ ok: true, ...result });
});

app.post("/jobs/live-dialogue/process", requireWorkerAuth, async (req, res) => {
  const userId = String(req.body?.userId ?? "").trim();
  const projectId = String(req.body?.projectId ?? "").trim();
  const shotId = String(req.body?.shotId ?? "").trim();
  const action = String(req.body?.action ?? "").trim();
  if (!userId || !projectId || !shotId || !action) {
    res.status(400).json({ ok: false, code: "MALFORMED" });
    return;
  }
  try {
    const result = await assembleLiveDialogue({
      userId,
      projectId,
      shotId,
      action: action as "concat-speech" | "trim-turn" | "concat-picture" | "website-clip",
      speechUrls: Array.isArray(req.body?.speechUrls) ? req.body.speechUrls.filter((item: unknown): item is string => typeof item === "string") : undefined,
      motionUrl: typeof req.body?.motionUrl === "string" ? req.body.motionUrl : undefined,
      pictureUrls: Array.isArray(req.body?.pictureUrls) ? req.body.pictureUrls.filter((item: unknown): item is string => typeof item === "string") : undefined,
      turnIndex: typeof req.body?.turnIndex === "number" ? req.body.turnIndex : undefined,
      turnSeconds: Array.isArray(req.body?.turnSeconds) ? req.body.turnSeconds.filter((item: unknown): item is number => typeof item === "number") : undefined,
      shotSeconds: typeof req.body?.shotSeconds === "number" ? req.body.shotSeconds : undefined,
    });
    res.status(200).json({ ok: true, ...result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "LIVE_DIALOGUE_FAILED";
    res.status(409).json({ ok: false, code });
  }
});

app.post("/jobs/live-montage/process", requireWorkerAuth, async (req, res) => {
  const userId = String(req.body?.userId ?? "").trim();
  const projectId = String(req.body?.projectId ?? "").trim();
  if (!userId || !projectId) {
    res.status(400).json({ ok: false, code: "MALFORMED" });
    return;
  }
  const jobKey = `live:${projectId}`;
  if ("ownedMontage" in (req.body ?? {})) {
    if (RUNNING.has(jobKey)) {
      res.status(409).json({ ok: false, code: "LIVE_MONTAGE_RUNNING" });
      return;
    }
    RUNNING.add(jobKey);
    try {
      const live = await finishOwnedMontage(userId, projectId, req.body.ownedMontage ?? {});
      res.status(200).json({ ok: true, live });
    } catch (error) {
      res.status(409).json({ ok: false, code: error instanceof Error ? error.message : "OWNED_MONTAGE_FAILED" });
    } finally {
      RUNNING.delete(jobKey);
    }
    return;
  }
  if ("captionInstruction" in (req.body ?? {}) || "timelineInstruction" in (req.body ?? {})) {
    const rawCaption = req.body?.captionInstruction;
    const rawTimeline = req.body?.timelineInstruction;
    const instruction = typeof rawCaption === "string" ? parseLiveCaptionEdit(rawCaption) : null;
    const timeline = typeof rawTimeline === "string" && parseLiveTimelineEdit(rawTimeline) ? rawTimeline : null;
    const sourceVersion = req.body?.sourceVersion;
    if (Boolean(instruction) === Boolean(timeline) || !Number.isSafeInteger(sourceVersion) || sourceVersion < 1) {
      res.status(400).json({ ok: false, code: "MALFORMED_LOCAL_REVISION" });
      return;
    }
    if (RUNNING.has(jobKey)) {
      res.status(409).json({ ok: false, code: "LIVE_MONTAGE_RUNNING" });
      return;
    }
    RUNNING.add(jobKey);
    try {
      if (timeline) {
        const live = await finishLiveMontage({ userId, projectId, previewKind: "final", forceNewVersion: true, reuseOnly: true,
          timelineRevision: { instruction: timeline, sourceVersion } });
        res.status(200).json({ ok: true, live, changed: live.previewVersion !== sourceVersion });
      } else if (instruction) {
        res.status(200).json({ ok: true, ...(await finishLiveCaptionRevision({ userId, projectId, instruction, sourceVersion })) });
      }
    } catch (error) {
      res.status(409).json({ ok: false, code: error instanceof Error ? error.message : "LIVE_CAPTION_EDIT_FAILED" });
    } finally {
      RUNNING.delete(jobKey);
    }
    return;
  }
  if (RUNNING.has(jobKey)) {
    res.status(200).json({ ok: true, status: "running" });
    return;
  }
  RUNNING.add(jobKey);
  const previewKind = req.body?.previewKind === "storyboard" ? "storyboard" : "final";
  const force = req.body?.force === true;
  const forceNewVersion = req.body?.forceNewVersion === true;
  const reuseOnly = req.body?.reuseOnly === true;
  const versionNote = typeof req.body?.versionNote === "string" ? req.body.versionNote : undefined;
  res.status(200).json({ ok: true, status: "running" });
  try {
    await finishLiveMontage({ userId, projectId, previewKind, force, forceNewVersion, reuseOnly, versionNote });
  } catch (error) {
    const code = error instanceof Error ? error.message : "LIVE_MONTAGE_FAILED";
    await failLiveMontage({ userId, projectId, error: code }).catch(() => undefined);
  } finally {
    RUNNING.delete(jobKey);
  }
});

app.post("/jobs/comedy-montage/process", requireWorkerAuth, async (req, res) => {
  const userId = String(req.body?.userId ?? "").trim();
  const projectId = String(req.body?.projectId ?? "").trim();
  if (!userId || !projectId) {
    res.status(400).json({ ok: false, code: "MALFORMED" });
    return;
  }
  const jobKey = `comedy:${projectId}`;
  if (RUNNING.has(jobKey)) {
    res.status(200).json({ ok: true, status: "running" });
    return;
  }
  RUNNING.add(jobKey);
  try {
    const result = await finishComedyMontage({ userId, projectId });
    res.status(200).json({ ok: true, ...result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "MONTAGE_FAILED";
    res.status(500).json({ ok: false, code });
  } finally {
    RUNNING.delete(jobKey);
  }
});

app.post(
  "/jobs/language-export/:exportId/render",
  requireWorkerAuth,
  async (req, res) => {
    const exportId = String(req.params.exportId ?? "").trim();
    if (!exportId) {
      res.status(400).json({ error: "exportId is required." });
      return;
    }
    if (LANGUAGE_EXPORT_RUNNING.has(exportId)) {
      res.status(200).json({ ok: true, exportId, status: "running" });
      return;
    }
    if (marketplaceJobAdmission({ studioActive: 0, marketplaceActive: marketplaceVideoActive }) === "busy") {
      res.status(429).json({ ok: false, namespace: "STUDIO_LANGUAGE_EXPORT", code: "BUSY" });
      return;
    }
    LANGUAGE_EXPORT_RUNNING.add(exportId);
    try {
      await installWorkerFfmpegPaths();
      const result = await runLanguageExportWorkerRender(exportId);
      res.status(result.ok ? 200 : 500).json(result);
    } catch (error) {
      res.status(500).json({
        ok: false,
        exportId,
        status: "failed",
        message: error instanceof Error ? error.message : "Language export render failed.",
      });
    } finally {
      LANGUAGE_EXPORT_RUNNING.delete(exportId);
    }
  }
);

app.post("/jobs/marketplace-video/:jobId/process", requireWorkerAuth, (req, res) => {
  const jobId = String(req.params.jobId ?? "").trim();
  if (!isMarketplaceJobId(jobId)) {
    res.status(400).json({ ok: false, namespace: MARKETPLACE_VIDEO_NAMESPACE, code: "BAD_REQUEST" });
    return;
  }
  const parsed = parseMarketplaceJobRequest(req.body);
  if (!parsed.ok) {
    res.status(400).json({ ok: false, namespace: MARKETPLACE_VIDEO_NAMESPACE, code: parsed.code });
    return;
  }
  const admission = marketplaceJobAdmission({
    studioActive: RUNNING.size + LANGUAGE_EXPORT_RUNNING.size,
    marketplaceActive: marketplaceVideoActive,
  });
  if (admission === "busy") {
    res.status(429).json({ ok: false, namespace: MARKETPLACE_VIDEO_NAMESPACE, status: "PENDING", code: "BUSY" });
    return;
  }
  marketplaceVideoActive += 1;
  res.status(202).json({
    ok: true,
    namespace: MARKETPLACE_VIDEO_NAMESPACE,
    jobId,
    status: "PROCESSING",
  });
  const secret = getVideoWorkerSecret() ?? "";
  void executeMarketplaceVideoJob({
    jobId,
    sourceUrl: parsed.sourceUrl,
    maxDurationSeconds: parsed.maxDurationSeconds,
  })
    .then(async (result) => {
      if (parsed.callbackUrl) {
        await notifyMarketplaceCallback(parsed.callbackUrl, secret, callbackFromResult(jobId, result));
      }
    })
    .catch(async () => {
      if (parsed.callbackUrl) {
        await notifyMarketplaceCallback(parsed.callbackUrl, secret, {
          jobId,
          namespace: MARKETPLACE_VIDEO_NAMESPACE,
          status: "FAILED",
          failureCode: "FFMPEG",
          canonicalUrl: null,
          posterUrl: null,
          probe: null,
          decision: null,
        });
      }
    })
    .finally(() => {
      marketplaceVideoActive = Math.max(0, marketplaceVideoActive - 1);
    });
});

void startWorker();
