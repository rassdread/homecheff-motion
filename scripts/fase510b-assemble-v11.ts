/**
 * Unpaid v11 remount. Keeps v10. Uses corrected plates and the new Emma line.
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

import path from "node:path";
import { prisma } from "../src/lib/prisma";
import { readLiveProductionState, saveLiveProductionState, finishLiveMontage } from "../src/server/studio/live-montage-job";
import { episode3EventCues } from "../src/lib/studio-event-sfx";
import {
  EPISODE_3_V11_COMMERCIAL_VO,
  EPISODE_3_V11_SERGIO_SUBTITLE,
  EPISODE_3_V11_SHOTS,
  episode3V11UsesRejectedAsset,
} from "../src/lib/studio-episode-3-v11-concept";

const PROJECT_ID = "cmxuxj6n50001dhoi31whf53v";
const OWNER_ID = "cmsnergcy0000ih04f3fl6ljp";
const V9 = path.join(process.cwd(), ".local-media", "v9", PROJECT_ID);
const V11 = path.join(process.cwd(), ".local-media", "fase510b", PROJECT_ID);

function plateUrl(id: string): string {
  const local = path.join(V11, `${id}.json`);
  const fallback = path.join(V9, `${id}.json`);
  const meta = existsSync(local) ? local : fallback;
  if (!existsSync(meta)) throw new Error(`PLATE_MISSING_${id}`);
  return (JSON.parse(readFileSync(meta, "utf8")) as { url: string }).url;
}

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  if (episode3V11UsesRejectedAsset(EPISODE_3_V11_SHOTS.map((shot) => shot.plateId))) throw new Error("REJECTED_ASSET_REUSED");
  const project = await prisma.animationProject.findFirst({
    where: { id: PROJECT_ID, ownerId: OWNER_ID },
    select: { studioHandoffJson: true },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  if (!state) throw new Error("LIVE_STATE_MISSING");
  const byId = new Map(state.shots.map((shot) => [shot.id, shot]));
  const voice = JSON.parse(readFileSync(path.join(V11, "emma-commercial-v11.json"), "utf8")) as { url: string };
  const punch = existsSync(path.join(V11, "sergio-punchline-ab.json"))
    ? JSON.parse(readFileSync(path.join(V11, "sergio-punchline-ab.json"), "utf8")) as { b: string; improvedSeconds: number }
    : null;
  const emmaSeconds = 9.28;
  const shots = EPISODE_3_V11_SHOTS.map((plan) => {
    const source = plan.speechFrom && plan.speechFrom !== "commercial" ? byId.get(plan.speechFrom) : byId.get(plan.id);
    const commercial = plan.speechFrom === "commercial";
    const sergio = plan.id === "ep3-sergio";
    return {
      id: plan.id,
      seconds: plan.seconds,
      speaker: commercial ? "Emma" : source?.speaker ?? null,
      speech: commercial ? EPISODE_3_V11_COMMERCIAL_VO : source?.speech ?? null,
      subtitle: plan.subtitle ?? (commercial ? EPISODE_3_V11_COMMERCIAL_VO : sergio ? EPISODE_3_V11_SERGIO_SUBTITLE : source?.subtitle ?? null),
      speechSeconds: commercial ? emmaSeconds : sergio && punch ? punch.improvedSeconds : source?.speechSeconds ?? null,
      lipsync: false,
      offScreen: commercial || !source?.speaker,
      prompt: plan.id,
      characters: source?.characters ?? [],
      plateUrl: plateUrl(plan.plateId),
      speechUrl: commercial ? voice.url : sergio && punch ? punch.b : source?.speechUrl ?? null,
    };
  });
  if (shots.some((shot) => /handover|cartoon/i.test(shot.plateUrl))) throw new Error("REJECTED_HANDOVER_URL");
  const cues = episode3EventCues().map((cue) => {
    const previous = state.sfxCues?.find((item) => item.id === cue.id);
    const previousUrl = previous?.url && (/^https?:\/\//.test(previous.url) || existsSync(previous.url)) ? previous.url : cue.url;
    if (cue.id === "ep3-whoosh-out") return { ...cue, ...(previous ?? {}), url: previousUrl, volume: 0.78, shotId: "ep3-flashback-transition" };
    if (cue.id === "ep3-whoosh-back") return { ...cue, ...(previous ?? {}), url: previousUrl, shotId: "ep3-return-living-room" };
    return { ...cue, url: previousUrl };
  });
  cues.push({
    id: "ep3-rewind",
    kind: "scene_change",
    shotId: "ep3-flashback-transition",
    label: "Kort terugspoelgeluid",
    family: "whoosh",
    pitch: "high",
    afterSpeech: false,
    offsetSeconds: 0,
    durationSeconds: 0.45,
    volume: 0.92,
  });
  await saveLiveProductionState(PROJECT_ID, {
    ...state,
    shots,
    sfxCues: cues,
    standaloneMusicUrl: "https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/v9-standalone-music.mp3",
    audioLayers: {
      ...(state.audioLayers ?? {}),
      standaloneMusicVolume: 0.26,
      sfxVolume: Math.max(state.audioLayers?.sfxVolume ?? 1, 1),
    },
    previewVersion: 10,
    status: "generating",
  });
  const done = await finishLiveMontage({
    userId: OWNER_ID,
    projectId: PROJECT_ID,
    previewKind: "storyboard",
    force: true,
    forceNewVersion: true,
    versionNote: "Voorproductie versie 11: locatiemaster, realistische Demy, nieuwe commercial, geen handschoenen",
  });
  console.log(JSON.stringify({
    status: done.status,
    previewVersion: done.previewVersion,
    fullUrl: done.fullUrl,
    audioMasterUrl: done.audioMasterUrl,
    durationSeconds: done.durationSeconds,
  }, null, 2));
}

void main().finally(() => prisma.$disconnect());
