/**
 * One-face Vidu lipsync for Onder de lampen 5.1F.30.
 * Send-once records. Uses isolated dialogue stems. No provider audio mix.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.join(process.cwd(), ".local-media", "orders", "approved-opening", "prod-51f30");
const LEDGER = path.join(process.cwd(), ".local-media", "orders", "approved-opening", "production-ledger.json");
const SPEECH = path.join(process.cwd(), ".local-media", "speech", "local-episode-onder-de-lampen");

const JOBS: Record<string, { video: string; audio: string }> = {
  hello: { video: "designer-hello/clip.mp4", audio: "hello-15e994b4a8ee7242e6be.mp3" },
  count: { video: "rasta-count/clip.mp4", audio: "count-f15696c041bb8026a4da.mp3" },
  lamps: { video: "lamps-speak/clip.mp4", audio: "lamps-8c32a638fa40349f82bc.mp3" },
  twenty: { video: "twenty-shock-safe/clip.mp4", audio: "v3-twenty-a18c7e7e4b76f91f5706.mp3" },
  self: { video: "self-speak/clip.mp4", audio: "v4-self-9cde875343d4fae54d3c.mp3" },
  same: { video: "same-speak/clip.mp4", audio: "v4-same-08da9086edf47058c172.mp3" },
  cheff: { video: "cheff-speak/clip.mp4", audio: "v3-added-cheff-91bb5db85d77965afbdf.mp3" },
  come: { video: "come-speak/clip.mp4", audio: "come-b02a5cf0657dc2fcf5ae.mp3" },
  no: { video: "sergio-no/clip.mp4", audio: "v3-no-d5374dd99fee46e189c9.mp3" },
  close: { video: "sergio-close-safe/clip.mp4", audio: "close-93e6999bf07e53211780.mp3" },
};

function loadEnv(file: string, override: boolean) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;
    if (!override && process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^"|"$/g, "");
  }
}

function duration(file: string): number {
  return Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" }).trim());
}

function appendLedger(order: Record<string, unknown>) {
  const current = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, "utf8")) as { orders?: unknown[] } : { orders: [] };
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

async function publicFile(file: string): Promise<string> {
  const bytes = readFileSync(file);
  const name = path.basename(file);
  const catbox = new FormData();
  catbox.set("reqtype", "fileupload");
  catbox.set("fileToUpload", new Blob([bytes]), name);
  const cat = await fetch("https://catbox.moe/user/api.php", { method: "POST", body: catbox });
  const catText = (await cat.text()).trim();
  if (cat.ok && catText.startsWith("https://")) {
    const probe = await fetch(catText, { headers: { Range: "bytes=0-64" } });
    const type = probe.headers.get("content-type") ?? "";
    if (probe.ok && /video|audio|mpeg|octet-stream|mp4/i.test(type)) return catText;
  }
  const tmp = new FormData();
  tmp.set("file", new Blob([bytes]), name);
  const tmpRes = await fetch("https://tmpfiles.org/api/v1/upload", { method: "POST", body: tmp });
  const tmpJson = (await tmpRes.json().catch(() => null)) as { data?: { url?: string } } | null;
  const direct = (tmpJson?.data?.url ?? "").replace("://tmpfiles.org/", "://tmpfiles.org/dl/");
  if (tmpRes.ok && direct.startsWith("https://tmpfiles.org/dl/")) return direct;
  throw new Error(`upload HTTP ${cat.status}/${tmpRes.status}`);
}

async function vidu(method: string, urlPath: string, body?: unknown) {
  const key = process.env.VIDU_API_KEY?.trim();
  if (!key || process.env.VIDU_ENABLE_REAL_CALLS !== "true") throw new Error("REAL_PROVIDER_NOT_AUTHORIZED");
  const base = (process.env.VIDU_BASE_URL || "https://api.vidu.com").replace(/\/$/, "");
  const response = await fetch(`${base}${urlPath}`, {
    method,
    headers: {
      Authorization: `Token ${key}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: response.ok, status: response.status, json };
}

function creationUrl(json: Record<string, unknown>): string | null {
  const creations = json.creations;
  if (!Array.isArray(creations) || !creations[0] || typeof creations[0] !== "object") return null;
  const url = (creations[0] as { url?: string }).url;
  return typeof url === "string" && url.startsWith("http") ? url : null;
}

async function lipsync(id: string) {
  const job = JOBS[id];
  if (!job) throw new Error("lipsync id");
  const dir = path.join(ROOT, "lipsync", id);
  mkdirSync(dir, { recursive: true });
  const recordFile = path.join(dir, "record.json");
  const videoFile = path.join(dir, "clip.mp4");
  const existing = existsSync(recordFile) ? JSON.parse(readFileSync(recordFile, "utf8")) as { status?: string; taskId?: string; credits?: number } : null;
  if (existing?.status === "COMPLETED" && existsSync(videoFile)) {
    console.log(JSON.stringify({ id, duplicate: true, sent: false }));
    return;
  }
  const videoPath = path.join(ROOT, job.video);
  const audioPath = path.join(SPEECH, job.audio);
  if (!existsSync(videoPath) || !existsSync(audioPath)) throw new Error("lipsync source missing");
  const packed = path.join(dir, "source.mp4");
  const retryFailed = existing?.status === "FAILED" || existing?.status === "REJECTED";
  if (!existing?.taskId || retryFailed) {
    const audioSeconds = duration(audioPath);
    const videoSeconds = duration(videoPath);
    const target = Math.max(audioSeconds + 0.25, 1.2);
    const needsStretch = videoSeconds + 0.04 < target;
    const length = needsStretch ? target : Math.min(videoSeconds, Math.max(audioSeconds + 0.25, 1.2));
    const vf = needsStretch
      ? `setpts=${(target / videoSeconds).toFixed(5)}*PTS,fps=24,scale=1080:1920,format=yuv420p`
      : "fps=24,scale=1080:1920,format=yuv420p";
    execFileSync("ffmpeg", ["-y", "-i", videoPath, "-t", length.toFixed(2), "-an", "-vf", vf, "-c:v", "libx264", "-profile:v", "main", "-level", "4.0", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", "24", "-color_range", "tv", "-colorspace", "bt709", "-movflags", "+faststart", packed], { stdio: "ignore" });
  }
  let taskId = retryFailed ? "" : (existing?.taskId ?? "");
  let credits = typeof existing?.credits === "number" ? existing.credits : null;
  if (!taskId) {
    const wavPath = path.join(dir, "speech.wav");
    execFileSync("ffmpeg", ["-y", "-threads", "2", "-i", audioPath, "-ac", "1", "-ar", "44100", "-c:a", "pcm_s16le", wavPath], { stdio: "ignore" });
    const videoUrl = await publicFile(packed);
    const audioUrl = await publicFile(wavPath);
    const created = await vidu("POST", "/ent/v2/lip-sync", { video_url: videoUrl, audio_url: audioUrl });
    if (!created.ok || typeof created.json.task_id !== "string") {
      writeFileSync(recordFile, JSON.stringify({ id, status: "REJECTED", retry: false, httpStatus: created.status, providerMessage: typeof created.json.message === "string" ? created.json.message : null }, null, 2));
      throw new Error("VIDU_REJECTED");
    }
    taskId = created.json.task_id;
    credits = typeof created.json.credits === "number" ? created.json.credits : null;
    writeFileSync(recordFile, JSON.stringify({ id, status: "RUNNING", taskId, credits, video: job.video, audio: job.audio, sent: true, retry: Boolean(retryFailed), previousTaskId: existing?.taskId ?? null, startedAt: new Date().toISOString() }, null, 2));
  }
  const started = Date.now();
  let url: string | null = null;
  let state = "created";
  while (Date.now() - started < 300000) {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    const polled = await vidu("GET", `/ent/v2/tasks/${encodeURIComponent(taskId)}/creations`);
    state = typeof polled.json.state === "string" ? polled.json.state : state;
    if (typeof polled.json.credits === "number") credits = polled.json.credits;
    url = creationUrl(polled.json);
    if (state === "success" && url) break;
    if (state === "failed" || state === "error") {
      writeFileSync(recordFile, JSON.stringify({ id, status: "FAILED", taskId, retry: false, errCode: typeof polled.json.err_code === "string" ? polled.json.err_code : null, credits }, null, 2));
      throw new Error(`VIDU_FAILED ${typeof polled.json.err_code === "string" ? polled.json.err_code : ""}`.trim());
    }
  }
  if (!url) {
    writeFileSync(recordFile, JSON.stringify({ id, status: "RUNNING", taskId, retry: false }, null, 2));
    throw new Error("STILL_RUNNING");
  }
  writeFileSync(videoFile, Buffer.from(await (await fetch(url)).arrayBuffer()));
  const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", videoFile], { encoding: "utf8" })) as { streams?: Array<{ codec_type?: string; width?: number; height?: number; duration?: string }>; format?: { duration?: string } };
  const video = probe.streams?.find((stream) => stream.codec_type === "video");
  const usd = credits != null ? Math.round(credits * 0.005 * 10000) / 10000 : null;
  writeFileSync(recordFile, JSON.stringify({ id, status: "COMPLETED", taskId, credits, usd, video: job.video, audio: job.audio, inspected: { width: video?.width ?? null, height: video?.height ?? null, duration: Number(video?.duration ?? probe.format?.duration ?? "") }, retry: false }, null, 2));
  appendLedger({ id: `lipsync-${id}`, status: "COMPLETED", providerRequests: 1, credits, usd, width: video?.width ?? null, height: video?.height ?? null, duration: Number(video?.duration ?? probe.format?.duration ?? "") });
  console.log(JSON.stringify({ id, ok: true, credits, usd, width: video?.width, height: video?.height, duration: video?.duration ?? probe.format?.duration }));
}

async function main() {
  loadEnv(".env", false);
  loadEnv(".env.local", true);
  const id = process.argv[2] ?? "";
  if (id === "all") {
    for (const key of Object.keys(JOBS)) await lipsync(key);
    return;
  }
  await lipsync(id);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "failed");
  process.exit(1);
});
