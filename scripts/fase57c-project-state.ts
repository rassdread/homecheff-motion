import { prisma } from "../src/lib/prisma";
import { readLiveProductionState } from "../src/server/studio/live-montage-job";

async function main() {
  const project = await prisma.animationProject.findFirst({
    where: { id: "cmxuxj6n50001dhoi31whf53v" },
    select: {
      id: true,
      title: true,
      ownerId: true,
      status: true,
      studioHandoffJson: true,
      owner: { select: { email: true, role: true } },
      renderVersions: { select: { renderVersionNumber: true, finalVideoUrl: true, createdAt: true }, orderBy: { renderVersionNumber: "asc" } },
    },
  });
  if (!project) throw new Error("PROJECT_MISSING");
  const state = readLiveProductionState(project.studioHandoffJson);
  console.log(JSON.stringify({
    id: project.id,
    title: project.title,
    ownerId: project.ownerId,
    email: project.owner.email,
    role: project.owner.role,
    status: project.status,
    versions: project.renderVersions.map((row) => ({ n: row.renderVersionNumber, url: row.finalVideoUrl })),
    liveStatus: state?.status ?? null,
    quoteHash: state?.quoteHash ?? null,
    shots: state?.shots.map((shot) => ({
      id: shot.id,
      speech: shot.speech,
      speaker: shot.speaker,
      plate: Boolean(shot.plateUrl),
      speechUrl: Boolean(shot.speechUrl),
      motion: Boolean(shot.motionUrl),
    })) ?? [],
    standaloneMusic: Boolean(state?.standaloneMusicUrl),
    firstApproval: state?.firstApproval ?? null,
  }, null, 2));
}

void main().finally(() => prisma.$disconnect());
