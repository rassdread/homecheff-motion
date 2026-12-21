/**
 * Publish O DENNENBOOM version 26 without overwriting version 25.
 * No social publication. Does not change other customer projects.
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
import { uploadPublicBlob } from "../src/lib/vercel-blob-config";
import { readLiveProductionState, saveLiveProductionState } from "../src/server/studio/live-montage-job";
import { signReviewToken } from "../src/server/studio/live-notification-store";
import { reviewHref } from "../src/lib/studio-live-notifications";

const PROJECT_ID = "cmxuxj6n50001dhoi31whf53v";
const OWNER_ID = "cmsnergcy0000ih04f3fl6ljp";
const DIR = "/tmp/fase514e/deliver";
const DURATION = 41.333;

async function upload(name: string, file: string, contentType: string) {
  return uploadPublicBlob({
    pathname: `studio/${OWNER_ID}/live/${PROJECT_ID}/${name}`,
    body: readFileSync(file),
    contentType,
    addRandomSuffix: false,
    allowOverwrite: false,
    context: { uploadTarget: "fase514e-v26-delivery", provider: "vercel_blob" },
  });
}

async function main() {
  const social = await upload("fase514e-v26-social.mp4", `${DIR}/fase514e-v26-social.mp4`, "video/mp4");
  const noMusic = await upload("fase514e-v26-no-music.mp4", `${DIR}/fase514e-v26-no-music.mp4`, "video/mp4");
  const archive = await upload("fase514e-v26-archive.mp4", `${DIR}/fase514e-v26-archive.mp4`, "video/mp4");
  const mobile = await upload("fase514e-v26-mobile.mp4", `${DIR}/fase514e-v26-mobile.mp4`, "video/mp4");
  const compare = await upload("fase514e-v25-v26-compare.mp4", `${DIR}/fase514e-v25-v26-compare.mp4`, "video/mp4");
  const first10 = await upload("fase514e-v26-first10.mp4", `${DIR}/fase514e-v26-first10.mp4`, "video/mp4");
  const praxisArrival = await upload("fase514e-v26-praxis-arrival.mp4", `${DIR}/fase514e-v26-praxis-arrival.mp4`, "video/mp4");
  const praxisDeparture = await upload("fase514e-v26-praxis-departure.mp4", `${DIR}/fase514e-v26-praxis-departure.mp4`, "video/mp4");
  const commercials = await upload("fase514e-v26-commercials.mp4", `${DIR}/fase514e-v26-commercials.mp4`, "video/mp4");

  const project = await prisma.animationProject.findFirst({
    where: { id: PROJECT_ID, ownerId: OWNER_ID },
    select: { studioHandoffJson: true, renderVersions: { select: { renderVersionNumber: true } } },
  });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  const latest = Math.max(0, ...project.renderVersions.map((row) => row.renderVersionNumber));
  if (latest !== 25) throw new Error(`UNEXPECTED_LATEST_${latest}`);
  const v25 = await prisma.projectRenderVersion.findFirst({
    where: { projectId: PROJECT_ID, renderVersionNumber: 25 },
    select: { settingsSnapshot: true, promptSnapshot: true },
  });
  const previous = v25?.settingsSnapshot && typeof v25.settingsSnapshot === "object" && !Array.isArray(v25.settingsSnapshot)
    ? v25.settingsSnapshot as Record<string, unknown>
    : {};

  await prisma.projectRenderVersion.updateMany({ where: { projectId: PROJECT_ID }, data: { isDefault: false } });
  await prisma.projectRenderVersion.create({
    data: {
      projectId: PROJECT_ID,
      renderVersionNumber: 26,
      kind: "revision",
      status: "completed",
      sourceImageSetId: PROJECT_ID,
      isDefault: true,
      finalVideoUrl: `/api/studio/creative-production/media?projectId=${PROJECT_ID}&version=26`,
      cleanVideoUrl: `/api/studio/creative-production/media?projectId=${PROJECT_ID}&version=26&clean=1`,
      promptSnapshot: v25?.promptSnapshot ?? { live: true },
      storyboardSnapshot: { title: "O DENNENBOOM", final: true, sourceVersion: 25 },
      settingsSnapshot: {
        ...previous,
        liveMasterUrl: social.url,
        fullUrl: social.url,
        importedMasterUrl: social.url,
        brandedUrl: archive.url,
        standaloneUrl: social.url,
        noMusicUrl: noMusic.url,
        archiveUrl: archive.url,
        mobileUrl: mobile.url,
        compareUrl: compare.url,
        first10Url: first10.url,
        praxisArrivalUrl: praxisArrival.url,
        praxisDepartureUrl: praxisDeparture.url,
        commercialsUrl: commercials.url,
        durationSeconds: DURATION,
        width: 1080,
        height: 1920,
        qcNeedsReview: true,
        sourceVersion: 25,
      },
      versionNote: "V26: lokale grimas-knip, Praxis-aankomst, sequentiële commercials. Geen betaalde generatie.",
      completedAt: new Date(),
    },
  });

  const state = readLiveProductionState(project.studioHandoffJson);
  if (state) {
    await saveLiveProductionState(PROJECT_ID, {
      ...state,
      previewVersion: 26,
      previewKind: "final",
      fullUrl: social.url,
      masterUrl: noMusic.url,
      durationSeconds: DURATION,
    }, {
      importedMasterUrl: social.url,
      liveMasterUrl: social.url,
    });
  }

  const finalToken = signReviewToken({ ownerId: OWNER_ID, projectId: PROJECT_ID, stage: "final", version: 26 });
  console.log(JSON.stringify({
    social: social.url,
    noMusic: noMusic.url,
    archive: archive.url,
    mobile: mobile.url,
    compare: compare.url,
    first10: first10.url,
    praxisArrival: praxisArrival.url,
    praxisDeparture: praxisDeparture.url,
    commercials: commercials.url,
    reviewV26: `https://studio.homecheff.eu${reviewHref(PROJECT_ID, finalToken, "final_ready", 26)}`,
    adminProject: `https://studio.homecheff.eu/studio/app/projects/${PROJECT_ID}`,
    v25Preserved: "https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/cmsnergcy0000ih04f3fl6ljp/live/cmxuxj6n50001dhoi31whf53v/fase514d-v25-social.mp4",
  }, null, 2));
}

void main().finally(() => prisma.$disconnect());
