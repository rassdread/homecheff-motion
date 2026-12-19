/**
 * One Instant Voice Clone. Refuses to run again once a voice id is stored.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { cloneElevenLabsVoice } from "@/lib/elevenlabs-voice-clone";

const RECORD = "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/sergio-nl-voice/sergio-nl-clone.json";
const SAMPLE = "/Users/sergioarrias/HomeCheffProjects/comedy-acceptance-private/sergio-nl-voice/sergio-nl-training.mp3";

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
  if (existsSync(RECORD)) {
    const existing = JSON.parse(readFileSync(RECORD, "utf8")) as { providerVoiceId?: string };
    if (existing.providerVoiceId) {
      console.log(JSON.stringify({ skipped: true, providerVoiceId: existing.providerVoiceId }));
      return;
    }
  }
  loadEnv("/Users/sergioarrias/HomeCheffProjects/homecheff video ai/.env");
  const sampleBuffer = readFileSync(SAMPLE);
  const createdAt = new Date().toISOString();
  const result = await cloneElevenLabsVoice({
    name: "Sergio – Nederlands",
    description: "Natuurlijke Nederlandse mannenstem met een eigen herkenbaar accent, informele uitspraak, natuurlijke dynamiek en droge humor.",
    sampleBuffer,
    sampleFileName: "sergio-nl-training.mp3",
    sampleContentType: "audio/mpeg",
    languageCode: "nl",
  });
  const record = {
    provider: "elevenlabs",
    technique: "instant_voice_clone",
    providerVoiceId: result.providerVoiceId,
    voiceProfileRef: result.voiceProfileRef,
    name: "Sergio – Nederlands",
    language: "nl",
    characterId: "cmxgsibbu005vkw08f072si5j",
    characterName: "Sergio",
    consent: "owner Sergio, 2026-12-17, one instant clone of his own Dutch recording",
    createdAt,
    requiresVerification: result.requiresVerification,
    sampleFile: "sergio-nl-training.mp3",
    sampleSource: "level-adjusted decode of the preserved original, encoded at 128 kbps for upload",
    originalFile: "sergio-nl-original.ogg",
    noiseRemoval: false,
    sharedPublicly: false,
  };
  writeFileSync(RECORD, JSON.stringify(record, null, 2));
  console.log(JSON.stringify({
    skipped: false,
    providerVoiceId: result.providerVoiceId,
    voiceProfileRef: result.voiceProfileRef,
    requiresVerification: result.requiresVerification,
  }));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "clone failed";
  console.error(message.slice(0, 500));
  process.exit(1);
});
