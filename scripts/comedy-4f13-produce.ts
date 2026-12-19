/**
 * 4F.13 paid corrections. One command, one new job.
 * A finished ledger is never sent again. The ceiling is $10 including earlier spend.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { preparedImageEdit } from "@/lib/comedy-image-edit-plan";
import { executeInternalReferenceEdit } from "@/lib/internal-reference-edit";
import { LIVE_IMAGE_MODEL } from "@/lib/openai-image-generation";
import { SERGIO_FACE_QUALITY, SERGIO_FACE_SIZE } from "@/lib/sergio-face-reference";
import { GROUP_END_DANCE, RASTA_REGGAE_DANCE, REGGAE_INSTRUMENTAL_PROMPT, SERGIO_PRESENCE } from "@/lib/studio-2-comedy-direction";

const MEDIA = "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private";
const ROOT = path.join(MEDIA, "phase4f9");
const CAP_USD = 10;
const CREDIT_USD = 0.005;
const MUSIC_USD_PER_MINUTE = 0.15;

const MOTION: Record<string, { plate: string; seconds: number; prompt: string }> = {
  "rasta-dance-4f13": { plate: "rasta-garden-plate.png", seconds: 6, prompt: RASTA_REGGAE_DANCE },
  "rasta-dance-4f13b": {
    plate: "rasta-garden-plate.png",
    seconds: 6,
    prompt: `${RASTA_REGGAE_DANCE} Both feet stay in the same small patch of grass for the whole clip. He does not walk forward, backward or across the lawn. The dance is in his hips, knees, shoulders and dreadlocks, and he looks toward the camera.`,
  },
  "sergio-presence-4f13": { plate: "sergio-garden-plate.png", seconds: 5, prompt: SERGIO_PRESENCE },
  "group-dance-4f13": { plate: "group-plate-4f13.png", seconds: 5, prompt: GROUP_END_DANCE },
};

const LIPSYNC: Record<string, { video: string; audio: string }> = {
  "rasta-opening-4f13": { video: "motion/rasta-dance-4f13b.mp4", audio: "audio/rasta-opening.mp3" },
  "sergio-dry-4f13": { video: "motion/sergio-presence-4f13.mp4", audio: "sergio-line-a-droog.mp3" },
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

function room(quote: number) {
  const spent = spentUsd();
  if (spent + quote > CAP_USD + 0.0001) throw new Error(`budget stop ${spent.toFixed(4)} + ${quote.toFixed(4)}`);
}

function fileOf(name: string): string {
  const map: Record<string, string> = {
    "f4n-rasta-master.png": "phase4f4n/rasta-neutral-master.png",
    "sergio-face-master.png": "sergio-references/sergio-face-master.png",
    "sergio-wall-full.jpg": "sergio-references/HomeCheff-Sergio-wall-full.jpg",
    "f4n-cheff-master.png": "phase4f4n/cheff-neutral-master.png",
    "journey-erasmus.jpg": "sergio-references/HomeCheff-The-Journey-source-erasmus.jpg",
    "f4l-garden.png": "phase4f4l/garden.png",
  };
  const relative = map[name];
  if (!relative) throw new Error(name);
  const file = path.join(MEDIA, relative);
  if (!existsSync(file)) throw new Error(`missing reference ${name}`);
  return file;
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

async function music() {
  const dir = path.join(ROOT, "film/4f13");
  mkdirSync(dir, { recursive: true });
  const mp3 = path.join(dir, "reggae-instrumental.mp3");
  const ledger = path.join(dir, "reggae-instrumental.json");
  if (existsSync(mp3) && existsSync(ledger)) {
    console.log(JSON.stringify({ id: "reggae-4f13", called: false, spent: Number(spentUsd().toFixed(4)) }));
    return;
  }
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) throw new Error("ELEVENLABS_API_KEY missing");
  room(0.1);
  const response = await fetch("https://api.elevenlabs.io/v1/music", {
    method: "POST",
    headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ prompt: REGGAE_INSTRUMENTAL_PROMPT, music_length_ms: 35000, force_instrumental: true }),
  });
  const type = response.headers.get("content-type") ?? "";
  if (!response.ok || !/audio|mpeg|octet-stream/i.test(type)) {
    const detail = await response.text().catch(() => "");
    throw new Error(`music HTTP ${response.status} ${detail.slice(0, 180)}`);
  }
  writeFileSync(mp3, Buffer.from(await response.arrayBuffer()));
  const seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3], { encoding: "utf8" }).trim());
  const usd = Number(((seconds / 60) * MUSIC_USD_PER_MINUTE).toFixed(4));
  remember("reggae-4f13", usd);
  writeFileSync(ledger, JSON.stringify({ state: "success", seconds, usd, prompt: REGGAE_INSTRUMENTAL_PROMPT, at: new Date().toISOString() }, null, 2));
  console.log(JSON.stringify({ id: "reggae-4f13", called: true, seconds, usd, spent: Number(spentUsd().toFixed(4)) }));
}

async function plate() {
  if (process.env.VERCEL !== "1" && process.env.RENDER !== "true") process.env.HC_LOCAL_CREATIVE_FIXTURE = "1";
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) throw new Error("OPENAI_API_KEY missing");
  const png = path.join(ROOT, "group-plate-4f13.png");
  const ledgerFile = path.join(ROOT, "group-plate-4f13.json");
  if (existsSync(png) && existsSync(ledgerFile)) {
    const record = JSON.parse(readFileSync(ledgerFile, "utf8")) as { status?: string };
    if (record.status === "completed") {
      console.log(JSON.stringify({ id: "group-plate-4f13", called: false, spent: Number(spentUsd().toFixed(4)) }));
      return;
    }
  }
  const plan = preparedImageEdit("group-plate");
  const names = plan.images.filter((image) => image.sends).map((image) => image.file);
  const required = ["sergio-face-master.png", "sergio-wall-full.jpg", "f4n-rasta-master.png", "f4n-cheff-master.png", "f4l-garden.png"];
  for (const name of required) {
    if (!names.includes(name)) throw new Error(`reference not in the order ${name}`);
  }
  const files = names.map(fileOf);
  room(0.45);
  const [source, ...rest] = files;
  const result = await executeInternalReferenceEdit({
    apiKey: key,
    model: LIVE_IMAGE_MODEL,
    prompt: `${plan.prompt} Rasta stands on the left and looks right. The real man stands in the center. CHEFF stands on the right and looks left. All three stand on the same lawn in front of the same fence.`,
    size: SERGIO_FACE_SIZE,
    quality: SERGIO_FACE_QUALITY,
    sourceFile: source,
    sourceBytes: readFileSync(source),
    sourceContentType: "image/png",
    additionalImages: rest.map((file) => ({
      filename: path.basename(file),
      bytes: readFileSync(file),
      contentType: file.endsWith(".jpg") ? "image/jpeg" : "image/png",
    })),
    outputPng: png,
    ledgerFile,
    provenance: "phase4f13-group-plate",
  });
  if (result.calledProvider) remember("group-plate-4f13", result.costUsd);
  const attached = result.record.attachedFiles ?? [];
  if (!attached.includes("sergio-face-master.png") || !attached.includes("HomeCheff-Sergio-wall-full.jpg")) {
    throw new Error("clothing reference was not attached");
  }
  console.log(JSON.stringify({
    id: "group-plate-4f13",
    called: result.calledProvider,
    ok: result.technicalOk,
    usd: result.costUsd,
    spent: Number(spentUsd().toFixed(4)),
    attached,
    error: result.record.error ?? null,
  }));
  if (!result.technicalOk) throw new Error(result.record.error ?? "plate failed");
}

async function motion(id: string) {
  const job = MOTION[id];
  if (!job) throw new Error("motion id");
  if (id === "group-dance-4f13" && !existsSync(path.join(ROOT, "group-plate-4f13-approved.json"))) {
    throw new Error("group plate is not approved");
  }
  const plate = path.join(ROOT, job.plate);
  if (!existsSync(plate)) throw new Error(`missing plate ${job.plate}`);
  const dir = path.join(ROOT, "motion");
  mkdirSync(dir, { recursive: true });
  const ledgerFile = path.join(dir, `${id}.json`);
  const videoFile = path.join(dir, `${id}.mp4`);
  const existing = existsSync(ledgerFile) ? (JSON.parse(readFileSync(ledgerFile, "utf8")) as { state?: string; taskId?: string; credits?: number }) : null;
  if (existing?.state === "success" && existsSync(videoFile)) {
    console.log(JSON.stringify({ id, called: false, state: "success", spent: Number(spentUsd().toFixed(4)) }));
    return;
  }
  const quote = job.seconds * 13 * CREDIT_USD;
  if (!existing?.taskId) room(quote);
  let taskId = existing?.taskId ?? "";
  let credits = typeof existing?.credits === "number" ? existing.credits : null;
  if (!taskId) {
    const bytes = readFileSync(plate);
    const created = await vidu("POST", "/ent/v2/img2video", {
      model: "viduq3-turbo",
      images: [`data:image/png;base64,${bytes.toString("base64")}`],
      prompt: job.prompt,
      duration: job.seconds,
      resolution: "1080p",
      audio: false,
      off_peak: false,
    });
    if (!created.ok || typeof created.json.task_id !== "string") {
      const message = typeof created.json.message === "string" ? created.json.message : `HTTP ${created.status}`;
      writeFileSync(ledgerFile, JSON.stringify({ state: "failed", error: message, at: new Date().toISOString() }, null, 2));
      throw new Error(message);
    }
    taskId = created.json.task_id;
    credits = typeof created.json.credits === "number" ? created.json.credits : null;
    writeFileSync(ledgerFile, JSON.stringify({ state: "created", taskId, credits, seconds: job.seconds, plate: job.plate, at: new Date().toISOString() }, null, 2));
    if (credits != null) remember(`${id}-motion`, Number((credits * CREDIT_USD).toFixed(4)));
  }
  const started = Date.now();
  let state = "created";
  let url: string | null = null;
  while (Date.now() - started < 300000) {
    await new Promise((resolve) => setTimeout(resolve, 8000));
    const polled = await vidu("GET", `/ent/v2/tasks/${encodeURIComponent(taskId)}/creations`);
    state = typeof polled.json.state === "string" ? polled.json.state : state;
    if (typeof polled.json.credits === "number") credits = polled.json.credits;
    url = creationUrl(polled.json);
    if (state === "success" && url) break;
    if (state === "failed") throw new Error("motion failed");
  }
  if (!url) throw new Error(`motion timeout ${state}`);
  const video = await fetch(url);
  if (!video.ok) throw new Error(`download HTTP ${video.status}`);
  writeFileSync(videoFile, Buffer.from(await video.arrayBuffer()));
  writeFileSync(ledgerFile, JSON.stringify({ state: "success", taskId, credits, seconds: job.seconds, plate: job.plate, video: videoFile, at: new Date().toISOString() }, null, 2));
  console.log(JSON.stringify({ id, called: !existing?.taskId, state: "success", credits, spent: Number(spentUsd().toFixed(4)) }));
}

function duration(file: string): number {
  return Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" }).trim());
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

async function lipsync(id: string) {
  const job = LIPSYNC[id];
  if (!job) throw new Error("lipsync id");
  const dir = path.join(ROOT, "lipsync");
  mkdirSync(dir, { recursive: true });
  const ledgerFile = path.join(dir, `${id}.json`);
  const videoFile = path.join(dir, `${id}.mp4`);
  const existing = existsSync(ledgerFile) ? (JSON.parse(readFileSync(ledgerFile, "utf8")) as { state?: string; taskId?: string; credits?: number }) : null;
  if (existing?.state === "success" && existsSync(videoFile)) {
    console.log(JSON.stringify({ id, called: false, state: "success", spent: Number(spentUsd().toFixed(4)) }));
    return;
  }
  const videoPath = path.join(ROOT, job.video);
  const audioPath = job.audio.startsWith("audio/") ? path.join(ROOT, job.audio) : path.join(MEDIA, "sergio-nl-voice", job.audio);
  if (!existsSync(videoPath) || !existsSync(audioPath)) throw new Error("lipsync source missing");
  const packed = path.join(dir, `${id}-source.mp4`);
  const seconds = existing?.taskId ? duration(videoPath) : duration(videoPath);
  if (!existing?.taskId) {
    execFileSync("ffmpeg", ["-y", "-i", videoPath, "-an", "-vf", "format=yuv420p", "-c:v", "libx264", "-profile:v", "main", "-level", "4.0", "-crf", "23", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-color_range", "tv", "-movflags", "+faststart", packed], { stdio: "ignore" });
    room(Math.ceil(duration(packed) / 5) * 20 * CREDIT_USD);
  }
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
    const created = await vidu("POST", "/ent/v2/lip-sync", { video_url: videoUrl, audio_url: audioUrl });
    if (!created.ok || typeof created.json.task_id !== "string") {
      const message = typeof created.json.message === "string" ? created.json.message : `HTTP ${created.status}`;
      writeFileSync(ledgerFile, JSON.stringify({ state: "failed", error: message, at: new Date().toISOString() }, null, 2));
      throw new Error(message);
    }
    taskId = created.json.task_id;
    credits = typeof created.json.credits === "number" ? created.json.credits : null;
    writeFileSync(ledgerFile, JSON.stringify({ state: "created", taskId, credits, video: job.video, audio: job.audio, seconds, at: new Date().toISOString() }, null, 2));
    if (credits != null) remember(`${id}-lipsync`, Number((credits * CREDIT_USD).toFixed(4)));
  }
  const started = Date.now();
  let state = "created";
  let url: string | null = null;
  while (Date.now() - started < 300000) {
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

async function main() {
  loadEnv(".env", false);
  loadEnv(".env.local", true);
  const [command, id] = process.argv.slice(2);
  if (command === "music") return music();
  if (command === "plate") return plate();
  if (command === "motion") return motion(id ?? "");
  if (command === "lipsync") return lipsync(id ?? "");
  throw new Error("command");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "4f13 failed");
  process.exit(1);
});
