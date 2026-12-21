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
import { readLiveProductionState } from "../src/server/studio/live-montage-job";

async function main() {
  const project = await prisma.animationProject.findFirst({
    where: { id: "cmxuxj6n50001dhoi31whf53v" },
    select: {
      studioHandoffJson: true,
      renderVersions: { select: { renderVersionNumber: true, isDefault: true }, orderBy: { renderVersionNumber: "asc" } },
    },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  console.log(JSON.stringify({
    previewVersion: state?.previewVersion,
    music: state?.music?.title,
    standaloneMusicUrl: state?.standaloneMusicUrl,
    versions: project?.renderVersions,
    shots: state?.shots.map((shot) => ({
      id: shot.id,
      seconds: shot.seconds,
      speaker: shot.speaker,
      speech: shot.speech,
      speechSeconds: shot.speechSeconds,
      lipsyncUrl: shot.lipsyncUrl ?? null,
      motionUrl: shot.motionUrl ?? null,
      speechUrl: shot.speechUrl ?? null,
    })),
  }, null, 2));
}

void main().finally(() => prisma.$disconnect());
