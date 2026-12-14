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

/**
 * One box per input frame. This replaces frame_number and coordinates.
 * silence keeps the longer 2.40s recording. The marked control video is not an input.
 */
export function buildSync3BoxRequest(input: {
  videoUrl: string;
  audioUrl: string;
  boundingBoxes: Array<[number, number, number, number]>;
}) {
  return {
    model: SYNC3_MODEL,
    input: [
      { type: "video" as const, url: input.videoUrl },
      { type: "audio" as const, url: input.audioUrl },
    ],
    options: {
      sync_mode: "silence" as const,
      active_speaker_detection: {
        auto_detect: false,
        bounding_boxes: input.boundingBoxes,
      },
    },
  };
}

export function sync3BoxRequestIsLocked(body: ReturnType<typeof buildSync3BoxRequest>): boolean {
  const selection = body.options.active_speaker_detection as {
    auto_detect?: boolean;
    bounding_boxes?: unknown;
    frame_number?: unknown;
    coordinates?: unknown;
  };
  const boxes = selection.bounding_boxes;
  const options = body.options as Record<string, unknown>;
  return (
    body.model === SYNC3_MODEL &&
    body.options.sync_mode === "silence" &&
    selection.auto_detect === false &&
    selection.frame_number == null &&
    selection.coordinates == null &&
    options.temperature == null &&
    options.reasoning_enabled == null &&
    options.occlusion_detection_enabled == null &&
    Array.isArray(boxes) &&
    boxes.length > 0 &&
    boxes.every((box) => Array.isArray(box) && box.length === 4 && box.every((value) => Number.isInteger(value)))
  );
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

export type SyncAccountView = {
  billingModel: string | null;
  plan: { id: string | null; name: string | null } | null;
  freeAllowance: unknown;
  limits: unknown;
  activeJobs: unknown;
  credentialType: string | null;
  fields: string[];
};

function publicTree(value: unknown, depth = 0): unknown {
  if (value == null || typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (value.includes("@") || value.includes("http") || value.length > 40) return undefined;
    return value;
  }
  if (depth > 5 || typeof value !== "object") return undefined;
  if (Array.isArray(value)) return value.slice(0, 12).map((item) => publicTree(item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (/email|billingurl|apikey|secret|token|^url$/i.test(key)) continue;
    const next = publicTree(item, depth + 1);
    if (next !== undefined) out[key] = next;
  }
  return out;
}

function fieldPaths(value: unknown, prefix = "", depth = 0): string[] {
  if (!value || typeof value !== "object" || depth > 3) return [];
  const names: string[] = [];
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (/email|billingurl|apikey|secret|token|^name$|^id$|^url$/i.test(key)) continue;
    const path = prefix ? `${prefix}.${key}` : key;
    if (item && typeof item === "object") names.push(...fieldPaths(item, path, depth + 1));
    else names.push(`${path}:${item == null ? "null" : typeof item}`);
  }
  return names.slice(0, 60);
}

function billingSource(root: Record<string, unknown>): Record<string, unknown> | null {
  const nested = root.account && typeof root.account === "object" && !Array.isArray(root.account)
    ? root.account as Record<string, unknown>
    : null;
  if (typeof root.billingModel === "string" || root.plan || root.freeAllowance != null || root.limits || root.activeJobs) {
    return root;
  }
  return nested;
}

export function syncAccountView(payload: unknown): SyncAccountView | null {
  const root = payload && typeof payload === "object" && !Array.isArray(payload) ? payload as Record<string, unknown> : null;
  const wrapped = root?.data && typeof root.data === "object" && !Array.isArray(root.data) ? root.data as Record<string, unknown> : null;
  const source = root ? billingSource(root) ?? (wrapped ? billingSource(wrapped) : null) : null;
  if (!source) return null;
  const plan = source.plan && typeof source.plan === "object" ? source.plan as { id?: unknown; name?: unknown } : null;
  return {
    billingModel: typeof source.billingModel === "string" ? source.billingModel : null,
    plan: plan
      ? {
          id: typeof plan.id === "string" ? plan.id : null,
          name: typeof plan.name === "string" ? plan.name : null,
        }
      : null,
    freeAllowance: publicTree(source.freeAllowance) ?? null,
    limits: publicTree(source.limits) ?? null,
    activeJobs: publicTree(source.activeJobs) ?? null,
    credentialType: typeof source.credentialType === "string" ? source.credentialType : null,
    fields: fieldPaths(source),
  };
}

function pairRemaining(record: Record<string, unknown>): number | null {
  if (typeof record.remaining === "number") return record.remaining;
  const used = typeof record.used === "number" ? record.used : null;
  const max = typeof record.max === "number" ? record.max : typeof record.limit === "number" ? record.limit : null;
  if (used != null && max != null) return max - used;
  return null;
}

/** Remaining free video generations. Null when the account response does not say. */
export function freeGenerationsRemaining(allowance: unknown): number | null {
  if (!allowance || typeof allowance !== "object" || Array.isArray(allowance)) return null;
  const record = allowance as Record<string, unknown>;
  for (const key of ["generationsRemaining", "videoGenerationsRemaining", "remaining"] as const) {
    if (typeof record[key] === "number") return record[key];
  }
  for (const [key, value] of Object.entries(record)) {
    if (!/generat/i.test(key) || !value || typeof value !== "object" || Array.isArray(value)) continue;
    const nested = pairRemaining(value as Record<string, unknown>);
    if (nested != null) return nested;
  }
  return pairRemaining(record);
}

export async function readSyncAccount(): Promise<SyncLabsResult<SyncAccountView>> {
  const result = await syncFetch("/v2/account");
  if (!result.ok) return result;
  const view = syncAccountView(result.data);
  if (!view) return { ok: false, status: result.status, code: "SYNC_ACCOUNT_UNREADABLE" };
  return { ok: true, status: result.status, data: view };
}

export type SyncGenerationRecord = {
  httpStatus: number;
  status: string | null;
  error: string | null;
  errorCode: string | null;
  warnings: string[];
  outputDuration: number | null;
  hasOutput: boolean;
};

function shortProviderText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim();
  if (!text || text.includes("@")) return null;
  return text.slice(0, 180);
}

/** Reads the generation record without treating COMPLETED as proof of mouth animation. */
export function syncGenerationRecord(payload: unknown, httpStatus: number): SyncGenerationRecord {
  const row = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  const warnings = Array.isArray(row.warnings)
    ? row.warnings.flatMap((item) => {
        if (typeof item === "string") {
          const text = shortProviderText(item);
          return text ? [text] : [];
        }
        if (!item || typeof item !== "object") return [];
        const record = item as Record<string, unknown>;
        const text = shortProviderText(record.code) ?? shortProviderText(record.errorCode) ?? shortProviderText(record.message);
        return text ? [text] : [];
      }).slice(0, 8)
    : [];
  return {
    httpStatus,
    status: typeof row.status === "string" ? row.status : null,
    error: shortProviderText(row.error),
    errorCode: shortProviderText(row.errorCode),
    warnings,
    outputDuration: typeof row.outputDuration === "number" ? row.outputDuration : null,
    hasOutput: typeof row.outputUrl === "string" && row.outputUrl.startsWith("http"),
  };
}

/** Until 17 December 2026 an API generation can finish as COMPLETED while no frame was lip-synced. */
export function syncCompletedMayBeUnchanged(at = Date.now()): boolean {
  return at < Date.parse("2026-12-17T00:00:00Z");
}

/** A provider status, including COMPLETED, is not evidence that the mouth changed. */
export function syncStatusProvesLipsync(_status: string | null, _errorCode: string | null, _at = Date.now()): boolean {
  return false;
}

export async function createSync3BoxGeneration(input: {
  videoUrl: string;
  audioUrl: string;
  boundingBoxes: Array<[number, number, number, number]>;
  idempotencyKey: string;
}): Promise<SyncLabsResult<{ id: string; status: string; record: SyncGenerationRecord }>> {
  const body = buildSync3BoxRequest(input);
  if (!sync3BoxRequestIsLocked(body)) return { ok: false, status: 0, code: "SYNC3_BOXES_INVALID" };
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
  const record = syncGenerationRecord(result.data, result.status);
  return {
    ok: true,
    status: result.status,
    data: { id: row.id, status: record.status ?? "PENDING", record },
  };
}

export async function readSyncGeneration(id: string): Promise<SyncLabsResult<{
  status: string;
  outputUrl: string | null;
  errorCode: string | null;
  record: SyncGenerationRecord;
}>> {
  const result = await syncFetch(`/v2/generate/${encodeURIComponent(id)}`);
  if (!result.ok) return result;
  const row = result.data as { status?: unknown; outputUrl?: unknown; model?: unknown };
  if (row.model != null && row.model !== SYNC3_MODEL) {
    return { ok: false, status: result.status, code: "SYNC3_MODEL_MISMATCH" };
  }
  const record = syncGenerationRecord(result.data, result.status);
  return {
    ok: true,
    status: result.status,
    data: {
      status: record.status ?? "PENDING",
      outputUrl: typeof row.outputUrl === "string" && row.outputUrl.startsWith("http") ? row.outputUrl : null,
      errorCode: record.errorCode,
      record,
    },
  };
}
