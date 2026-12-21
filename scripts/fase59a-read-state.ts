import { prisma } from "../src/lib/prisma";
import { readLiveProductionState } from "../src/server/studio/live-montage-job";

async function main() {
  const project = await prisma.animationProject.findFirst({
    where: { id: "cmxuxj6n50001dhoi31whf53v" },
    select: { studioHandoffJson: true, status: true },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  console.log(JSON.stringify({
    status: state?.status,
    previewVersion: state?.previewVersion,
    internalQcPassed: state?.internalQcPassed,
    qcNeedsReview: state?.qcNeedsReview,
    standaloneMusicUrl: state?.standaloneMusicUrl ?? null,
    music: state?.music ?? null,
    sfx: (state?.sfxCues ?? []).map((c) => ({ id: c.id, url: Boolean(c.url), shotId: c.shotId })),
    shots: (state?.shots ?? []).map((s) => ({ id: s.id, seconds: s.seconds, speaker: s.speaker, speech: s.speech, speechUrl: Boolean(s.speechUrl), lipsync: s.lipsync })),
    fullUrl: state?.fullUrl ?? null,
    durationSeconds: state?.durationSeconds ?? null,
  }, null, 2));
  await prisma.$disconnect();
}

void main();
