import { prisma } from "../src/lib/prisma";
import { readLiveProductionState } from "../src/server/studio/live-montage-job";

async function main() {
  const project = await prisma.animationProject.findFirst({
    where: { id: "cmxuxj6n50001dhoi31whf53v" },
    select: {
      status: true,
      studioHandoffJson: true,
      renderVersions: { select: { renderVersionNumber: true, finalVideoUrl: true, versionNote: true, isDefault: true }, orderBy: { renderVersionNumber: "desc" }, take: 3 },
    },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  const notes = await prisma.studioBrandKit.findMany({
    where: { ownerId: "cmsnergcy0000ih04f3fl6ljp", name: { startsWith: "studio-notification" } },
    select: { name: true, kitJson: true },
    take: 5,
  }).catch(() => []);
  console.log(JSON.stringify({
    status: project?.status,
    liveStatus: state?.status,
    internalQcPassed: state?.internalQcPassed ?? null,
    previewVersion: state?.previewVersion ?? null,
    masterUrl: state?.masterUrl ?? null,
    fullUrl: state?.fullUrl ?? null,
    audioUrl: state?.audioUrl ?? null,
    dialogueStemUrl: state?.dialogueStemUrl ?? null,
    musicStemUrl: (state as { musicStemUrl?: string } | null)?.musicStemUrl ?? null,
    sfxStemUrl: state?.sfxStemUrl ?? null,
    commercialStemUrl: state?.commercialStemUrl ?? null,
    standaloneMusicUrl: state?.standaloneMusicUrl ?? null,
    versions: project?.renderVersions,
    shots: state?.shots.map((shot) => ({ id: shot.id, plate: shot.plateUrl ?? null, speech: shot.speechUrl ?? null, speaker: shot.speaker, speechText: shot.speech })),
    providers: state?.providers,
    notificationKits: notes.map((row) => row.name),
  }, null, 2));
  await prisma.$disconnect();
}

void main();
