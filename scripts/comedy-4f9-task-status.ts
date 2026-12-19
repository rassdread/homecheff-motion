import { existsSync, readFileSync } from "node:fs";

function loadEnv(file: string, override: boolean) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match) continue;
    if (!override && process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^"|"$/g, "");
  }
}

function scrub(value: unknown): unknown {
  if (typeof value === "string") return value.startsWith("http") ? "[url]" : value.slice(0, 180);
  if (Array.isArray(value)) return value.map(scrub);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, scrub(item)]));
  }
  return value;
}

async function main() {
  loadEnv(".env", false);
  loadEnv(".env.local", true);
  const taskId = process.argv[2] ?? "";
  const key = process.env.VIDU_API_KEY?.trim();
  if (!key || !taskId) throw new Error("task");
  const base = (process.env.VIDU_BASE_URL || "https://api.vidu.com").replace(/\/$/, "");
  const response = await fetch(`${base}/ent/v2/tasks/${encodeURIComponent(taskId)}/creations`, {
    headers: { Authorization: `Token ${key}` },
  });
  const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  console.log(JSON.stringify({ http: response.status, body: scrub(json) }));
}

void main();
