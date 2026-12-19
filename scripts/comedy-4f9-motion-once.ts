/**
 * One Vidu Q3 Turbo 1080p motion from an approved garden plate.
 * A finished or already started task is never sent again.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/phase4f9";
const CAP_USD = 9;
const CREDIT_USD = 0.005;

const JOBS: Record<string, { plate: string; seconds: number; prompt: string }> = {
  "rasta-opening": {
    plate: "rasta-garden-plate.png",
    seconds: 5,
    prompt: "The same man dances gently among the plants, then looks proudly at what he grew. His hands, head and dreadlocks move. He stays on the lawn. The wooden fence, plants, blue sky and daylight stay unchanged. No zoom, no chef hat, no extra person.",
  },
  "cheff-entrance": {
    plate: "cheff-garden-solo.png",
    seconds: 5,
    prompt: "Locked camera. The same chef takes one small step and turns his head to look left. The plants, fence and ground stay exactly where they are. No zoom, no extra person.",
  },
  "rasta-speak": {
    plate: "rasta-garden-plate.png",
    seconds: 5,
    prompt: "Locked camera. The same man looks toward the right and moves his head and dreadlocks slightly. The plants, fence and ground stay exactly where they are. No zoom, no chef hat, no extra person.",
  },
  "cheff-speak": {
    plate: "cheff-garden-solo.png",
    seconds: 5,
    prompt: "Locked camera. The same chef looks toward the left and moves his head slightly. The plants, fence and ground stay exactly where they are. No zoom and no extra person.",
  },
  "sergio-back": {
    plate: "sergio-back-plate.png",
    seconds: 3,
    prompt: "Locked camera. The same man, seen from behind, shifts his weight. His mouth stays hidden. The plants and fence stay exactly where they are. No zoom and no extra person.",
  },
  "sergio-speak": {
    plate: "sergio-garden-plate.png",
    seconds: 5,
    prompt: "Locked camera. The same real man shifts his head slightly and looks toward the camera. His face, curly hair and dark polo stay the same. The plants and fence stay exactly where they are. No zoom, no sunglasses, no hoodie.",
  },
  "sergio-wink": {
    plate: "sergio-garden-plate.png",
    seconds: 2,
    prompt: "Locked camera. The same real man gives one short smile and a subtle wink toward the camera. The plants and fence stay exactly where they are. No zoom and no extra person.",
  },
  "rasta-dance-4f11": {
    plate: "rasta-garden-plate.png",
    seconds: 6,
    prompt: "The same man dances for the whole clip: rhythmic side steps, weight shifts, springy knees, loose shoulders, moving arms and swinging dreadlocks. He smiles and looks at a plant for a moment. Walking, strolling or nodding is not a dance. He stays on the lawn in the same olive shirt, navy trousers and white sneakers. No chef hat. The fence and daylight stay. No zoom and no extra person.",
  },
  "cheff-entrance-4f11": {
    plate: "cheff-entrance-plate.png",
    seconds: 4,
    prompt: "Locked camera. The same stout chef takes one small step and looks left with his eyes. His broad shoulders, short neck and wide chest stay the same. The plants, fence and ground stay exactly where they are. No zoom and no extra person.",
  },
  "rasta-basket-4f11": {
    plate: "rasta-basket-plate.png",
    seconds: 4,
    prompt: "Locked camera. The same man turns toward the basket, lifts it by the handle with both hands and presents it proudly. The tomatoes, peppers and chilies stay in the basket. His dreadlocks, olive shirt and white sneakers stay the same. The garden stays still. No zoom and no extra person.",
  },
  "group-dance-4f11": {
    plate: "group-plate.png",
    seconds: 5,
    prompt: "Locked camera. The three people dance together on the lawn. The man with dreadlocks on the left starts a loose rhythmic step. The real man in the center smiles and copies it with natural human motion. The stout chef on the right joins too enthusiastically, and his hat stays on. Springy knees, moving shoulders and playful arms. Bodies, hands and feet stay separate. Nobody speaks. The fence and plants stay still. No zoom and no extra person.",
  },
  "cheff-speak-4f11": {
    plate: "cheff-speaking-plate.png",
    seconds: 5,
    prompt: "Locked camera. The same stout chef stays nearly frontal for the whole clip. His eyes look slightly to the left. His head never turns into profile. Both corners of his closed mouth stay visible. His shoulders make one small natural shift. The garden, fence, plants and ground stay exactly where they are. No zoom and no extra person.",
  },
  "group-end": {
    plate: "group-plate.png",
    seconds: 5,
    prompt: "Locked camera. The three people shift their weight. Dreadlocks stay on the left, the real man stays in the center, the chef stays on the right. Nobody speaks. The plants and fence stay exactly where they are. No zoom and no extra person.",
  },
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
  if (!job) throw new Error("motion id");
  const dir = path.join(ROOT, "motion");
  mkdirSync(dir, { recursive: true });
  const ledgerFile = path.join(dir, `${id}.json`);
  const videoFile = path.join(dir, `${id}.mp4`);
  const existing = existsSync(ledgerFile) ? (JSON.parse(readFileSync(ledgerFile, "utf8")) as { state?: string; taskId?: string; credits?: number }) : null;
  if (existing?.state === "success" && existsSync(videoFile)) {
    console.log(JSON.stringify({ id, called: false, state: "success", credits: existing.credits ?? null, spent: Number(spentUsd().toFixed(4)) }));
    return;
  }
  const quote = job.seconds * 13 * CREDIT_USD;
  if (!existing?.taskId && spentUsd() + quote > CAP_USD) throw new Error(`budget stop ${spentUsd().toFixed(4)}`);
  let taskId = existing?.taskId ?? "";
  let credits = typeof existing?.credits === "number" ? existing.credits : null;
  if (!taskId) {
    const bytes = readFileSync(path.join(ROOT, job.plate));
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
  while (Date.now() - started < 240000) {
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

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "motion failed");
  process.exit(1);
});
