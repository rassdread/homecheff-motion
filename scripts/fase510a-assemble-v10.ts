/**
 * Unpaid v10 remount for O DENNENBOOM.
 * Uses existing plates and voices. Does not call paid providers.
 * The rejected handover plate is never reused.
 */

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/prisma";
import { readLiveProductionState, saveLiveProductionState, finishLiveMontage } from "../src/server/studio/live-montage-job";
import { episode3EventCues } from "../src/lib/studio-event-sfx";
import {
  EPISODE_3_V10_COMMERCIAL_VO,
  EPISODE_3_V10_SHOTS,
  episode3V10UsesRejectedHandover,
} from "../src/lib/studio-episode-3-v10-concept";

const PROJECT_ID = "cmxuxj6n50001dhoi31whf53v";
const OWNER_ID = "cmsnergcy0000ih04f3fl6ljp";
const ROOT = path.join(process.cwd(), ".local-media", "v9", PROJECT_ID);

function plateUrl(id: string): string {
  const meta = path.join(ROOT, `${id}.json`);
  if (!existsSync(meta)) throw new Error(`PLATE_MISSING_${id}`);
  return (JSON.parse(readFileSync(meta, "utf8")) as { url: string }).url;
}

async function main() {
  if (episode3V10UsesRejectedHandover(EPISODE_3_V10_SHOTS.map((shot) => shot.plateId))) {
    throw new Error("REJECTED_HANDOVER_REUSED");
  }
  const project = await prisma.animationProject.findFirst({
    where: { id: PROJECT_ID, ownerId: OWNER_ID },
    select: { studioHandoffJson: true },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  if (!state) throw new Error("LIVE_STATE_MISSING");
  const byId = new Map(state.shots.map((shot) => [shot.id, shot]));
  const voice = JSON.parse(readFileSync(path.join(ROOT, "emma-demy-commercial.json"), "utf8")) as { url: string };
  const shots = EPISODE_3_V10_SHOTS.map((plan) => {
    const source = plan.speechFrom && plan.speechFrom !== "commercial" ? byId.get(plan.speechFrom) : null;
    const commercial = plan.speechFrom === "commercial";
    return {
      id: plan.id,
      seconds: plan.seconds,
      speaker: commercial ? "Emma" : source?.speaker ?? null,
      speech: commercial ? EPISODE_3_V10_COMMERCIAL_VO : source?.speech ?? null,
      subtitle: plan.subtitle ?? (commercial ? EPISODE_3_V10_COMMERCIAL_VO : source?.subtitle ?? null),
      speechSeconds: commercial ? 5.76 : source?.speechSeconds ?? null,
      lipsync: false,
      offScreen: commercial || !source?.speaker,
      prompt: plan.id,
      characters: source?.characters ?? [],
      plateUrl: plateUrl(plan.plateId),
      speechUrl: commercial ? voice.url : source?.speechUrl ?? null,
    };
  });
  if (shots.some((shot) => shot.plateUrl.includes("handover"))) throw new Error("REJECTED_HANDOVER_URL");
  const cues = episode3EventCues().map((cue) => {
    const previous = state.sfxCues?.find((item) => item.id === cue.id);
    if (cue.id === "ep3-whoosh-out") return { ...cue, ...(previous ?? {}), shotId: "ep3-flashback-transition" };
    if (cue.id === "ep3-whoosh-back") return { ...cue, ...(previous ?? {}), shotId: "ep3-return-living-room" };
    return { ...cue, url: previous?.url ?? cue.url };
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
    volume: 0.4,
  });
  await saveLiveProductionState(PROJECT_ID, {
    ...state,
    shots,
    sfxCues: cues,
    standaloneMusicUrl: "https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/v9-standalone-music.mp3",
    previewVersion: 9,
    status: "generating",
  });
  const done = await finishLiveMontage({
    userId: OWNER_ID,
    projectId: PROJECT_ID,
    previewKind: "storyboard",
    force: true,
    forceNewVersion: true,
    versionNote: "Voorproductie versie 10: kortere montage, commercial tijdens flashback, afgekeurde overdracht verwijderd",
  });
  console.log(JSON.stringify({
    status: done.status,
    previewVersion: done.previewVersion,
    fullUrl: done.fullUrl,
    audioMasterUrl: done.audioMasterUrl,
    durationSeconds: done.durationSeconds,
    shotIds: done.shots.map((shot) => shot.id),
  }, null, 2));
}

void main().finally(() => prisma.$disconnect());
