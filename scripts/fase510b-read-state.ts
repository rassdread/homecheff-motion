import { prisma } from "../src/lib/prisma";
import { readLiveProductionState } from "../src/server/studio/live-montage-job";

async function main() {
  const project = await prisma.animationProject.findFirst({
    where: { id: "cmxuxj6n50001dhoi31whf53v" },
    select: { studioHandoffJson: true, status: true },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  const sergio = state?.shots.find((shot) => shot.id === "ep3-sergio" || shot.speaker === "Sergio");
  console.log(JSON.stringify({
    status: state?.status,
    previewVersion: state?.previewVersion,
    durationSeconds: state?.durationSeconds ?? null,
    fullUrl: state?.fullUrl ?? null,
    standaloneMusicUrl: state?.standaloneMusicUrl ?? null,
    sergio: sergio ? { id: sergio.id, speech: sergio.speech, speechUrl: sergio.speechUrl ?? null, speechSeconds: sergio.speechSeconds ?? null } : null,
    shots: (state?.shots ?? []).map((shot) => ({ id: shot.id, seconds: shot.seconds, speaker: shot.speaker, speech: shot.speech, speechUrl: shot.speechUrl ?? null })),
  }, null, 2));
  await prisma.$disconnect();
}

void main();
