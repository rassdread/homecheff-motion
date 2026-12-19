/**
 * Onder de lampen production helpers for phase 5.1F.30.
 * Send-once records. No retries. Does not print secrets.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.join(process.cwd(), ".local-media", "orders", "approved-opening", "prod-51f30");
const LEDGER = path.join(process.cwd(), ".local-media", "orders", "approved-opening", "production-ledger.json");

function loadEnv(file: string, override: boolean) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;
    if (!override && process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^"|"$/g, "");
  }
}

function lastImage(value: unknown): string | null {
  const found: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const record = node as Record<string, unknown>;
    const data = record.data;
    const mime = String(record.mime_type ?? record.mimeType ?? "");
    if (typeof data === "string" && data.length > 8 && mime.startsWith("image/")) found.push(data);
    for (const entry of Object.values(record)) {
      if (entry && typeof entry === "object") walk(entry);
    }
  };
  walk(value);
  return found.at(-1) ?? null;
}

function appendLedger(order: Record<string, unknown>) {
  const current = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, "utf8")) as { orders?: unknown[]; knownNewUsd?: number } : { orders: [] };
  const orders = Array.isArray(current.orders) ? current.orders : [];
  if (orders.some((row) => row && typeof row === "object" && (row as { id?: string }).id === order.id)) return;
  orders.push(order);
  const known = orders.reduce((sum, row) => {
    if (!row || typeof row !== "object") return sum;
    const item = row as { usd?: number; listImageUsd?: number };
    return sum + (typeof item.usd === "number" ? item.usd : 0) + (typeof item.listImageUsd === "number" ? item.listImageUsd : 0);
  }, 0);
  writeFileSync(LEDGER, JSON.stringify({ ...current, orders, knownNewUsd: Math.round(known * 10000) / 10000 }, null, 2));
}

async function geminiPlate(id: string, images: string[], prompt: string) {
  const dir = path.join(ROOT, id);
  mkdirSync(dir, { recursive: true });
  const recordFile = path.join(dir, "record.json");
  if (existsSync(recordFile)) {
    console.log(JSON.stringify({ id, duplicate: true, sent: false }));
    return;
  }
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new Error("KEY_MISSING");
  const record = { id, model: "gemini-nano-banana-3", imageSize: "2K", aspectRatio: "9:16", providerRequests: 1, retries: 0, status: "RUNNING", sent: true, startedAt: new Date().toISOString() };
  writeFileSync(recordFile, JSON.stringify(record, null, 2), { flag: "wx" });
  const input = [
    ...images.map((file) => ({ type: "image", mime_type: file.endsWith(".jpg") || file.endsWith(".jpeg") ? "image/jpeg" : "image/png", data: readFileSync(file).toString("base64") })),
    { type: "text", text: prompt },
  ];
  const started = Date.now();
  let response: Response;
  try {
    response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        model: "gemini-nano-banana-3",
        input,
        response_modalities: ["image"],
        response_format: { type: "image", mime_type: "image/png", aspect_ratio: "9:16", image_size: "2K" },
        generation_config: { thinking_level: "minimal" },
      }),
      signal: AbortSignal.timeout(180000),
    });
  } catch {
    writeFileSync(recordFile, JSON.stringify({ ...record, status: "UNCLEAR", retry: false, processingMs: Date.now() - started }, null, 2));
    throw new Error("UNCLEAR");
  }
  if (!response.ok) {
    writeFileSync(recordFile, JSON.stringify({ ...record, status: "REJECTED", retry: false, httpStatus: response.status }, null, 2));
    throw new Error(`REJECTED ${response.status}`);
  }
  const body = await response.json() as Record<string, unknown>;
  const image = lastImage(body);
  if (!image) {
    writeFileSync(recordFile, JSON.stringify({ ...record, status: "NO_IMAGE", retry: false }, null, 2));
    throw new Error("NO_IMAGE");
  }
  const raw = Buffer.from(image, "base64");
  const plate = path.join(dir, "plate.png");
  writeFileSync(plate, raw);
  const meta = await sharp(raw).metadata();
  writeFileSync(recordFile, JSON.stringify({ ...record, status: "COMPLETED", width: meta.width ?? null, height: meta.height ?? null, calculatedUsd: null, invoicedUsd: null, listImageUsd: 0.0504, processingMs: Date.now() - started, retry: false }, null, 2));
  appendLedger({ id, status: "COMPLETED", providerRequests: 1, imageSize: "2K", calculatedUsd: null, listImageUsd: 0.0504 });
  console.log(JSON.stringify({ id, ok: true, width: meta.width, height: meta.height, processingMs: Date.now() - started }));
}

async function viduStartEnd(id: string, startFile: string, endFile: string, seconds: number, prompt: string) {
  const dir = path.join(ROOT, id);
  mkdirSync(dir, { recursive: true });
  const recordFile = path.join(dir, "record.json");
  if (existsSync(recordFile)) {
    console.log(JSON.stringify({ id, duplicate: true, sent: false }));
    return;
  }
  const key = process.env.VIDU_API_KEY?.trim();
  if (!key || process.env.VIDU_ENABLE_REAL_CALLS !== "true") throw new Error("REAL_PROVIDER_NOT_AUTHORIZED");
  const startJpeg = await sharp(readFileSync(startFile)).resize(1080, 1920, { fit: "cover" }).jpeg({ quality: 90 }).toBuffer();
  const endJpeg = await sharp(readFileSync(endFile)).resize(1080, 1920, { fit: "cover" }).jpeg({ quality: 90 }).toBuffer();
  const request = {
    model: "viduq3-turbo",
    images: [
      `data:image/jpeg;base64,${startJpeg.toString("base64")}`,
      `data:image/jpeg;base64,${endJpeg.toString("base64")}`,
    ],
    prompt,
    duration: seconds,
    resolution: "1080p",
    audio: false,
    off_peak: false,
  };
  const record = { id, model: request.model, resolution: request.resolution, duration: seconds, audio: false, kind: "start-end", providerRequests: 1, retries: 0, status: "RUNNING", sent: true, startedAt: new Date().toISOString() };
  writeFileSync(recordFile, JSON.stringify(record, null, 2), { flag: "wx" });
  const base = (process.env.VIDU_BASE_URL || "https://api.vidu.com").replace(/\/$/, "");
  const created = await fetch(`${base}/ent/v2/start-end2video`, {
    method: "POST",
    headers: { "content-type": "application/json", Authorization: `Token ${key}` },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(60000),
  });
  const createdJson = await created.json().catch(() => ({})) as Record<string, unknown>;
  if (!created.ok || typeof createdJson.task_id !== "string") {
    writeFileSync(recordFile, JSON.stringify({ ...record, status: "REJECTED", retry: false, httpStatus: created.status, providerMessage: typeof createdJson.message === "string" ? createdJson.message : null }, null, 2));
    throw new Error("VIDU_REJECTED");
  }
  await finishVidu(dir, recordFile, record, createdJson, key, base, seconds);
}

async function finishVidu(dir: string, recordFile: string, record: Record<string, unknown>, createdJson: Record<string, unknown>, key: string, base: string, seconds: number) {
  const taskId = String(createdJson.task_id);
  let videoUrl = "";
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const polled = await fetch(`${base}/ent/v2/tasks/${encodeURIComponent(taskId)}/creations`, {
      headers: { Authorization: `Token ${key}` },
      signal: AbortSignal.timeout(30000),
    });
    const polledJson = await polled.json().catch(() => ({})) as { state?: string; creations?: Array<{ url?: string }> };
    const state = String(polledJson.state ?? "").toLowerCase();
    if (state === "failed" || state === "error") {
      writeFileSync(recordFile, JSON.stringify({ ...record, status: "FAILED", taskId, retry: false }, null, 2));
      throw new Error("VIDU_FAILED");
    }
    const url = polledJson.creations?.[0]?.url;
    if (state === "success" && url) {
      videoUrl = url;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  if (!videoUrl) {
    writeFileSync(recordFile, JSON.stringify({ ...record, status: "RUNNING", taskId, retry: false }, null, 2));
    throw new Error("STILL_RUNNING");
  }
  const videoFile = path.join(dir, "clip.mp4");
  writeFileSync(videoFile, Buffer.from(await (await fetch(videoUrl)).arrayBuffer()));
  writeFileSync(path.join(dir, "source-url.txt"), videoUrl);
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", videoFile], { encoding: "utf8" });
  const parsed = JSON.parse(probe.stdout || "{}") as { streams?: Array<{ codec_type?: string; width?: number; height?: number; duration?: string }>; format?: { duration?: string } };
  const video = parsed.streams?.find((stream) => stream.codec_type === "video");
  const audioStreams = parsed.streams?.filter((stream) => stream.codec_type === "audio").length ?? 0;
  const credits = typeof createdJson.credits === "number" ? createdJson.credits : seconds * 13;
  const usd = Math.round(credits * 0.005 * 10000) / 10000;
  writeFileSync(recordFile, JSON.stringify({
    ...record,
    status: video?.width === 1080 && video?.height === 1920 && audioStreams === 0 ? "COMPLETED" : "CHECK_FAILED",
    taskId,
    credits,
    usd,
    inspected: { width: video?.width ?? null, height: video?.height ?? null, duration: Number(video?.duration ?? parsed.format?.duration ?? ""), audioStreams },
    retry: false,
  }, null, 2));
  appendLedger({ id: record.id, status: "COMPLETED", providerRequests: 1, credits, usd, width: video?.width ?? null, height: video?.height ?? null, duration: Number(video?.duration ?? parsed.format?.duration ?? ""), audioStreams });
  console.log(JSON.stringify({ id: record.id, ok: true, credits, usd, width: video?.width, height: video?.height, duration: video?.duration ?? parsed.format?.duration }));
}

async function viduClip(id: string, plate: string, seconds: number, prompt: string) {
  const dir = path.join(ROOT, id);
  mkdirSync(dir, { recursive: true });
  const recordFile = path.join(dir, "record.json");
  if (existsSync(recordFile)) {
    console.log(JSON.stringify({ id, duplicate: true, sent: false }));
    return;
  }
  const key = process.env.VIDU_API_KEY?.trim();
  if (!key || process.env.VIDU_ENABLE_REAL_CALLS !== "true") throw new Error("REAL_PROVIDER_NOT_AUTHORIZED");
  const jpeg = await sharp(readFileSync(plate)).jpeg({ quality: 90 }).toBuffer();
  if (jpeg.byteLength >= 10 * 1024 * 1024) throw new Error("IMAGE_TOO_LARGE");
  const request = {
    model: "viduq3-turbo",
    images: [`data:image/jpeg;base64,${jpeg.toString("base64")}`],
    prompt,
    duration: seconds,
    resolution: "1080p",
    audio: false,
    is_rec: false,
    off_peak: false,
  };
  const record = { id, model: request.model, resolution: request.resolution, duration: seconds, audio: false, providerRequests: 1, retries: 0, status: "RUNNING", sent: true, startedAt: new Date().toISOString() };
  writeFileSync(recordFile, JSON.stringify(record, null, 2), { flag: "wx" });
  const base = (process.env.VIDU_BASE_URL || "https://api.vidu.com").replace(/\/$/, "");
  const created = await fetch(`${base}/ent/v2/img2video`, {
    method: "POST",
    headers: { "content-type": "application/json", Authorization: `Token ${key}` },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(60000),
  });
  const createdJson = await created.json().catch(() => ({})) as Record<string, unknown>;
  if (!created.ok || typeof createdJson.task_id !== "string") {
    writeFileSync(recordFile, JSON.stringify({ ...record, status: "REJECTED", retry: false, httpStatus: created.status }, null, 2));
    throw new Error("VIDU_REJECTED");
  }
  await finishVidu(dir, recordFile, record, createdJson, key, base, seconds);
}

async function main() {
  loadEnv(".env", false);
  loadEnv(".env.local", true);
  mkdirSync(ROOT, { recursive: true });
  const cmd = process.argv[2];
  if (cmd === "plate") {
    const id = process.argv[3];
    const prompt = process.argv[4];
    const images = process.argv.slice(5);
    if (!id || !prompt || images.length < 1) throw new Error("plate id prompt images...");
    await geminiPlate(id, images, prompt);
    return;
  }
  if (cmd === "clip") {
    const id = process.argv[3];
    const plate = process.argv[4];
    const seconds = Number(process.argv[5]);
    const prompt = process.argv[6];
    if (!id || !plate || !prompt || !Number.isInteger(seconds)) throw new Error("clip id plate seconds prompt");
    await viduClip(id, plate, seconds, prompt);
    return;
  }
  if (cmd === "startend") {
    const id = process.argv[3];
    const startFile = process.argv[4];
    const endFile = process.argv[5];
    const seconds = Number(process.argv[6]);
    const prompt = process.argv[7];
    if (!id || !startFile || !endFile || !prompt || !Number.isInteger(seconds)) throw new Error("startend id start end seconds prompt");
    await viduStartEnd(id, startFile, endFile, seconds, prompt);
    return;
  }
  throw new Error("cmd");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "failed");
  process.exit(1);
});
