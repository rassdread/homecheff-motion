import { readFileSync } from "node:fs";
import { prisma } from "../src/lib/prisma";
import { readLiveProductionState } from "../src/server/studio/live-montage-job";

function loadEnvFile(file: string) {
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

async function main() {
  loadEnvFile(".env");
  const project = await prisma.animationProject.findFirst({
    where: { id: "cmxuxj6n50001dhoi31whf53v" },
    select: {
      id: true,
      title: true,
      ownerId: true,
      status: true,
      studioHandoffJson: true,
      renderVersions: { select: { renderVersionNumber: true, settingsSnapshot: true }, orderBy: { renderVersionNumber: "asc" } },
    },
  });
  if (!project) throw new Error("PROJECT_MISSING");
  const state = readLiveProductionState(project.studioHandoffJson);
  console.log(JSON.stringify({
    versions: project.renderVersions.map((row) => row.renderVersionNumber),
    status: state?.status,
    previewVersion: state?.previewVersion,
    durationSeconds: state?.durationSeconds,
    standaloneMusicUrl: state?.standaloneMusicUrl,
    fullUrl: state?.fullUrl,
    audioMasterUrl: state?.audioMasterUrl,
    firstApproval: state?.firstApproval ?? null,
    music: state?.music,
    shots: state?.shots.map((shot) => ({ id: shot.id, seconds: shot.seconds, plate: shot.plateUrl, speech: Boolean(shot.speechUrl) })),
    sfx: state?.sfxCues?.map((cue) => ({ id: cue.id, url: Boolean(cue.url), volume: cue.volume })),
    providers: state?.providers?.map((row) => ({ purpose: row.purpose, estimatedUsd: row.estimatedUsd, actualUsd: row.actualUsd, reused: row.reused })),
  }, null, 2));
}

void main().finally(() => prisma.$disconnect());
