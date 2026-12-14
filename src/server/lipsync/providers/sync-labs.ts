/**
 * Sync Labs sync-3. Video plus the caller's own audio.
 * Does not call lipsync-2, lipsync-2-pro, or react-1.
 * The API key stays in SYNC_API_KEY on the server.
 */

export const SYNC3_MODEL = "sync-3" as const;
export const SYNC_API_BASE = "https://api.sync.so";

/** Measured on the shared punchline source: 782×1174, 24 fps, frame 10. */
export const SYNC3_PUNCHLINE_SELECTION = {
  width: 782,
  height: 1174,
  frameRate: 24,
  frames: 57,
  frameNumber: 10,
  coordinates: [611, 277] as [number, number],
};

export function syncApiKeyPresent(): boolean {
  return Boolean(process.env.SYNC_API_KEY?.trim());
}

export function buildSync3VideoRequest(input: {
  videoUrl: string;
  audioUrl: string;
  frameNumber: number;
  coordinates: [number, number];
}) {
  return {
    model: SYNC3_MODEL,
    input: [
      { type: "video" as const, url: input.videoUrl },
      { type: "audio" as const, url: input.audioUrl },
    ],
    options: {
      sync_mode: "cut_off" as const,
      active_speaker_detection: {
        auto_detect: false,
        frame_number: input.frameNumber,
        coordinates: input.coordinates,
      },
    },
  };
}

export function sync3RequestIsLocked(body: ReturnType<typeof buildSync3VideoRequest>): boolean {
  const options = body.options as Record<string, unknown>;
  return (
    body.model === SYNC3_MODEL &&
    body.input.length === 2 &&
    body.input[0]?.type === "video" &&
    body.input[1]?.type === "audio" &&
    options.temperature == null &&
    options.reasoning_enabled == null &&
    options.occlusion_detection_enabled == null &&
    options.active_speaker_detection != null &&
    (options.active_speaker_detection as { auto_detect?: boolean }).auto_detect === false
  );
}

export function listedModelIds(payload: unknown): string[] {
  const record = payload && typeof payload === "object" ? payload as { models?: unknown; data?: unknown } : null;
  const rows = Array.isArray(payload)
    ? payload
    : Array.isArray(record?.models)
      ? record.models
      : Array.isArray(record?.data)
        ? record.data
        : [];
  const labels: string[] = [];
  for (const row of rows) {
    if (typeof row === "string" && row.trim()) {
      labels.push(row.trim());
      continue;
    }
    if (!row || typeof row !== "object") continue;
    for (const key of ["name", "id", "model"] as const) {
      const value = (row as Record<string, unknown>)[key];
      if (typeof value === "string" && value.trim()) labels.push(value.trim());
    }
  }
  return [...new Set(labels)];
}

export function listedGenerationCount(payload: unknown): number | null {
  if (Array.isArray(payload)) return payload.length;
  if (!payload || typeof payload !== "object") return null;
  const record = payload as { generations?: unknown; data?: unknown; total?: unknown };
  if (typeof record.total === "number") return record.total;
  if (Array.isArray(record.generations)) return record.generations.length;
  if (Array.isArray(record.data)) return record.data.length;
  return null;
}

export type SyncLabsResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; code: string };

function errorCode(payload: unknown, status: number): string {
  if (payload && typeof payload === "object") {
    const code = (payload as { errorCode?: unknown; code?: unknown }).errorCode
      ?? (payload as { code?: unknown }).code;
    if (typeof code === "string" && code.trim()) return code.trim();
  }
  if (status === 401) return "SYNC_UNAUTHORIZED";
  if (status === 402) return "SYNC_PAYMENT_REQUIRED";
  if (status === 0) return "SYNC_NOT_CONFIGURED";
  return `SYNC_HTTP_${status}`;
}

async function syncFetch(path: string, init?: { method?: string; body?: unknown; idempotencyKey?: string }): Promise<SyncLabsResult<unknown>> {
  const key = process.env.SYNC_API_KEY?.trim();
  if (!key) return { ok: false, status: 0, code: "SYNC_NOT_CONFIGURED" };
  const headers: Record<string, string> = { "x-api-key": key };
  if (init?.body) headers["Content-Type"] = "application/json";
  if (init?.idempotencyKey) headers["Idempotency-Key"] = init.idempotencyKey;
  let response: Response;
  try {
    response = await fetch(`${SYNC_API_BASE}${path}`, {
      method: init?.method ?? "GET",
      headers,
      body: init?.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    return { ok: false, status: 0, code: "SYNC_NETWORK" };
  }
  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = null;
    }
  }
  if (!response.ok) return { ok: false, status: response.status, code: errorCode(payload, response.status) };
  return { ok: true, status: response.status, data: payload };
}

export async function listSyncModels(): Promise<SyncLabsResult<string[]>> {
  const result = await syncFetch("/v2/models");
  if (!result.ok) return result;
  return { ok: true, status: result.status, data: listedModelIds(result.data) };
}

export async function listSyncGenerationCount(): Promise<SyncLabsResult<number>> {
  const result = await syncFetch("/v2/generations");
  if (!result.ok) return result;
  const count = listedGenerationCount(result.data);
  if (count == null) return { ok: false, status: result.status, code: "SYNC_QUOTA_UNKNOWN" };
  return { ok: true, status: result.status, data: count };
}

export async function createSync3Generation(input: {
  videoUrl: string;
  audioUrl: string;
  frameNumber: number;
  coordinates: [number, number];
  idempotencyKey: string;
}): Promise<SyncLabsResult<{ id: string; status: string }>> {
  const body = buildSync3VideoRequest(input);
  const result = await syncFetch("/v2/generate", {
    method: "POST",
    body,
    idempotencyKey: input.idempotencyKey,
  });
  if (!result.ok) return result;
  const row = result.data as { id?: unknown; status?: unknown; model?: unknown };
  if (row.model != null && row.model !== SYNC3_MODEL) {
    return { ok: false, status: result.status, code: "SYNC3_MODEL_MISMATCH" };
  }
  if (typeof row.id !== "string" || !row.id) {
    return { ok: false, status: result.status, code: "SYNC3_ID_MISSING" };
  }
  return {
    ok: true,
    status: result.status,
    data: { id: row.id, status: typeof row.status === "string" ? row.status : "PENDING" },
  };
}

export async function readSyncGeneration(id: string): Promise<SyncLabsResult<{
  status: string;
  outputUrl: string | null;
  errorCode: string | null;
}>> {
  const result = await syncFetch(`/v2/generate/${encodeURIComponent(id)}`);
  if (!result.ok) return result;
  const row = result.data as { status?: unknown; outputUrl?: unknown; errorCode?: unknown; model?: unknown };
  if (row.model != null && row.model !== SYNC3_MODEL) {
    return { ok: false, status: result.status, code: "SYNC3_MODEL_MISMATCH" };
  }
  return {
    ok: true,
    status: result.status,
    data: {
      status: typeof row.status === "string" ? row.status : "PENDING",
      outputUrl: typeof row.outputUrl === "string" && row.outputUrl.startsWith("http") ? row.outputUrl : null,
      errorCode: typeof row.errorCode === "string" ? row.errorCode : null,
    },
  };
}
