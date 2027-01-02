import {
  getVideoWorkerBaseUrl,
  getVideoWorkerSecret,
  isVideoRenderWorkerMode,
} from "@/lib/video-render-mode";
import type { VideoHealthResponse } from "@/lib/video-ffmpeg-capability";
import type { VisionSetupDiagnostics } from "@/server/animation-export/local-vision/vision-setup-validation";
import type { ObjectDetectionResult } from "@/server/animation-export/local-vision/object-detector-types";

export type WorkerVisionDetectResponse = ObjectDetectionResult & {
  inferenceMs: number;
  detectedAt: string;
  backend: "local";
  service?: string;
};

export type WorkerHealthResponse = VideoHealthResponse & {
  service?: string;
  sourceCommitSha?: string | null;
  releaseContract?: {
    characterResolver?: string;
    jobPayload?: string;
    mediaPipeline?: string;
    qc?: string;
    providerAdapter?: string;
    database?: string;
  } | null;
  catalog1080pHc?: number | null;
  localMontageQueue?: boolean;
  customerPaidVideoQueue?: boolean;
  chatPhotoMotionQueue?: boolean;
};

export type WorkerJobResponse = {
  ok: boolean;
  projectId: string;
  status: string;
  message?: string;
};

function workerHeaders(): HeadersInit {
  const secret = getVideoWorkerSecret();
  if (!secret) {
    throw new Error("VIDEO_WORKER_SECRET is not configured.");
  }
  return {
    Authorization: `Bearer ${secret}`,
    "Content-Type": "application/json",
  };
}

function workerBaseUrl(): string {
  const base = getVideoWorkerBaseUrl();
  if (!base) {
    throw new Error("VIDEO_WORKER_BASE_URL is not configured.");
  }
  return base;
}

export async function fetchWorkerVisionHealth(
  probe = false
): Promise<(VisionSetupDiagnostics & { service?: string }) | null> {
  if (!isVideoRenderWorkerMode()) {
    return null;
  }
  const base = getVideoWorkerBaseUrl();
  if (!base) {
    return null;
  }
  const url = probe ? `${base}/health/vision?probe=1` : `${base}/health/vision`;
  try {
    const res = await fetch(url, {
      method: "GET",
      signal: AbortSignal.timeout(probe ? 20_000 : 12_000),
      cache: "no-store",
    });
    const body = (await res.json()) as VisionSetupDiagnostics & { service?: string };
    return { ...body, ok: res.ok && body.ok === true };
  } catch {
    return null;
  }
}

export async function fetchWorkerVideoHealth(): Promise<WorkerHealthResponse | null> {
  if (!isVideoRenderWorkerMode()) {
    return null;
  }
  const base = getVideoWorkerBaseUrl();
  if (!base) {
    return null;
  }
  try {
    const res = await fetch(`${base}/health/video`, {
      method: "GET",
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
    });
    const body = (await res.json()) as WorkerHealthResponse;
    return { ...body, ok: res.ok && body.ok === true };
  } catch {
    return {
      ok: false,
      ffmpegPath: null,
      ffmpegVersion: null,
      hasDrawtext: false,
      hasSubtitles: false,
      hasAss: false,
      fontPath: null,
      fontReadable: false,
      errors: ["worker health request failed"],
    };
  }
}

async function postWorkerJob(
  path: string,
  options?: { force?: boolean; timeoutMs?: number }
): Promise<WorkerJobResponse> {
  const timeoutMs = options?.timeoutMs ?? 30_000;
  const res = await fetch(`${workerBaseUrl()}${path}`, {
    method: "POST",
    headers: workerHeaders(),
    body: JSON.stringify(
      typeof options?.force === "boolean" ? { force: options.force } : {}
    ),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const body = (await res.json().catch(() => ({}))) as WorkerJobResponse & { error?: string };
  if (!res.ok) {
    throw new Error(body.error ?? body.message ?? `Worker request failed (${res.status})`);
  }
  return body;
}

/** Fire-and-forget worker process (idempotent on worker). */
export function triggerWorkerInstantPremiumProcess(
  projectId: string,
  options?: { force?: boolean }
): void {
  void postWorkerJob(`/jobs/instant-premium/${encodeURIComponent(projectId)}/process`, {
    force: Boolean(options?.force),
    // Merge + upload often exceeds 30s; do not abort mid-upload.
    timeoutMs: 180_000,
  }).catch((error) => {
    console.info("[hc-instant-premium]", {
      projectId,
      phase: "worker_trigger_failed",
      error: error instanceof Error ? error.message : String(error),
    });
  });
}

export async function requestWorkerInstantPremiumProcess(
  projectId: string,
  options?: { force?: boolean }
): Promise<WorkerJobResponse> {
  return postWorkerJob(`/jobs/instant-premium/${encodeURIComponent(projectId)}/process`, {
    force: Boolean(options?.force),
    // Await full merge+upload (typically ~20–40s; cap aligned with status maxDuration).
    timeoutMs: 180_000,
  });
}

export async function requestWorkerContinuityEdit(body: {
  userId: string;
  projectId: string;
  prompt: string;
}): Promise<Record<string, unknown>> {
  const res = await fetch(`${workerBaseUrl()}/jobs/continuity-edit/process`, {
    method: "POST",
    headers: workerHeaders(),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180_000),
  });
  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 404) {
    return { ok: false, code: "WORKER_CONTINUITY_NOT_DEPLOYED", providerCalls: 0, creditsConsumed: 0 };
  }
  if (!res.ok && payload.ok !== true) {
    return {
      ok: false,
      code: typeof payload.code === "string" ? payload.code : "WORKER_CONTINUITY_FAILED",
      providerCalls: 0,
      creditsConsumed: 0,
    };
  }
  return payload;
}

export async function requestWorkerCreativeTimeline(body: {
  motionPath: string;
  workDir: string;
  timeline: unknown;
  fail?: boolean;
}): Promise<Record<string, unknown>> {
  const res = await fetch(`${workerBaseUrl()}/jobs/creative-timeline/process`, {
    method: "POST",
    headers: workerHeaders(),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180_000),
  });
  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    return {
      ok: false,
      code: typeof payload.code === "string" ? payload.code : "WORKER_TIMELINE_FAILED",
    };
  }
  return payload;
}

export async function requestWorkerChatMontage(
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const res = await fetch(`${workerBaseUrl()}/jobs/chat-montage/process`, {
    method: "POST",
    headers: workerHeaders(),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180_000),
  });
  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 404) {
    return { ok: false, code: "WORKER_CHAT_MONTAGE_NOT_DEPLOYED" };
  }
  if (!res.ok) {
    return {
      ok: false,
      code: typeof payload.code === "string" ? payload.code : "WORKER_CHAT_MONTAGE_FAILED",
      error: typeof payload.error === "string" ? payload.error : `Worker request failed (${res.status})`,
      status: typeof payload.status === "number" ? payload.status : res.status,
    };
  }
  return payload;
}

export async function requestWorkerReuseMedia(
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const res = await fetch(`${workerBaseUrl()}/jobs/reuse-media/process`, {
    method: "POST",
    headers: workerHeaders(),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180_000),
  });
  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 404) {
    return { ok: false, code: "WORKER_TIMELINE_NOT_DEPLOYED" };
  }
  if (!res.ok) {
    return {
      ok: false,
      code: typeof payload.code === "string" ? payload.code : "WORKER_REUSE_FAILED",
      error: typeof payload.error === "string" ? payload.error : `Worker request failed (${res.status})`,
    };
  }
  return payload;
}

/** Empty body is MALFORMED on the live route and 404 when that route is not deployed. */
export async function probeWorkerComedyMontage(): Promise<boolean> {
  if (!isVideoRenderWorkerMode()) return true;
  try {
    const res = await fetch(`${workerBaseUrl()}/jobs/comedy-montage/process`, {
      method: "POST",
      headers: workerHeaders(),
      body: "{}",
      signal: AbortSignal.timeout(8_000),
    });
    return res.status !== 404;
  } catch {
    return false;
  }
}

export async function requestWorkerDialogueFaceFrames(body: {
  userId: string;
  projectId: string;
  slot: "proof" | "handoff";
}): Promise<Record<string, unknown> & { ok: boolean; code?: string }> {
  try {
    const res = await fetch(`${workerBaseUrl()}/jobs/comedy-montage/face-frame`, {
      method: "POST",
      headers: workerHeaders(),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120_000),
    });
    const payload = (await res.json().catch(() => ({}))) as Record<string, unknown> & { ok?: boolean; code?: string };
    if (res.status === 404) return { ok: false, code: "WORKER_FACE_NOT_DEPLOYED" };
    if (!res.ok) return { ok: false, code: payload.code ?? "FACE_FRAME_REQUIRED" };
    return { ...payload, ok: payload.ok !== false };
  } catch {
    return { ok: false, code: "WORKER_FACE_UNREACHABLE" };
  }
}

export async function requestWorkerSpeakerFace(body: {
  userId: string;
  projectId: string;
}): Promise<Record<string, unknown> & { ok: boolean; code?: string }> {
  try {
    const res = await fetch(`${workerBaseUrl()}/jobs/comedy-montage/speaker-face`, {
      method: "POST",
      headers: workerHeaders(),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(180_000),
    });
    const payload = (await res.json().catch(() => ({}))) as Record<string, unknown> & { ok?: boolean; code?: string };
    if (res.status === 404) return { ok: false, code: "WORKER_FACE_NOT_DEPLOYED" };
    if (!res.ok) return { ok: false, code: payload.code ?? "SPEAKER_FACE_FAILED" };
    return { ...payload, ok: payload.ok !== false };
  } catch {
    return { ok: false, code: "WORKER_FACE_UNREACHABLE" };
  }
}

export async function requestWorkerProofCompact(body: {
  userId: string;
  projectId: string;
}): Promise<Record<string, unknown> & { ok: boolean; code?: string }> {
  try {
    const res = await fetch(`${workerBaseUrl()}/jobs/comedy-montage/proof-compact`, {
      method: "POST",
      headers: workerHeaders(),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(180_000),
    });
    const payload = (await res.json().catch(() => ({}))) as Record<string, unknown> & { ok?: boolean; code?: string };
    if (res.status === 404) return { ok: false, code: "WORKER_TIMELINE_NOT_DEPLOYED" };
    if (!res.ok) return { ok: false, code: payload.code ?? "COMPACT_MONTAGE_FAILED" };
    return { ...payload, ok: payload.ok !== false };
  } catch {
    return { ok: false, code: "WORKER_COMPACT_UNREACHABLE" };
  }
}

export async function requestWorkerComedyMontage(body: {
  userId: string;
  projectId: string;
}): Promise<Record<string, unknown>> {
  const res = await fetch(`${workerBaseUrl()}/jobs/comedy-montage/process`, {
    method: "POST",
    headers: workerHeaders(),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(240_000),
  });
  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 404) {
    return { ok: false, code: "WORKER_TIMELINE_NOT_DEPLOYED" };
  }
  if (!res.ok) {
    return {
      ok: false,
      code: typeof payload.code === "string" ? payload.code : "MONTAGE_FAILED",
    };
  }
  if (payload.status === "running" && typeof payload.exportUrl !== "string") {
    return { ...payload, ok: true, code: "RUNNING" };
  }
  return payload;
}

export async function requestWorkerRetryOverlay(projectId: string): Promise<WorkerJobResponse> {
  return postWorkerJob(
    `/jobs/instant-premium/${encodeURIComponent(projectId)}/retry-overlay`,
    { force: true }
  );
}

export type LanguageExportWorkerJobResponse = {
  ok: boolean;
  exportId: string;
  status: string;
  message?: string;
};

/** Fire-and-forget language export render on the video worker. */
export function triggerWorkerLanguageExport(exportId: string): void {
  void postWorkerJob(`/jobs/language-export/${encodeURIComponent(exportId)}/render`).catch(
    (error) => {
      console.error("[language-export]", {
        exportId,
        phase: "worker_trigger_failed",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  );
}

export async function requestWorkerVisionDetect(input: {
  imageUrl?: string;
  imagePath?: string;
  imageBase64?: string;
}): Promise<WorkerVisionDetectResponse> {
  const res = await fetch(`${workerBaseUrl()}/vision/detect`, {
    method: "POST",
    headers: workerHeaders(),
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(25_000),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => ({}))) as WorkerVisionDetectResponse & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(body.error ?? `Worker vision detect failed (${res.status})`);
  }
  return body;
}

export async function requestWorkerLiveMontage(input: {
  userId: string;
  projectId: string;
  ownedMontage?: import("@/lib/studio-owned-montage").OwnedMontageRequest;
}): Promise<WorkerJobResponse & { live?: import("@/server/studio/live-montage-job").LiveProductionState }> {
  const res = await fetch(`${workerBaseUrl()}/jobs/live-montage/process`, {
    method: "POST",
    headers: workerHeaders(),
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(270_000),
  });
  const body = (await res.json().catch(() => ({}))) as WorkerJobResponse & {
    error?: string; code?: string; live?: import("@/server/studio/live-montage-job").LiveProductionState;
  };
  if (!res.ok) {
    throw new Error(body.error ?? body.code ?? body.message ?? `Worker request failed (${res.status})`);
  }
  return body;
}

export async function requestWorkerLanguageExportRender(
  exportId: string
): Promise<LanguageExportWorkerJobResponse> {
  const res = await fetch(
    `${workerBaseUrl()}/jobs/language-export/${encodeURIComponent(exportId)}/render`,
    {
      method: "POST",
      headers: workerHeaders(),
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(30_000),
    }
  );
  const body = (await res.json().catch(() => ({}))) as LanguageExportWorkerJobResponse & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(body.error ?? body.message ?? `Worker request failed (${res.status})`);
  }
  return body;
}

export async function requestLibraryVision(ownerId: string, assetId: string) {
  const response = await fetch(workerBaseUrl() + "/jobs/library-vision/process", {
    method: "POST", headers: workerHeaders(), body: JSON.stringify({ ownerId, assetId }),
    signal: AbortSignal.timeout(90000), redirect: "error", cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok || result?.ok !== true || result.chargedHc !== 0) throw new Error("VISION_UNAVAILABLE");
  return result;
}

export async function requestLibraryExport(input: { ownerId: string; assetId: string; exportKey: string; clean: boolean }) {
  const response = await fetch(workerBaseUrl() + "/jobs/library-export/process", {
    method: "POST", headers: workerHeaders(), body: JSON.stringify(input),
    signal: AbortSignal.timeout(20000), redirect: "error", cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok || result?.ok !== true || result.chargedHc !== 0 ||
      !["ready", "rendering"].includes(result.status)) throw new Error("EXPORT_UNAVAILABLE");
  return { ok: true, chargedHc: 0, status: result.status, reused: result.reused === true };
}
