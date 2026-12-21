/**
 * Read-only cost inventory for FASE 5.15E. No provider generation.
 */

import { existsSync, readFileSync } from "node:fs";

function loadEnvFile(file: string) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile(".env");
loadEnvFile(".env.local");

import { prisma } from "../src/lib/prisma";
import { DUTCH_COMEDY_LINES } from "../src/lib/studio-generative-chat";
import { SHORT_LAMP_SCRIPT } from "../src/lib/studio-2-lamp-episode";
import { ELEVENLABS_MULTILINGUAL_V2_PER_CHAR_USD } from "../src/lib/studio-cost-estimates";
import { viduLipsyncQuote } from "../src/lib/studio-2-vidu-quote";
import { getCentralHcWallet, isHcCentralAdapterReady } from "../src/server/studio-account/hc-central-adapter";
import { getViduCreditBalance } from "../src/server/video-providers/vidu-credits";

function chars(text: string): number {
  return text.length;
}

async function main() {
  const ep3 = await prisma.animationProject.findUnique({
    where: { id: "cmxuxj6n50001dhoi31whf53v" },
    select: { studioHandoffJson: true },
  });
  const handoff = ep3?.studioHandoffJson as { shots?: Array<{ id: string; speaker: string | null; speech: string | null; seconds: number; lipsync: boolean }> } | null;
  const ep3Rasta = (handoff?.shots ?? []).filter((shot) => shot.speaker === "Rasta" && shot.speech);

  const ep1 = DUTCH_COMEDY_LINES.filter((line) => line.speaker === "Rasta").map((line) => ({
    id: line.id,
    text: line.text,
    chars: chars(line.text),
    lipsync: true,
    seconds: 3,
  }));
  const ep2 = SHORT_LAMP_SCRIPT.filter((line) => line.speaker === "Rasta").map((line, index) => ({
    id: `ep2-${index + 1}`,
    text: line.text,
    chars: chars(line.text),
    lipsync: index < 3,
    seconds: 3,
  }));
  const ep3Lines = ep3Rasta.map((shot) => ({
    id: shot.id,
    text: shot.speech ?? "",
    chars: chars(shot.speech ?? ""),
    lipsync: shot.lipsync,
    seconds: shot.seconds,
  }));

  const trial = [
    { text: "M’n kerstballen, man.", chars: chars("M’n kerstballen, man.") },
    { text: "Gisteren hingen er nog twintig.", chars: chars("Gisteren hingen er nog twintig.") },
  ];

  const all = [...ep1, ...ep2, ...ep3Lines];
  const totalChars = all.reduce((sum, line) => sum + line.chars, 0);
  const trialChars = trial.reduce((sum, line) => sum + line.chars, 0);
  const tts = (count: number) => Math.round(count * ELEVENLABS_MULTILINGUAL_V2_PER_CHAR_USD * 1_000_000) / 1_000_000;
  const lipsyncShots = all.filter((line) => line.lipsync);
  const lipsync = lipsyncShots.map((line) => ({ id: line.id, ...viduLipsyncQuote(Math.max(1, line.seconds)) }));
  const lipsyncUsd = Math.round(lipsync.reduce((sum, row) => sum + row.usd, 0) * 10000) / 10000;
  const lipsyncCredits = lipsync.reduce((sum, row) => sum + row.credits, 0);

  const steve = await prisma.user.findUnique({
    where: { email: "steve@homecheff.eu" },
    select: { id: true, centralUserId: true },
  });
  let central: unknown = { ready: isHcCentralAdapterReady(), wallet: null };
  if (steve?.centralUserId && isHcCentralAdapterReady()) {
    try {
      central = { ready: true, wallet: await getCentralHcWallet(steve.centralUserId) };
    } catch (error) {
      central = { ready: true, error: error instanceof Error ? error.message : "central_wallet_error" };
    }
  }

  let vidu: unknown = null;
  try {
    vidu = await getViduCreditBalance({ bypassCache: true });
  } catch (error) {
    vidu = { error: error instanceof Error ? error.message : "vidu_balance_error" };
  }

  console.log(JSON.stringify({
    trial,
    trialChars,
    trialTtsUsd: tts(trialChars),
    episodes: { ep1, ep2, ep3: ep3Lines },
    totals: {
      lines: all.length,
      chars: totalChars,
      ttsUsd: tts(totalChars),
      lipsyncShots: lipsyncShots.length,
      lipsyncCredits,
      lipsyncUsd,
      expectedUsd: Math.round((tts(totalChars) + lipsyncUsd) * 10000) / 10000,
      repairReserveUsd: Math.round((tts(totalChars) + lipsyncUsd) * 0.5 * 10000) / 10000,
    },
    steveStudioWalletNote: "StudioWallet for Steve was 0 in the earlier inventory.",
    central,
    vidu,
  }, null, 2));
}

void main().finally(() => prisma.$disconnect());
