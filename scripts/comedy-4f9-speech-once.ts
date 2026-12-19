/**
 * One existing-voice reading per missing line.
 * Victor and Donovan Wilson stay as they are. Broer is not rewritten.
 * An existing file is not requested again.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

function loadEnv(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[key]) process.env[key] = value;
  }
}

const root = resolve(import.meta.dirname, "..");
loadEnv(resolve(root, ".env"));
loadEnv(resolve(root, ".env.local"));

const media = resolve(root, "../comedy-acceptance-private");
const dir = resolve(media, "phase4f9/audio");
mkdirSync(dir, { recursive: true });

const lines = [
  { id: "cheff-surprise", voice: "qbcUCuBjo1M1zPB7flaB", text: "Mon dieu! Rasta, niet dát soort planten!" },
  { id: "cheff-produce", voice: "qbcUCuBjo1M1zPB7flaB", text: "Die tomaten, paprika's en pepers mogen er wél op!" },
  { id: "rasta-opening", voice: "GLpuYaUYNnusyOVvP3PM", text: "Kijk brother, alles zelf gekweekt! Helemaal biologisch. Kan dit ook op HomeCheff?" },
  { id: "rasta-grown", voice: "GLpuYaUYNnusyOVvP3PM", text: "Maar brother, het heet toch GROWN?" },
  { id: "rasta-tomatoes", voice: "GLpuYaUYNnusyOVvP3PM", text: "Oké brother… tomaatjes dan!" },
  { id: "rasta-broer", voice: "GLpuYaUYNnusyOVvP3PM", text: "Broer… kan jij niks doen?" },
] as const;

async function main() {
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) throw new Error("ELEVENLABS_API_KEY missing");
  const results = [];
  for (const line of lines) {
    const file = resolve(dir, `${line.id}.mp3`);
    const ledger = resolve(dir, `${line.id}.json`);
    if (existsSync(file) && existsSync(ledger)) {
      results.push({ id: line.id, called: false });
      continue;
    }
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${line.voice}`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({
        text: line.text,
        model_id: "eleven_multilingual_v2",
        language_code: "nl",
        voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.25, use_speaker_boost: true },
      }),
    });
    if (!response.ok) throw new Error(`${line.id} HTTP ${response.status}`);
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
    const characters = Number(response.headers.get("character-cost") ?? line.text.length);
    writeFileSync(ledger, JSON.stringify({ id: line.id, characters, model: "eleven_multilingual_v2", voice: line.voice, text: line.text }, null, 2));
    results.push({ id: line.id, called: true, characters });
  }
  console.log(JSON.stringify(results));
}

void main();
