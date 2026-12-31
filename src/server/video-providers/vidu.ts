import type {
  CreateMultiImageVideoJobInput,
  CreateStartEndVideoJobInput,
  CreateStartEndVideoJobResult,
  VideoJobLifecycleStatus,
  VideoJobStatusResult,
  VideoProvider,
} from "./types";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { buildViduImageToVideoRequestBody } from "@/lib/vidu-image-to-video-request";
import { buildViduStartEndRequestBody } from "@/lib/vidu-start-end-request";
import { buildViduReferenceToVideoRequest, reference2VideoLiveEnabled } from "@/lib/vidu-reference-request";
import {
  assertViduApiKeyPresent,
  assertViduRealCallsEnabled,
  isViduDebug,
  isViduRealCallsEnabled,
  resolvePublicImageUrlForVidu,
  resolveViduDurationSecondsForJob,
  resolveViduModelForJob,
  resolveViduResolutionForJob,
  viduBaseUrl,
} from "./vidu-config";

function viduDebug(message: string, details: Record<string, unknown>): void {
  if (!isViduDebug()) {
    return;
  }
  const safe: Record<string, unknown> = { ...details };
  if (typeof safe.apiKeyTail === "string") {
    /* already tail only */
  }
  console.info(`[Vidu] ${message}`, safe);
}

function maskApiKey(): string {
  const key = process.env.VIDU_API_KEY?.trim() ?? "";
  if (key.length <= 6) {
    return "[set]";
  }
  return `…${key.slice(-4)}`;
}

function mapViduStateToLifecycle(state: string | undefined): VideoJobLifecycleStatus {
  const s = (state ?? "").toLowerCase();
  if (s === "created" || s === "queueing" || s === "queued" || s === "submitted" || s === "pending") {
    return "queued";
  }
  if (s === "processing" || s === "running" || s === "generating") {
    return "generating";
  }
  if (s === "success" || s === "completed" || s === "finished") {
    return "completed";
  }
  if (s === "failed" || s === "error" || s === "cancelled" || s === "canceled") {
    return "failed";
  }
  return "generating";
}

function progressForState(lifecycle: VideoJobLifecycleStatus, previous?: number): number {
  if (lifecycle === "queued") {
    return 5;
  }
  if (lifecycle === "generating") {
    if (typeof previous === "number" && previous >= 10 && previous < 95) {
      return previous;
    }
    return 50;
  }
  if (lifecycle === "completed") {
    return 100;
  }
  return 0;
}

function extractNumericField(body: unknown, key: string): number | undefined {
  if (!body || typeof body !== "object") {
    return undefined;
  }
  const value = (body as Record<string, unknown>)[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function extractStringField(body: unknown, key: string): string | undefined {
  if (!body || typeof body !== "object") {
    return undefined;
  }
  const value = (body as Record<string, unknown>)[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function extractVideoUrlFromCreations(body: unknown): string | undefined {
  if (!body || typeof body !== "object") {
    return undefined;
  }
  const record = body as Record<string, unknown>;
  const creations = record.creations;
  if (!Array.isArray(creations) || creations.length === 0) {
    return undefined;
  }
  const first = creations[0];
  if (!first || typeof first !== "object") {
    return undefined;
  }
  const url = (first as Record<string, unknown>).url;
  return typeof url === "string" && url.trim() ? url.trim() : undefined;
}

function extractErrMessage(body: unknown): string | undefined {
  if (!body || typeof body !== "object") {
    return undefined;
  }
  const record = body as Record<string, unknown>;
  const candidates = [
    record.message,
    record.error,
    record.err_msg,
    record.err_message,
    record.detail,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) {
      return c.trim();
    }
  }
  if (typeof record.err_code === "string" && record.err_code.trim()) {
    return `Vidu error code: ${record.err_code.trim()}`;
  }
  return undefined;
}

async function viduRequestJson(
  method: string,
  path: string,
  body?: unknown
): Promise<{ ok: boolean; status: number; json: unknown; text: string }> {
  assertViduApiKeyPresent();
  const base = viduBaseUrl();
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    Authorization: `Token ${process.env.VIDU_API_KEY!.trim()}`,
  };
  if (method !== "GET" && method !== "HEAD") {
    headers["Content-Type"] = "application/json";
  }

  viduDebug("request", {
    method,
    endpoint: url,
    apiKeyTail: maskApiKey(),
    hasBody: Boolean(body),
  });

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Network error";
    throw new Error(`Vidu request failed (${method} ${path}): ${message}`);
  }

  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  viduDebug("response", {
    endpoint: url,
    httpStatus: response.status,
    taskId:
      json && typeof json === "object" && "task_id" in json
        ? String((json as Record<string, unknown>).task_id)
        : undefined,
    state:
      json && typeof json === "object" && "state" in json
        ? String((json as Record<string, unknown>).state)
        : undefined,
  });

  return { ok: response.ok, status: response.status, json, text };
}

const MULTIFRAME_MODELS = new Set(["viduq2-pro", "viduq2-turbo"]);

function resolveViduMultiframeModel(override?: string | null): string {
  const raw = override?.trim() ?? process.env.VIDU_MULTIFRAME_MODEL ?? "viduq2-turbo";
  const normalized = raw.toLowerCase().replace("vidu-q2-turbo", "viduq2-turbo").replace("vidu-q2-pro", "viduq2-pro");
  if (MULTIFRAME_MODELS.has(normalized)) {
    return normalized;
  }
  return "viduq2-turbo";
}

export class ViduVideoProvider implements VideoProvider {
  async createMultiImageVideoJob(
    input: CreateMultiImageVideoJobInput
  ): Promise<CreateStartEndVideoJobResult> {
    assertViduRealCallsEnabled();
    assertViduApiKeyPresent();

    if (input.segments.length < 1) {
      throw new Error("Multi-image video requires at least one keyframe segment.");
    }

    const startUrl = resolvePublicImageUrlForVidu(input.startImageUrl, "start");
    const model = resolveViduMultiframeModel(input.providerModel ?? null);
    const resolution = resolveViduResolutionForJob(input.providerResolution ?? null);

    const imageSettings = input.segments.map((segment) => ({
      key_image: resolvePublicImageUrlForVidu(segment.keyImageUrl, "end"),
      prompt: segment.prompt?.trim() || input.prompt.trim() || undefined,
      duration: Math.max(2, Math.min(7, Math.floor(segment.durationSeconds))),
    }));

    const payload = {
      model,
      start_image: startUrl,
      image_settings: imageSettings,
      resolution,
      payload: input.projectId ? `hc_project:${input.projectId}` : undefined,
    };

    const { ok, status, json, text } = await viduRequestJson(
      "POST",
      "/ent/v2/multiframe",
      payload
    );

    if (!ok) {
      const msg =
        extractErrMessage(json) ??
        (text.length > 0 && text.length < 2000 ? text : `HTTP ${status}`);
      throw new Error(`Vidu multiframe failed (${status}): ${msg}`);
    }

    const body = json as Record<string, unknown> | null;
    const taskId =
      typeof body?.task_id === "string"
        ? body.task_id
        : typeof body?.id === "string"
          ? body.id
          : undefined;

    if (!taskId?.trim()) {
      throw new Error("Vidu multiframe response missing task_id.");
    }

    const rawState = typeof body?.state === "string" ? body.state : "created";
    const lifecycle = mapViduStateToLifecycle(rawState);

    if (lifecycle === "failed") {
      const err =
        extractErrMessage(json) ?? "Vidu multiframe task reported failed state immediately after create.";
      throw new Error(err);
    }

    return {
      providerJobId: taskId.trim(),
      status: lifecycle,
      providerKey: "vidu",
    };
  }

  async createStartEndVideoJob(
    input: CreateStartEndVideoJobInput
  ): Promise<CreateStartEndVideoJobResult> {
    assertViduRealCallsEnabled();
    assertViduApiKeyPresent();

    const startUrl = resolvePublicImageUrlForVidu(input.startImageUrl, "start");
    const endUrl = resolvePublicImageUrlForVidu(input.endImageUrl, "end");

    const model = resolveViduModelForJob(input.providerModel ?? null);
    const resolution = resolveViduResolutionForJob(input.providerResolution ?? null);
    const duration = resolveViduDurationSecondsForJob(
      input.providerDurationSeconds ?? null
    );

    const payload = buildViduStartEndRequestBody({
      model,
      startImageUrl: startUrl,
      endImageUrl: endUrl,
      prompt: input.prompt,
      duration,
      resolution,
    });

    const { ok, status, json, text } = await viduRequestJson(
      "POST",
      "/ent/v2/start-end2video",
      payload
    );

    if (!ok) {
      const msg =
        extractErrMessage(json) ??
        (text.length > 0 && text.length < 2000 ? text : `HTTP ${status}`);
      throw new Error(`Vidu start-end2video failed (${status}): ${msg}`);
    }

    const body = json as Record<string, unknown> | null;
    const taskId =
      typeof body?.task_id === "string"
        ? body.task_id
        : typeof body?.id === "string"
          ? body.id
          : undefined;

    if (!taskId?.trim()) {
      throw new Error(
        "Vidu response missing task_id. Check API version / response shape (see Vidu docs: start-end-to-video)."
      );
    }

    const rawState = typeof body?.state === "string" ? body.state : "created";
    const lifecycle = mapViduStateToLifecycle(rawState);

    viduDebug("create mapped", {
      providerJobId: taskId,
      rawState,
      mappedStatus: lifecycle,
    });

    if (lifecycle === "failed") {
      const err =
        extractErrMessage(json) ?? "Vidu task reported failed state immediately after create.";
      throw new Error(err);
    }

    return {
      providerJobId: taskId.trim(),
      status: lifecycle,
      providerKey: "vidu",
    };
  }

  /**
   * Reference-to-video stays off for customers.
   * The local fixture records the official body and does not call Vidu.
   */
  async createReferenceToVideoJob(input: {
    images: string[];
    prompt: string;
    duration?: number;
  }): Promise<CreateStartEndVideoJobResult & { request: ReturnType<typeof buildViduReferenceToVideoRequest> }> {
    const request = buildViduReferenceToVideoRequest({
      action: input.prompt,
      duration: input.duration,
      references: input.images.map((url) => ({ url, role: "identity" as const })),
    });
    if (!reference2VideoLiveEnabled()) {
      if (!localCreativeFixtureEnabled()) {
        throw new Error("REFERENCE2VIDEO_DISABLED");
      }
      return { providerJobId: "fixture-reference-local", status: "queued", providerKey: "vidu", request };
    }
    assertViduRealCallsEnabled();
    assertViduApiKeyPresent();
    const { ok, status, json, text } = await viduRequestJson("POST", "/ent/v2/reference2video", request.body);
    if (!ok) throw new Error(`Vidu reference2video failed (${status}): ${extractErrMessage(json) ?? text.slice(0, 300)}`);
    const body = json as Record<string, unknown> | null;
    const taskId = typeof body?.task_id === "string" ? body.task_id : "";
    if (!taskId) throw new Error("Vidu reference2video response missing task_id.");
    return { providerJobId: taskId, status: mapViduStateToLifecycle(typeof body?.state === "string" ? body.state : "created"), providerKey: "vidu", request };
  }

  async createImageToVideoJob(input: Parameters<typeof buildViduImageToVideoRequestBody>[0]): Promise<string> {
    assertViduRealCallsEnabled();
    const request = buildViduImageToVideoRequestBody(input);
    const { ok, json } = await viduRequestJson("POST", "/ent/v2/img2video", request);
    const taskId = (json as { task_id?: unknown } | null)?.task_id;
    if (!ok || typeof taskId !== "string" || !taskId.trim()) throw new Error("VIDU_SUBMISSION_UNCONFIRMED");
    return taskId.trim();
  }

  async getVideoJobStatus(providerJobId: string): Promise<VideoJobStatusResult> {
    if (providerJobId.startsWith("fixture-reference-")) {
      return { status: "completed", progress: 100 };
    }
    if (!isViduRealCallsEnabled()) {
      return {
        status: "failed",
        progress: 0,
        errorMessage:
          "VIDU_ENABLE_REAL_CALLS must be true to poll real Vidu jobs. Enable it or switch ANIMATION_PROVIDER=mock.",
      };
    }
    assertViduApiKeyPresent();

    const path = `/ent/v2/tasks/${encodeURIComponent(providerJobId)}/creations`;
    const { ok, status, json, text } = await viduRequestJson("GET", path);

    if (status === 404) {
      return {
        status: "failed",
        progress: 0,
        errorMessage: "Vidu task not found (404). The task id may be invalid or expired.",
      };
    }

    if (status === 401 || status === 403) {
      return {
        status: "failed",
        progress: 0,
        errorMessage: `Vidu API unauthorized (${status}). Check VIDU_API_KEY.`,
      };
    }

    if (!ok) {
      if (status >= 500 || status === 429) {
        throw new Error(`Vidu poll temporary error: HTTP ${status}`);
      }
      const msg =
        extractErrMessage(json) ??
        (text.length > 0 && text.length < 2000 ? text : `HTTP ${status}`);
      throw new Error(`Vidu poll failed (${status}): ${msg}`);
    }

    const body = json as Record<string, unknown> | null;
    const rawState = typeof body?.state === "string" ? body.state : undefined;
    const lifecycle = mapViduStateToLifecycle(rawState);

    const errMsg =
      lifecycle === "failed"
        ? extractErrMessage(json) ??
          (typeof body?.err_code === "string" && body.err_code
            ? `Vidu err_code: ${body.err_code}`
            : "Vidu task failed.")
        : undefined;

    const videoUrl = lifecycle === "completed" ? extractVideoUrlFromCreations(json) : undefined;

    if (lifecycle === "completed" && !videoUrl) {
      return {
        status: "failed",
        progress: 0,
        errorMessage:
          "Vidu reported success but no video URL was found in creations[].url. Response shape may have changed — confirm Get Creation API docs.",
      };
    }

    const mapped: VideoJobStatusResult = {
      status: lifecycle,
      progress: progressForState(lifecycle),
      outputVideoUrl: videoUrl,
      errorMessage: errMsg,
      providerCreditsUsed: extractNumericField(json, "credits"),
      providerDurationSeconds: extractNumericField(json, "duration"),
      providerTaskType: extractStringField(json, "type"),
      providerModel: extractStringField(json, "model"),
      providerResolution: extractStringField(json, "resolution"),
    };

    viduDebug("poll mapped", {
      providerJobId,
      rawState,
      mappedStatus: mapped.status,
      progress: mapped.progress,
      hasVideoUrl: Boolean(mapped.outputVideoUrl),
    });

    return mapped;
  }
}
