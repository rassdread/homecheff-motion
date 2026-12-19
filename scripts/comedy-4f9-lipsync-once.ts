/**
 * One Vidu lip-sync on one accepted garden motion and one existing voice.
 * A started task is only polled. The grey studio clip is never used.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const MEDIA = "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private";
const ROOT = path.join(MEDIA, "phase4f9");
const CAP_USD = 9;
const CREDIT_USD = 0.005;

const JOBS: Record<string, { video: string; audio: string }> = {
  "cheff-surprise": { video: "motion/cheff-speak.mp4", audio: "audio/cheff-surprise.mp3" },
  "cheff-punchline": { video: "motion/cheff-speak.mp4", audio: "phase4f4j/cheff-audio.mp3" },
  "cheff-produce": { video: "motion/cheff-speak.mp4", audio: "audio/cheff-produce.mp3" },
  "rasta-pitch": { video: "motion/rasta-opening.mp4", audio: "audio/rasta-opening.mp3" },
  "rasta-grown": { video: "motion/rasta-speak.mp4", audio: "audio/rasta-grown.mp3" },
  "rasta-tomatoes": { video: "motion/rasta-speak.mp4", audio: "audio/rasta-tomatoes.mp3" },
  "rasta-broer": { video: "motion/rasta-speak.mp4", audio: "audio/rasta-broer.mp3" },
  "sergio-line": { video: "motion/sergio-speak.mp4", audio: "sergio-nl-voice/sergio-line-b-geamuseerd.mp3" },
  "sergio-line-v2": { video: "motion/sergio-speak.mp4", audio: "sergio-nl-voice/sergio-line-b-geamuseerd.mp3" },
  "cheff-punchline-4f11": { video: "motion/cheff-speak-4f11-close.mp4", audio: "phase4f4j/cheff-audio.mp3" },
  "cheff-surprise-4f11": { video: "motion/cheff-speak-4f11-close.mp4", audio: "audio/cheff-surprise.mp3" },
  "cheff-produce-4f11": { video: "motion/cheff-speak-4f11-close.mp4", audio: "audio/cheff-produce.mp3" },
  "rasta-dance-4f11": { video: "motion/rasta-dance-4f11.mp4", audio: "audio/rasta-opening.mp3" },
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

function spentUsd(): number {
  const file = path.join(ROOT, "spend.json");
  if (!existsSync(file)) return 0;
  const rows = JSON.parse(readFileSync(file, "utf8")) as Array<{ usd: number | null }>;
  return rows.reduce((sum, row) => sum + (typeof row.usd === "number" ? row.usd : 0), 0);
}

function remember(id: string, usd: number | null) {
  const file = path.join(ROOT, "spend.json");
  const rows = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as unknown[]) : [];
  rows.push({ id, usd, called: true, at: new Date().toISOString() });
  writeFileSync(file, JSON.stringify(rows, null, 2));
}

function duration(file: string): number {
  const value = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" });
  return Number(value.trim());
}

function sourceVideo(video: string, audio: string, out: string): number {
  const audioSeconds = duration(audio);
  const videoSeconds = duration(video);
  const pad = Math.max(0, audioSeconds - videoSeconds + 0.25);
  const length = pad > 0 ? audioSeconds + 0.25 : Math.min(videoSeconds, audioSeconds + 0.35);
  execFileSync("ffmpeg", ["-y", "-i", video, "-t", length.toFixed(2), "-an", "-vf", pad > 0 ? `tpad=stop_mode=clone:stop_duration=${pad.toFixed(2)},format=yuv420p` : "format=yuv420p", "-c:v", "libx264", "-profile:v", "main", "-level", "4.0", "-crf", "23", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-color_range", "tv", "-movflags", "+faststart", out], { stdio: "ignore" });
  return duration(out);
}

async function publicFile(file: string): Promise<string> {
  const bytes = readFileSync(file);
  const name = path.basename(file);
  const catbox = new FormData();
  catbox.set("reqtype", "fileupload");
  catbox.set("fileToUpload", new Blob([bytes]), name);
  const cat = await fetch("https://catbox.moe/user/api.php", { method: "POST", body: catbox });
  const catText = (await cat.text()).trim();
  if (cat.ok && catText.startsWith("https://")) return catText;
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
  if (!key) throw new Error("VIDU_API_KEY missing");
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

async function main() {
  loadEnv(".env", false);
  loadEnv(".env.local", true);
  const id = process.argv[2] ?? "";
  const job = JOBS[id];
  if (!job) throw new Error("lipsync id");
  const dir = path.join(ROOT, "lipsync");
  mkdirSync(dir, { recursive: true });
  const ledgerFile = path.join(dir, `${id}.json`);
  const videoFile = path.join(dir, `${id}.mp4`);
  const existing = existsSync(ledgerFile) ? (JSON.parse(readFileSync(ledgerFile, "utf8")) as { state?: string; taskId?: string; credits?: number }) : null;
  if (existing?.state === "success" && existsSync(videoFile)) {
    console.log(JSON.stringify({ id, called: false, state: "success", credits: existing.credits ?? null, spent: Number(spentUsd().toFixed(4)) }));
    return;
  }
  const audioPath = job.audio.startsWith("audio/") ? path.join(ROOT, job.audio) : path.join(MEDIA, job.audio);
  const videoPath = path.join(ROOT, job.video);
  const packed = path.join(dir, `${id}-source.mp4`);
  const seconds = existing?.taskId ? 5 : sourceVideo(videoPath, audioPath, packed);
  const quote = Math.ceil(seconds / 5) * 20 * CREDIT_USD;
  if (!existing?.taskId && spentUsd() + quote > CAP_USD) throw new Error(`budget stop ${spentUsd().toFixed(4)}`);
  let taskId = existing?.taskId ?? "";
  let credits = typeof existing?.credits === "number" ? existing.credits : null;
  if (!taskId) {
    const videoUrl = await publicFile(packed);
    const audioUrl = await publicFile(audioPath);
    const videoType = (await fetch(videoUrl, { headers: { Range: "bytes=0-32" } })).headers.get("content-type") ?? "";
    const audioType = (await fetch(audioUrl, { headers: { Range: "bytes=0-32" } })).headers.get("content-type") ?? "";
    if (!/video|octet-stream/i.test(videoType) || !/audio|mpeg|octet-stream/i.test(audioType)) {
      throw new Error(`host type ${videoType || "empty"}/${audioType || "empty"}`);
    }
    const created = await vidu("POST", "/ent/v2/lip-sync", {
      video_url: videoUrl,
      audio_url: audioUrl,
    });
    if (!created.ok || typeof created.json.task_id !== "string") {
      const message = typeof created.json.message === "string" ? created.json.message : `HTTP ${created.status}`;
      writeFileSync(ledgerFile, JSON.stringify({ state: "failed", error: message, at: new Date().toISOString() }, null, 2));
      throw new Error(message);
    }
    taskId = created.json.task_id;
    credits = typeof created.json.credits === "number" ? created.json.credits : null;
    writeFileSync(ledgerFile, JSON.stringify({ state: "created", taskId, credits, video: job.video, audio: job.audio, at: new Date().toISOString() }, null, 2));
    if (credits != null) remember(`${id}-lipsync`, Number((credits * CREDIT_USD).toFixed(4)));
  }
  const started = Date.now();
  let state = "created";
  let url: string | null = null;
  while (Date.now() - started < 240000) {
    await new Promise((resolve) => setTimeout(resolve, 8000));
    const polled = await vidu("GET", `/ent/v2/tasks/${encodeURIComponent(taskId)}/creations`);
    state = typeof polled.json.state === "string" ? polled.json.state : state;
    if (typeof polled.json.credits === "number") credits = polled.json.credits;
    url = creationUrl(polled.json);
    if (state === "success" && url) break;
    if (state === "failed") throw new Error("lipsync failed");
  }
  if (!url) throw new Error(`lipsync timeout ${state}`);
  const video = await fetch(url);
  if (!video.ok) throw new Error(`download HTTP ${video.status}`);
  writeFileSync(videoFile, Buffer.from(await video.arrayBuffer()));
  writeFileSync(ledgerFile, JSON.stringify({ state: "success", taskId, credits, video: job.video, audio: job.audio, at: new Date().toISOString() }, null, 2));
  console.log(JSON.stringify({ id, called: !existing?.taskId, state: "success", credits, spent: Number(spentUsd().toFixed(4)) }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "lipsync failed");
  process.exit(1);
});
