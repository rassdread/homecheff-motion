import { prisma } from "../src/lib/prisma";
import { readLiveProductionState } from "../src/server/studio/live-montage-job";
import { signReviewToken } from "../src/server/studio/live-notification-store";

async function main() {
  const project = await prisma.animationProject.findFirst({
    where: { id: "cmxuxj6n50001dhoi31whf53v" },
    select: { studioHandoffJson: true },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  const token = signReviewToken({
    ownerId: "cmsnergcy0000ih04f3fl6ljp",
    projectId: "cmxuxj6n50001dhoi31whf53v",
    stage: "preproduction",
    version: state?.previewVersion ?? 9,
  });
  console.log(JSON.stringify({
    previewVersion: state?.previewVersion,
    status: state?.status,
    internalQcPassed: state?.internalQcPassed,
    qcNeedsReview: state?.qcNeedsReview,
    durationSeconds: state?.durationSeconds,
    fullUrl: state?.fullUrl,
    masterUrl: state?.masterUrl,
    audioMasterUrl: state?.audioMasterUrl,
    commercialStemUrl: state?.commercialStemUrl,
    sfxStemUrl: state?.sfxStemUrl,
    dialogueStemUrl: state?.dialogueStemUrl,
    srtUrl: state?.srtUrl,
    subtitledUrl: state?.subtitledUrl,
    standaloneMusicUrl: state?.standaloneMusicUrl,
    shots: (state?.shots ?? []).map((shot) => ({ id: shot.id, seconds: shot.seconds, plateUrl: shot.plateUrl, speech: shot.speech, subtitle: shot.subtitle, speaker: shot.speaker })),
    reviewToken: token,
  }, null, 2));
  await prisma.$disconnect();
}

void main();
