/**
 * One entrance plate from the last usable opening frame.
 * DESIGNER arrives on the terrace. Nothing is resent after a record exists.
 */

import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { buildViduImageToVideoRequestBody } from "@/lib/vidu-image-to-video-request";
import { viduBaseUrl } from "@/server/video-providers/vidu-config";

const OPENING = path.join(process.cwd(), ".local-media", "orders", "approved-opening");
const ROOT = path.join(OPENING, "entrance");
const FRAME = path.join(OPENING, "opening-usable-frame.png");
const PAVED = path.join(OPENING, "terrace", "result.png");
const DESIGNER = path.join(process.cwd(), ".local-media", "orders", "twee-beelden-echt", "designer.png");

const PROMPT = [
  "Continue this exact garden from the first image.",
  "Keep Rasta and CHEFF as the same stylized 3D characters, with the same faces, clothes, dreadlocks, chef hat and green apron.",
  "Rasta still holds the metal watering can upright. The water has stopped.",
  "Both already look toward the terrace on the right.",
  "Keep the five plants, pots, grass, fence, daylight and shadows.",
  "The paved terrace continues in from the right.",
  "DESIGNER arrives from the right on that terrace. She is the attached adult woman with the navy beret, long wavy brown hair with blonde highlights, lilac blouse, navy trousers and black heeled ankle boots.",
  "Show her full body, walking on the heels. No extra people.",
  "The garden stays photographic. Only the characters are stylized 3D.",
  "No text.",
].join(" ");

export async function produceEntrancePlate(): Promise<Record<string, unknown>> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { ok: false, code: "KEY_MISSING", sent: false, providerRequests: 0 };
  await mkdir(ROOT, { recursive: true });
  const record = {
    id: "phase-51f35-entrance",
    model: "gemini-nano-banana-3",
    imageSize: "2K",
    aspectRatio: "9:16",
    thinkingLevel: "minimal",
    providerRequests: 1,
    retries: 0,
    status: "RUNNING",
    sent: true,
    startedAt: new Date().toISOString(),
  };
  try {
    await writeFile(path.join(ROOT, "record.json"), JSON.stringify(record, null, 2), { flag: "wx" });
  } catch {
    return { ok: true, duplicate: true, sent: false, providerRequests: 0 };
  }
  const frame = await readFile(FRAME);
  const paved = await readFile(PAVED);
  const designer = await readFile(DESIGNER);
  const payload = {
    model: "gemini-nano-banana-3",
    input: [
      { type: "image", mime_type: "image/png", data: frame.toString("base64") },
      { type: "image", mime_type: "image/png", data: paved.toString("base64") },
      { type: "image", mime_type: "image/png", data: designer.toString("base64") },
      { type: "text", text: PROMPT },
    ],
    response_modalities: ["image"],
    response_format: { type: "image", mime_type: "image/png", aspect_ratio: "9:16", image_size: "2K" },
    generation_config: { thinking_level: "minimal" },
  };
  const started = Date.now();
  let response: Response;
  try {
    response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(180000),
    });
  } catch {
    await writeFile(path.join(ROOT, "record.json"), JSON.stringify({ ...record, status: "UNCLEAR", retry: false, processingMs: Date.now() - started }, null, 2));
    return { ok: false, code: "UNCLEAR", sent: true, retry: false, providerRequests: 1 };
  }
  if (!response.ok) {
    await writeFile(path.join(ROOT, "record.json"), JSON.stringify({ ...record, status: "REJECTED", retry: false, httpStatus: response.status }, null, 2));
    return { ok: false, code: "REJECTED", sent: true, retry: false, providerRequests: 1, httpStatus: response.status };
  }
  const body = await response.json() as Record<string, unknown>;
  const image = lastImage(body);
  if (!image) {
    await writeFile(path.join(ROOT, "record.json"), JSON.stringify({ ...record, status: "NO_IMAGE", retry: false }, null, 2));
    return { ok: false, code: "NO_IMAGE", sent: true, retry: false, providerRequests: 1 };
  }
  const raw = Buffer.from(image, "base64");
  await writeFile(path.join(ROOT, "plate.png"), raw);
  const meta = await sharp(raw).metadata();
  await writeFile(path.join(ROOT, "record.json"), JSON.stringify({
    ...record,
    status: "COMPLETED",
    width: meta.width ?? null,
    height: meta.height ?? null,
    calculatedUsd: null,
    invoicedUsd: null,
    processingMs: Date.now() - started,
    retry: false,
  }, null, 2));
  return { ok: true, sent: true, providerRequests: 1, width: meta.width ?? null, height: meta.height ?? null };
}

export async function produceEntranceClip(): Promise<Record<string, unknown>> {
  const key = process.env.VIDU_API_KEY?.trim();
  if (!key || process.env.VIDU_ENABLE_REAL_CALLS !== "true") {
    return { ok: false, code: "REAL_PROVIDER_NOT_AUTHORIZED", sent: false, providerRequests: 0 };
  }
  const plate = path.join(ROOT, "plate.png");
  try {
    await readFile(plate);
  } catch {
    return { ok: false, code: "PLATE_REQUIRED", sent: false, providerRequests: 0 };
  }
  const clipRoot = path.join(ROOT, "clip");
  await mkdir(clipRoot, { recursive: true });
  const jpeg = await sharp(await readFile(plate)).jpeg({ quality: 90 }).toBuffer();
  const request = buildViduImageToVideoRequestBody({
    imageUrl: `data:image/jpeg;base64,${jpeg.toString("base64")}`,
    duration: 4,
    prompt: "DESIGNER walks a few steps forward on the paved terrace toward Rasta and CHEFF. Her heeled boots stay visible. Rasta and CHEFF turn their eyes and heads toward her. Rasta keeps the watering can upright. The plants, pots, grass and garden stay in place. No camera cut, no new people, no clothing change. Mouths stay mostly closed.",
  });
  const record = {
    id: "phase-51f36-entrance-clip",
    model: request.model,
    resolution: request.resolution,
    duration: request.duration,
    audio: request.audio,
    providerRequests: 1,
    retries: 0,
    status: "RUNNING",
    sent: true,
    startedAt: new Date().toISOString(),
  };
  try {
    await writeFile(path.join(clipRoot, "record.json"), JSON.stringify(record, null, 2), { flag: "wx" });
  } catch {
    return { ok: true, duplicate: true, sent: false, providerRequests: 0 };
  }
  const created = await fetch(`${viduBaseUrl()}/ent/v2/img2video`, {
    method: "POST",
    headers: { "content-type": "application/json", Authorization: `Token ${key}` },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(60000),
  });
  const createdJson = await created.json().catch(() => ({})) as Record<string, unknown>;
  if (!created.ok || typeof createdJson.task_id !== "string") {
    await writeFile(path.join(clipRoot, "record.json"), JSON.stringify({ ...record, status: "REJECTED", retry: false, httpStatus: created.status }, null, 2));
    return { ok: false, code: "VIDU_REJECTED", sent: true, retry: false, providerRequests: 1 };
  }
  const taskId = createdJson.task_id;
  let videoUrl = "";
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const polled = await fetch(`${viduBaseUrl()}/ent/v2/tasks/${encodeURIComponent(taskId)}/creations`, {
      headers: { Authorization: `Token ${key}` },
      signal: AbortSignal.timeout(30000),
    });
    const polledJson = await polled.json().catch(() => ({})) as { state?: string; creations?: Array<{ url?: string }> };
    const state = String(polledJson.state ?? "").toLowerCase();
    if (state === "failed" || state === "error") {
      await writeFile(path.join(clipRoot, "record.json"), JSON.stringify({ ...record, status: "FAILED", taskId, retry: false }, null, 2));
      return { ok: false, code: "VIDU_FAILED", sent: true, retry: false, providerRequests: 1 };
    }
    const url = polledJson.creations?.[0]?.url;
    if (state === "success" && url) {
      videoUrl = url;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  if (!videoUrl) {
    await writeFile(path.join(clipRoot, "record.json"), JSON.stringify({ ...record, status: "RUNNING", taskId, retry: false }, null, 2));
    return { ok: false, code: "STILL_RUNNING", sent: true, retry: false, providerRequests: 1, taskId };
  }
  const videoFile = path.join(clipRoot, "entrance.mp4");
  const { downloadStudioMedia } = await import("@/lib/vercel-blob-config");
  await writeFile(videoFile, Buffer.from(await (await downloadStudioMedia(videoUrl)).arrayBuffer()));
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", videoFile], { encoding: "utf8" });
  const parsed = JSON.parse(probe.stdout || "{}") as { streams?: Array<{ codec_type?: string; width?: number; height?: number; duration?: string }>; format?: { duration?: string } };
  const video = parsed.streams?.find((stream) => stream.codec_type === "video");
  const audioStreams = parsed.streams?.filter((stream) => stream.codec_type === "audio").length ?? 0;
  const inspected = {
    width: video?.width ?? null,
    height: video?.height ?? null,
    duration: Number(video?.duration ?? parsed.format?.duration ?? ""),
    audioStreams,
  };
  await writeFile(path.join(clipRoot, "record.json"), JSON.stringify({
    ...record,
    status: inspected.width === 1080 && inspected.height === 1920 && audioStreams === 0 ? "COMPLETED" : "CHECK_FAILED",
    taskId,
    credits: typeof createdJson.credits === "number" ? createdJson.credits : null,
    inspected,
    retry: false,
  }, null, 2));
  return { ok: true, sent: true, providerRequests: 1, credits: createdJson.credits ?? null, inspected };
}

function lastImage(value: unknown): string | null {
  const found: string[] = [];
  walk(value, found);
  return found.at(-1) ?? null;
}

function walk(value: unknown, found: string[]): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) walk(item, found);
    return;
  }
  const record = value as Record<string, unknown>;
  const data = record.data;
  const mime = String(record.mime_type ?? record.mimeType ?? "");
  if (typeof data === "string" && data.length > 8 && mime.startsWith("image/")) found.push(data);
  for (const entry of Object.values(record)) {
    if (entry && typeof entry === "object") walk(entry, found);
  }
}
