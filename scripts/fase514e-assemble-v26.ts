/**
 * Local remount of O DENNENBOOM version 26.
 * Reuses V25 timing, music B, voices and approved remaining shots.
 * Does not generate new provider media.
 */

import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { copyFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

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
process.env.STUDIO_PAID_LIVE_MOTION = "0";
process.env.STUDIO_PAID_PHASE_A = "0";
process.env.STUDIO_PAID_LIVE_GENERATION = "0";

import { prisma } from "../src/lib/prisma";
import { assembleLiveMontage, readLiveProductionState } from "../src/server/studio/live-montage-job";

const PROJECT_ID = "cmxuxj6n50001dhoi31whf53v";
const OUT = "/tmp/fase514e/v26";
const LEDGER = "/tmp/fase514d/gen/ledger.json";
const V24_LEDGER = "/tmp/fase514/gen/ledger.json";
const MUSIC_B = "/Users/sergioarrias/HomeCheffProjects/homecheff video ai/.local-media/fase512/music-b.mp3";
const SERGIO_SECONDS = 38 / 24;
const BAG_HOLD_SECONDS = 12 / 24;
const LEAVE_SECONDS = 41 / 24;
const OLIEBOLLEN_SECONDS = 1.6;

type Ledger = { rows: Array<{ id: string; url?: string; status: string }> };

function ledgerUrl(ledger: Ledger, id: string): string {
  const row = ledger.rows.find((item) => item.id === id);
  if (!row?.url || (row.status !== "ok" && row.status !== "rejected")) throw new Error(`LEDGER_MISSING_${id}`);
  if (row.status === "rejected") throw new Error(`LEDGER_REJECTED_${id}`);
  return row.url;
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  if (!existsSync("/tmp/fase514e/v26/oliebollen-grimace-cut.mp4")) throw new Error("GRIMACE_CUT_MISSING");
  if (!existsSync("/tmp/fase514e/v26/stall-praxis-v26.mp4")) throw new Error("PRAXIS_REPAIR_MISSING");
  if (!existsSync("/tmp/fase514e/v26/pose-extend.mp4")) throw new Error("POSE_EXTEND_MISSING");
  if (!existsSync(MUSIC_B)) throw new Error("MUSIC_B_MISSING");
  const ledger = JSON.parse(readFileSync(LEDGER, "utf8")) as Ledger;
  const v24Ledger = JSON.parse(readFileSync(V24_LEDGER, "utf8")) as Ledger;
  const project = await prisma.animationProject.findFirst({
    where: { id: PROJECT_ID },
    select: { studioHandoffJson: true },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  if (!state) throw new Error("LIVE_STATE_MISSING");
  if (state.previewVersion !== 25) throw new Error(`UNEXPECTED_PREVIEW_${state.previewVersion}`);
  if (state.music?.title !== "Caribbean Christmas") throw new Error("MUSIC_B_NOT_LOCKED");
  state.musicIntent = "KEEP_EXISTING_MUSIC";
  state.standaloneMusicUrl = MUSIC_B;
  if (state.music) state.music = { ...state.music, previewUrl: MUSIC_B };

  const replacements: Record<string, { plate?: string; motion?: string; lipsync?: string }> = {
    "ep3-oliebollen": {
      plate: ledgerUrl(ledger, "plate:ep3-oliebollen-closed"),
      motion: ledgerUrl(ledger, "motion:ep3-oliebollen-closed"),
      lipsync: "/tmp/fase514e/v26/oliebollen-grimace-cut.mp4",
    },
    "ep3-rasta": {
      plate: ledgerUrl(ledger, "plate:ep3-rasta-closed"),
      motion: ledgerUrl(ledger, "motion:ep3-rasta-closed"),
      lipsync: ledgerUrl(ledger, "lipsync:ep3-rasta-retry"),
    },
    "ep3-count": {
      plate: ledgerUrl(v24Ledger, "plate:ep3-count"),
      motion: ledgerUrl(v24Ledger, "motion:ep3-count"),
      lipsync: ledgerUrl(v24Ledger, "lipsync:ep3-count"),
    },
    "ep3-plant": {
      lipsync: ledgerUrl(ledger, "lipsync:ep3-plant"),
      motion: ledgerUrl(v24Ledger, "motion:ep3-plant"),
    },
    "ep3-flashback-demy": {
      plate: ledgerUrl(ledger, "plate:ep3-flashback-demy"),
      motion: ledgerUrl(ledger, "motion:ep3-flashback-demy"),
    },
    "ep3-flashback-stall": {
      motion: "/tmp/fase514e/v26/stall-praxis-v26.mp4",
    },
    "ep3-final-pose": {
      motion: "/tmp/fase514e/v26/pose-extend.mp4",
    },
  };

  for (const shot of state.shots) {
    const next = replacements[shot.id];
    if (next) {
      if (next.plate) shot.plateUrl = next.plate;
      if (next.motion) shot.motionUrl = next.motion;
      if (next.lipsync) shot.lipsyncUrl = next.lipsync;
    }
    if (shot.id === "ep3-count") shot.characters = ["DESIGNER", "Rasta"];
    if (shot.id === "ep3-oliebollen") shot.seconds = OLIEBOLLEN_SECONDS;
    if (shot.id === "ep3-sergio") shot.seconds = SERGIO_SECONDS;
    if (shot.id === "ep3-flashback-bag-hold") shot.seconds = BAG_HOLD_SECONDS;
    if (shot.id === "ep3-flashback-leave") shot.seconds = LEAVE_SECONDS;
  }

  const dir = await mkdtemp(path.join(tmpdir(), "fase514e-v26-"));
  const files = await assembleLiveMontage(state, dir, "final", { preserveExactSeconds: true });
  await copyFile(files.full, path.join(OUT, "full.mp4"));
  await copyFile(files.branded, path.join(OUT, "branded.mp4"));
  await copyFile(files.standalone, path.join(OUT, "standalone.mp4"));
  await copyFile(files.master, path.join(OUT, "master.mp4"));
  await copyFile(files.dialogueStem, path.join(OUT, "dialogue-stem.m4a"));
  await copyFile(files.commercialStem, path.join(OUT, "commercial-stem.m4a"));
  await copyFile(files.sfxStem, path.join(OUT, "sfx-stem.m4a"));
  console.log(JSON.stringify({
    dir,
    durationSeconds: files.durationSeconds,
    full: path.join(OUT, "full.mp4"),
    standalone: path.join(OUT, "standalone.mp4"),
    master: path.join(OUT, "master.mp4"),
  }, null, 2));
}

void main().finally(() => prisma.$disconnect());
