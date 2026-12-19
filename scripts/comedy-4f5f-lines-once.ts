/**
 * Three spoken takes of one line. Skips a take whose file already exists.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { settingsForModel } from "@/lib/elevenlabs-voice";

const OUT = "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/sergio-nl-voice";
const VOICE_ID = "1c1Hg7vr1SSa6iuEnDTU";
const LINE = "Ik maak die regels niet, man.";

const TAKES = [
  {
    id: "a",
    file: "sergio-line-a-droog.mp3",
    text: LINE,
    stability: 0.85,
    similarity: 0.9,
    note: "dry, stable, exact words, no direction tag",
  },
  {
    id: "b",
    file: "sergio-line-b-geamuseerd.mp3",
    text: LINE,
    stability: 0.5,
    similarity: 0.85,
    note: "more variation, exact words, no direction tag",
  },
  {
    id: "c",
    file: "sergio-line-c-sarcastisch.mp3",
    text: `[sarcastic] ${LINE}`,
    stability: 0.2,
    similarity: 0.8,
    note: "v3 audio tag is a delivery instruction, not a word in the line",
  },
] as const;

function loadEnv(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index < 1) continue;
    const key = trimmed.slice(0, index);
    if (process.env[key]) continue;
    process.env[key] = trimmed.slice(index + 1).replace(/^"|"$/g, "");
  }
}

async function main() {
  loadEnv("/Users/sergioarrias/HomeCheffProjects/homecheff video ai/.env");
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) throw new Error("ELEVENLABS_API_KEY is not configured.");
  mkdirSync(OUT, { recursive: true });
  const results = [];
  for (const take of TAKES) {
    const path = `${OUT}/${take.file}`;
    if (existsSync(path) && readFileSync(path).length > 1000) {
      results.push({ id: take.id, skipped: true, bytes: readFileSync(path).length });
      continue;
    }
    const planned = settingsForModel("eleven_v3", {
      id: "warm_narrator",
      stability: take.stability,
      similarity: take.similarity,
      style: 0,
      speed: 1,
    });
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`, {
      method: "POST",
      headers: {
        "xi-api-key": key,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text: take.text,
        model_id: "eleven_v3",
        language_code: "nl",
        voice_settings: planned.settings,
      }),
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`take ${take.id} failed ${response.status} ${detail.slice(0, 240)}`);
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    writeFileSync(path, bytes);
    const headerNames = ["x-character-count", "character-cost", "request-id", "history-item-id"];
    const headers: Record<string, string> = {};
    response.headers.forEach((value, name) => {
      if (headerNames.some((item) => name.toLowerCase().includes(item)) || name.toLowerCase().includes("character")) {
        headers[name] = value;
      }
    });
    results.push({
      id: take.id,
      skipped: false,
      bytes: bytes.length,
      stabilitySent: planned.settings.stability,
      similaritySent: planned.settings.similarity,
      stabilityQuantized: planned.stabilityQuantized,
      sentFields: planned.sent,
      headers,
    });
  }
  writeFileSync(`${OUT}/sergio-line-takes.json`, JSON.stringify({ model: "eleven_v3", language: "nl", line: LINE, results }, null, 2));
  console.log(JSON.stringify(results));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message.slice(0, 500) : "tts failed");
  process.exit(1);
});
