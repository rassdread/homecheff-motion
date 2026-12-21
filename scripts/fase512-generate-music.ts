/**
 * Paid FASE 5.12 music generation.
 * Owner released MAX_MUSIC_GENERATION_USD = 0.50 for exactly three tracks.
 * A timeout is not permission to retry.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { generateElevenLabsMusic } from "../src/lib/elevenlabs-music-sfx";
import { CHRISTMAS_REGGAE_VARIANTS } from "../src/lib/studio-christmas-reggae-variants";
import {
  estimatedMusicUsd,
  fase511MusicAllows,
  readFase511MusicLedger,
  writeFase511MusicLedger,
  type Fase511MusicLedgerRow,
} from "../src/lib/studio-fase511-music-budget";
import { ELEVENLABS_MUSIC_USD_PER_MINUTE } from "../src/lib/elevenlabs-audio-pricing";

function loadEnvFile(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  const outDir = path.join(process.cwd(), ".local-media", "fase512");
  mkdirSync(outDir, { recursive: true });
  const rows = readFase511MusicLedger();
  const results: Array<Record<string, unknown>> = [];

  for (const variant of CHRISTMAS_REGGAE_VARIANTS) {
    const file = path.join(outDir, `music-${variant.id.toLowerCase()}.mp3`);
    const already = rows.find((row) => row.variantId === variant.id && row.result === "ok");
    if (already && existsSync(file)) {
      results.push({ id: variant.id, status: "reused", file, estimatedUsd: already.estimatedUsd });
      continue;
    }
    const nextUsd = estimatedMusicUsd(variant.durationSeconds);
    const gate = fase511MusicAllows({
      rows,
      nextUsd,
      released: true,
      currentPricePerMinute: ELEVENLABS_MUSIC_USD_PER_MINUTE,
    });
    if (!gate.allowed) {
      throw new Error(`MUSIC_BUDGET_BLOCKED:${gate.reason}`);
    }
    const reserved: Fase511MusicLedgerRow = {
      purpose: `fase512-${variant.id}`,
      variantId: variant.id,
      estimatedUsd: nextUsd,
      reservedUsd: nextUsd,
      measuredUsd: null,
      actualUsd: null,
      result: "reserved",
      at: new Date().toISOString(),
    };
    rows.push(reserved);
    writeFase511MusicLedger(rows);
    try {
      const generated = await generateElevenLabsMusic({
        prompt: variant.prompt,
        durationSeconds: variant.durationSeconds,
        instrumental: true,
      });
      if (generated.provider !== "elevenlabs_music") {
        throw new Error("MOCK_MUSIC_REJECTED");
      }
      writeFileSync(file, generated.audioBuffer);
      reserved.result = "ok";
      reserved.reservedUsd = 0;
      reserved.measuredUsd = nextUsd;
      reserved.actualUsd = null;
      writeFase511MusicLedger(rows);
      results.push({
        id: variant.id,
        status: "generated",
        file,
        bytes: generated.audioBuffer.length,
        estimatedUsd: nextUsd,
        actualUsd: null,
        provider: generated.provider,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      reserved.result = /timeout|Timeout|ETIMEDOUT|aborted/i.test(message) ? "timeout" : "failed";
      reserved.reservedUsd = 0;
      writeFase511MusicLedger(rows);
      throw error;
    }
  }

  writeFileSync(path.join(outDir, "generation-result.json"), JSON.stringify({
    pricePerMinuteUsd: ELEVENLABS_MUSIC_USD_PER_MINUTE,
    results,
    ledger: rows,
  }, null, 2));
  console.log(JSON.stringify({ status: "GENERATED", results }, null, 2));
}

void main();
