/**
 * Make the approved O DENNENBOOM V26 available on Steve's imported episode.
 * Keeps earlier Steve versions and the original admin project.
 * Does not generate new speech, lipsync, or pictures.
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

loadEnvFile(".env");
loadEnvFile(".env.local");

import { prisma } from "../src/lib/prisma";
import { readLiveProductionState, saveLiveProductionState } from "../src/server/studio/live-montage-job";

const ADMIN_PROJECT = "cmxuxj6n50001dhoi31whf53v";
const STEVE_PROJECT = "cmxwnd2ns00092jksgbjmam5l";
const STEVE_ID = "cmszybweq0000jl046b7qqvt5";
const ADMIN_ID = "cmsnergcy0000ih04f3fl6ljp";

async function main() {
  const adminVersion = await prisma.projectRenderVersion.findFirst({
    where: { projectId: ADMIN_PROJECT, renderVersionNumber: 26, status: "completed" },
  });
  if (!adminVersion) throw new Error("ADMIN_V26_MISSING");
  const steve = await prisma.animationProject.findFirst({
    where: { id: STEVE_PROJECT, ownerId: STEVE_ID },
    include: { renderVersions: { orderBy: { renderVersionNumber: "asc" } } },
  });
  if (!steve) throw new Error("STEVE_PROJECT_MISSING");
  const already = steve.renderVersions.find((row) => row.versionNote?.includes("V26 beschikbaar"));
  if (already) {
    console.log(JSON.stringify({ reused: true, version: already.renderVersionNumber }));
    return;
  }
  const nextNumber = Math.max(0, ...steve.renderVersions.map((row) => row.renderVersionNumber)) + 1;
  const snapshot = adminVersion.settingsSnapshot && typeof adminVersion.settingsSnapshot === "object" && !Array.isArray(adminVersion.settingsSnapshot)
    ? adminVersion.settingsSnapshot as Record<string, unknown>
    : {};
  await prisma.projectRenderVersion.updateMany({
    where: { projectId: STEVE_PROJECT },
    data: { isDefault: false },
  });
  await prisma.projectRenderVersion.create({
    data: {
      projectId: STEVE_PROJECT,
      renderVersionNumber: nextNumber,
      kind: "revision",
      status: "completed",
      sourceImageSetId: STEVE_PROJECT,
      isDefault: true,
      finalVideoUrl: `/api/studio/creative-production/media?projectId=${STEVE_PROJECT}&version=${nextNumber}`,
      cleanVideoUrl: `/api/studio/creative-production/media?projectId=${STEVE_PROJECT}&version=${nextNumber}&clean=1`,
      promptSnapshot: adminVersion.promptSnapshot ?? { live: true },
      storyboardSnapshot: { title: "O Dennenboom", sourceAdminVersion: 26, sourceProjectId: ADMIN_PROJECT },
      settingsSnapshot: {
        ...snapshot,
        sourceAdminProjectId: ADMIN_PROJECT,
        sourceAdminVersion: 26,
      },
      versionNote: "V26 beschikbaar op Steve-account. Bronproject en eerdere Steve-versies behouden.",
      completedAt: new Date(),
    },
  });
  const admin = await prisma.animationProject.findFirst({
    where: { id: ADMIN_PROJECT, ownerId: ADMIN_ID },
    select: { studioHandoffJson: true },
  });
  const live = readLiveProductionState(admin?.studioHandoffJson);
  if (live) {
    await saveLiveProductionState(STEVE_PROJECT, {
      ...live,
      projectId: STEVE_PROJECT,
      ownerId: STEVE_ID,
    }, {
      importedKind: "editable_copy",
      editableStudioProject: true,
      importedFromProjectId: ADMIN_PROJECT,
      sourceAdminVersion: 26,
    });
  }
  console.log(JSON.stringify({
    steveProject: STEVE_PROJECT,
    steveVersion: nextNumber,
    adminVersion: 26,
    keptEarlierVersions: steve.renderVersions.map((row) => row.renderVersionNumber),
  }));
}

void main().finally(() => prisma.$disconnect());
