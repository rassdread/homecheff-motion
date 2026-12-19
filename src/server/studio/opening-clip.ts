/**
 * First opening clip. The dry-run never calls Vidu.
 * A later owner confirmation may send once, after the paved opening exists.
 */

import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { OPENING_CLIP_LABEL, openingClipPreparation } from "@/lib/studio-2-opening-motion";
import { LOCAL_TEST_CUSTOMER_EMAIL, localTestCustomerAllowed } from "@/server/auth/local-test-customer";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";
import { assertViduApiKeyPresent, assertViduRealCallsEnabled, viduBaseUrl } from "@/server/video-providers/vidu-config";

const PROJECT_ID = "local-episode-onder-de-lampen";
const OPENING = path.join(process.cwd(), ".local-media", "orders", "approved-opening");
const TERRACE_RESULT = path.join(OPENING, "terrace", "result.png");
const ROOT = path.join(OPENING, "clip");

export function openingClipAllowed(input: {
  localFixture: boolean;
  localDatabase: boolean;
  localHost: boolean;
  ownerEmail: string;
  projectId: string;
  label: string;
}): boolean {
  return input.localFixture && input.localDatabase && input.localHost
    && input.ownerEmail === LOCAL_TEST_CUSTOMER_EMAIL
    && input.projectId === PROJECT_ID
    && input.label === OPENING_CLIP_LABEL;
}

export async function terraceResultReady(root = OPENING): Promise<boolean> {
  try {
    await readFile(path.join(root, "terrace", "result.png"));
    return true;
  } catch {
    return false;
  }
}

export async function writeOpeningClipDryRun(): Promise<ReturnType<typeof openingClipPreparation>> {
  const source = await sharp(path.join(OPENING, "protected.png")).metadata();
  const width = source.width ?? 0;
  const height = source.height ?? 0;
  const dryRun = {
    ...openingClipPreparation("terrace/result.png"),
    startPixels: `${width}×${height}`,
    startAspect: width / height === 0.5625 ? "9:16" : `${width}:${height}`,
    imageReady: await terraceResultReady(),
    note: "Vidu has no aspect_ratio field on img2video. The start image ratio is the video ratio. This dry-run is not sent.",
  };
  await writeFile(path.join(OPENING, "opening-clip-dry-run.json"), JSON.stringify(dryRun, null, 2));
  return dryRun;
}

export function inspectOpeningClip(file: string): {
  width: number | null;
  height: number | null;
  duration: number | null;
  audioStreams: number;
  matchesTarget: boolean;
} {
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], { encoding: "utf8" });
  if (probe.status !== 0) return { width: null, height: null, duration: null, audioStreams: 0, matchesTarget: false };
  const parsed = JSON.parse(probe.stdout) as { streams?: Array<{ codec_type?: string; width?: number; height?: number; duration?: string }>; format?: { duration?: string } };
  const video = parsed.streams?.find((stream) => stream.codec_type === "video");
  const audioStreams = parsed.streams?.filter((stream) => stream.codec_type === "audio").length ?? 0;
  const duration = Number(video?.duration ?? parsed.format?.duration ?? "");
  const width = video?.width ?? null;
  const height = video?.height ?? null;
  return {
    width,
    height,
    duration: Number.isFinite(duration) ? duration : null,
    audioStreams,
    matchesTarget: width === 1080 && height === 1920 && audioStreams === 0 && Number.isFinite(duration) && duration >= 5.5 && duration <= 6.2,
  };
}

export async function saveOpeningLastFrame(videoFile: string, frameFile: string): Promise<void> {
  const extracted = spawnSync("ffmpeg", ["-y", "-sseof", "-0.08", "-i", videoFile, "-frames:v", "1", frameFile], { encoding: "utf8" });
  if (extracted.status !== 0) throw new Error(extracted.stderr || "last frame failed");
}

export async function confirmOpeningClip(input: {
  confirmedLabel: string;
  projectId: string;
  ownerEmail: string;
  ownerId: string;
  localFixture: boolean;
  localDatabase: boolean;
  localHost: boolean;
  selectionApproved?: boolean;
  fetchImpl?: typeof fetch;
  root?: string;
  sourceFile?: string;
}) {
  if (!openingClipAllowed({ ...input, label: input.confirmedLabel })) {
    return { status: 403, body: { ok: false, code: "NOT_THE_LOCAL_OWNER", sent: false, providerRequests: 0 } };
  }
  if (input.selectionApproved !== true) {
    return { status: 409, body: { ok: false, code: "SELECTION_AWAITING_REVIEW", sent: false, providerRequests: 0 } };
  }
  const sourceFile = input.sourceFile ?? TERRACE_RESULT;
  try {
    await readFile(sourceFile);
  } catch {
    return { status: 409, body: { ok: false, code: "TERRACE_REQUIRED", sent: false, providerRequests: 0 } };
  }
  if (!input.fetchImpl) {
    try {
      assertViduRealCallsEnabled();
      assertViduApiKeyPresent();
    } catch {
      return { status: 409, body: { ok: false, code: "REAL_PROVIDER_NOT_AUTHORIZED", sent: false, providerRequests: 0 } };
    }
  }
  const root = input.root ?? ROOT;
  await mkdir(root, { recursive: true });
  const jpeg = await sharp(await readFile(sourceFile)).jpeg({ quality: 90 }).toBuffer();
  if (jpeg.byteLength >= 10 * 1024 * 1024) {
    return { status: 409, body: { ok: false, code: "IMAGE_TOO_LARGE", sent: false, providerRequests: 0 } };
  }
  const meta = await sharp(jpeg).metadata();
  const request = openingClipPreparation(`data:image/jpeg;base64,${jpeg.toString("base64")}`).request;
  const record = {
    id: "phase-51f34-opening-clip",
    ownerId: input.ownerId,
    projectId: input.projectId,
    model: request.model,
    resolution: request.resolution,
    duration: request.duration,
    audio: request.audio,
    is_rec: request.is_rec,
    off_peak: request.off_peak,
    startPixels: `${meta.width ?? 0}×${meta.height ?? 0}`,
    providerRequests: 1,
    retries: 0,
    status: "RUNNING",
    sent: true,
    startedAt: new Date().toISOString(),
  };
  try {
    await writeFile(path.join(root, "record.json"), JSON.stringify(record, null, 2), { flag: "wx" });
  } catch {
    return { status: 200, body: { ok: true, duplicate: true, sent: false, providerRequests: 0 } };
  }
  const sender = input.fetchImpl ?? fetch;
  const started = Date.now();
  let created: Response;
  try {
    created = await sender(`${viduBaseUrl()}/ent/v2/img2video`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(process.env.VIDU_API_KEY ? { Authorization: `Token ${process.env.VIDU_API_KEY.trim()}` } : {}),
      },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(60000),
    });
  } catch {
    await writeFile(path.join(root, "record.json"), JSON.stringify({ ...record, status: "UNCLEAR", retry: false, processingMs: Date.now() - started }, null, 2));
    return { status: 502, body: { ok: false, code: "UNCLEAR", sent: true, retry: false, providerRequests: 1 } };
  }
  const createdJson = await created.json().catch(() => ({})) as Record<string, unknown>;
  if (!created.ok || typeof createdJson.task_id !== "string") {
    await writeFile(path.join(root, "record.json"), JSON.stringify({ ...record, status: "REJECTED", retry: false, httpStatus: created.status }, null, 2));
    return { status: 502, body: { ok: false, code: "VIDU_REJECTED", sent: true, retry: false, providerRequests: 1 } };
  }
  const taskId = createdJson.task_id;
  let videoUrl = "";
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const polled = await sender(`${viduBaseUrl()}/ent/v2/tasks/${encodeURIComponent(taskId)}/creations`, {
      headers: process.env.VIDU_API_KEY ? { Authorization: `Token ${process.env.VIDU_API_KEY.trim()}` } : {},
      signal: AbortSignal.timeout(30000),
    });
    const polledJson = await polled.json().catch(() => ({})) as { state?: string; creations?: Array<{ url?: string }> };
    const state = String(polledJson.state ?? "").toLowerCase();
    if (state === "failed" || state === "error") {
      await writeFile(path.join(root, "record.json"), JSON.stringify({ ...record, status: "FAILED", taskId, retry: false }, null, 2));
      return { status: 502, body: { ok: false, code: "VIDU_FAILED", sent: true, retry: false, providerRequests: 1 } };
    }
    const url = polledJson.creations?.[0]?.url;
    if (state === "success" && url) {
      videoUrl = url;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  if (!videoUrl) {
    await writeFile(path.join(root, "record.json"), JSON.stringify({ ...record, status: "RUNNING", taskId, retry: false }, null, 2));
    return { status: 202, body: { ok: false, code: "STILL_RUNNING", sent: true, retry: false, providerRequests: 1, taskId } };
  }
  const video = Buffer.from(await (await sender(videoUrl)).arrayBuffer());
  const videoFile = path.join(root, "opening.mp4");
  await writeFile(videoFile, video);
  const inspected = inspectOpeningClip(videoFile);
  if (inspected.matchesTarget) {
    await saveOpeningLastFrame(videoFile, path.join(root, "last-frame.png"));
    if (!input.root) await saveOpeningLastFrame(videoFile, path.join(OPENING, "opening-last-frame.png"));
  }
  await writeFile(path.join(root, "record.json"), JSON.stringify({
    ...record,
    status: inspected.matchesTarget ? "COMPLETED" : "CHECK_FAILED",
    taskId,
    credits: typeof createdJson.credits === "number" ? createdJson.credits : null,
    inspected,
    retry: false,
    processingMs: Date.now() - started,
  }, null, 2));
  return { status: 200, body: { ok: inspected.matchesTarget, sent: true, providerRequests: 1, inspected, retry: false } };
}

export function localOpeningClipGate(request: Request, email: string) {
  let localDatabase = false;
  try {
    assertLocalTestDatabase();
    localDatabase = true;
  } catch {
    localDatabase = false;
  }
  return {
    localFixture: localCreativeFixtureEnabled(),
    localDatabase,
    localHost: localTestCustomerAllowed({ host: request.headers.get("host"), forwardedHost: request.headers.get("x-forwarded-host") }),
    ownerEmail: email,
    projectId: PROJECT_ID,
    label: OPENING_CLIP_LABEL,
  };
}
