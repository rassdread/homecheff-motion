import { prisma } from "../src/lib/prisma";
import { readLiveProductionState } from "../src/server/studio/live-montage-job";

async function main() {
  const project = await prisma.animationProject.findFirst({
    where: { id: "cmxuxj6n50001dhoi31whf53v" },
    select: {
      studioHandoffJson: true,
      renderVersions: { select: { renderVersionNumber: true, settingsSnapshot: true }, orderBy: { renderVersionNumber: "asc" } },
    },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  console.log(JSON.stringify({
    previewVersion: state?.previewVersion,
    fullUrl: state?.fullUrl,
    versions: (project?.renderVersions ?? []).map((row) => {
      const snap = row.settingsSnapshot && typeof row.settingsSnapshot === "object" ? row.settingsSnapshot as { fullUrl?: string } : {};
      return { version: row.renderVersionNumber, fullUrl: snap.fullUrl ?? null };
    }),
  }, null, 2));
  await prisma.$disconnect();
}

void main();
