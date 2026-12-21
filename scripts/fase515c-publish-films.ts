/**
 * Publish the three Denzel-E films as new versions.
 * Earlier versions stay in place. No social publication.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";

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

const ADMIN_ID = "cmsnergcy0000ih04f3fl6ljp";
const STEVE_ID = "cmszybweq0000jl046b7qqvt5";

type EpisodePublish = {
  key: string;
  title: string;
  adminProjectId: string;
  steveProjectId: string;
  adminVersion: number;
  durationSeconds: number;
  width: number;
  height: number;
  files: {
    full: string;
    master: string;
    mobile: string;
    last10: string;
    end: string;
  };
};

const EPISODES: EpisodePublish[] = [
  {
    key: "ep1",
    title: "Alles uit eigen tuin",
    adminProjectId: "cmxuxfaxb0001dhqqz66jiq5v",
    steveProjectId: "cmxwnd2j000012jkshvl8ddgi",
    adminVersion: 2,
    durationSeconds: 38.434,
    width: 1080,
    height: 1620,
    files: {
      full: "/tmp/fase515c/ep1/alles-uit-eigen-tuin-e.mp4",
      master: "/tmp/fase515c/ep1/alles-uit-eigen-tuin-e-master.mp4",
      mobile: "/tmp/fase515c/ep1/alles-uit-eigen-tuin-e-mobile.mp4",
      last10: "/tmp/fase515c/ep1/alles-uit-eigen-tuin-e-last10.mp4",
      end: "/tmp/fase515c/ep1/end.jpg",
    },
  },
  {
    key: "ep2",
    title: "Onder de lampen",
    adminProjectId: "cmxuxflfu0005dhqq9e16he5i",
    steveProjectId: "cmxwnd2m000052jks28mqu4tr",
    adminVersion: 2,
    durationSeconds: 52.388,
    width: 1080,
    height: 1920,
    files: {
      full: "/tmp/fase515c/ep2/onder-de-lampen-e.mp4",
      master: "/tmp/fase515c/ep2/onder-de-lampen-e-master.mp4",
      mobile: "/tmp/fase515c/ep2/onder-de-lampen-e-mobile.mp4",
      last10: "/tmp/fase515c/ep2/onder-de-lampen-e-last10.mp4",
      end: "/tmp/fase515c/ep2/end.jpg",
    },
  },
  {
    key: "ep3",
    title: "O DENNENBOOM",
    adminProjectId: "cmxuxj6n50001dhoi31whf53v",
    steveProjectId: "cmxwnd2ns00092jksgbjmam5l",
    adminVersion: 27,
    durationSeconds: 41.333,
    width: 1080,
    height: 1920,
    files: {
      full: "/tmp/fase515c/v27/full.mp4",
      master: "/tmp/fase515c/v27/master.mp4",
      mobile: "/tmp/fase515c/v27/mobile.mp4",
      last10: "/tmp/fase515c/v27/last10.mp4",
      end: "/tmp/fase515c/v27/end.jpg",
    },
  },
];

async function upload(ownerId: string, projectId: string, name: string, file: string, contentType: string) {
  if (!existsSync(file)) throw new Error(`MISSING_${file}`);
  return uploadPublicBlob({
    pathname: `studio/${ownerId}/live/${projectId}/fase515c-${name}`,
    body: readFileSync(file),
    contentType,
    addRandomSuffix: false,
    allowOverwrite: true,
    context: { uploadTarget: "fase515c-e-films", provider: "vercel_blob" },
  });
}

async function attachVersion(input: {
  projectId: string;
  ownerId: string;
  version: number;
  title: string;
  note: string;
  snapshot: Record<string, unknown>;
  storyboard: Record<string, unknown>;
}) {
  const project = await prisma.animationProject.findFirst({
    where: { id: input.projectId, ownerId: input.ownerId },
    select: { renderVersions: { select: { renderVersionNumber: true, versionNote: true } } },
  });
  if (!project) throw new Error(`PROJECT_MISSING_${input.projectId}`);
  const existing = project.renderVersions.find((row) => row.renderVersionNumber === input.version);
  if (existing) return { reused: true, version: input.version };
  await prisma.projectRenderVersion.updateMany({
    where: { projectId: input.projectId },
    data: { isDefault: false },
  });
  await prisma.projectRenderVersion.create({
    data: {
      projectId: input.projectId,
      renderVersionNumber: input.version,
      kind: "revision",
      status: "completed",
      sourceImageSetId: input.projectId,
      isDefault: true,
      finalVideoUrl: `/api/studio/creative-production/media?projectId=${input.projectId}&version=${input.version}`,
      cleanVideoUrl: `/api/studio/creative-production/media?projectId=${input.projectId}&version=${input.version}&clean=1`,
      promptSnapshot: { live: true, voice: "denzel-e" },
      storyboardSnapshot: input.storyboard,
      settingsSnapshot: input.snapshot,
      versionNote: input.note,
      completedAt: new Date(),
    },
  });
  return { reused: false, version: input.version };
}

async function main() {
  const published = [];
  for (const episode of EPISODES) {
    const full = await upload(ADMIN_ID, episode.adminProjectId, `${episode.key}-full.mp4`, episode.files.full, "video/mp4");
    const master = await upload(ADMIN_ID, episode.adminProjectId, `${episode.key}-master.mp4`, episode.files.master, "video/mp4");
    const mobile = await upload(ADMIN_ID, episode.adminProjectId, `${episode.key}-mobile.mp4`, episode.files.mobile, "video/mp4");
    const last10 = await upload(ADMIN_ID, episode.adminProjectId, `${episode.key}-last10.mp4`, episode.files.last10, "video/mp4");
    const end = await upload(ADMIN_ID, episode.adminProjectId, `${episode.key}-end.jpg`, episode.files.end, "image/jpeg");
    const snapshot = {
      liveMasterUrl: full.url,
      fullUrl: full.url,
      importedMasterUrl: full.url,
      brandedUrl: full.url,
      standaloneUrl: full.url,
      archiveUrl: master.url,
      masterUrl: master.url,
      mobileUrl: mobile.url,
      last10Url: last10.url,
      endCardUrl: end.url,
      durationSeconds: episode.durationSeconds,
      width: episode.width,
      height: episode.height,
      voice: "denzel-e",
      outro: "HomeCheff Official Series Outro v1",
    };
    const admin = await attachVersion({
      projectId: episode.adminProjectId,
      ownerId: ADMIN_ID,
      version: episode.adminVersion,
      title: episode.title,
      note: `${episode.title}: Denzel variant E en officiële serie-eindkaart. Eerdere versies behouden.`,
      snapshot,
      storyboard: { title: episode.title, final: true, voice: "denzel-e" },
    });
    const steveProject = await prisma.animationProject.findFirst({
      where: { id: episode.steveProjectId, ownerId: STEVE_ID },
      select: { renderVersions: { select: { renderVersionNumber: true } } },
    });
    if (!steveProject) throw new Error(`STEVE_MISSING_${episode.steveProjectId}`);
    const steveVersion = Math.max(0, ...steveProject.renderVersions.map((row) => row.renderVersionNumber)) + 1;
    const steve = await attachVersion({
      projectId: episode.steveProjectId,
      ownerId: STEVE_ID,
      version: steveVersion,
      title: episode.title,
      note: `${episode.title}: Denzel variant E beschikbaar op Steve-account. Eerdere versies behouden.`,
      snapshot: {
        ...snapshot,
        sourceAdminProjectId: episode.adminProjectId,
        sourceAdminVersion: episode.adminVersion,
      },
      storyboard: { title: episode.title, sourceAdminVersion: episode.adminVersion, sourceProjectId: episode.adminProjectId },
    });
    published.push({
      episode: episode.key,
      title: episode.title,
      full: full.url,
      master: master.url,
      mobile: mobile.url,
      last10: last10.url,
      end: end.url,
      adminProject: `https://studio.homecheff.eu/studio/app/projects/${episode.adminProjectId}`,
      steveProject: `https://studio.homecheff.eu/studio/app/projects/${episode.steveProjectId}`,
      adminVersion: admin.version,
      steveVersion: steve.version,
    });
  }
  writeFileSync("/tmp/fase515c/publish.json", JSON.stringify(published, null, 2));
  console.log(JSON.stringify(published, null, 2));
}

void main().finally(() => prisma.$disconnect());
