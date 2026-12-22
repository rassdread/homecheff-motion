/**
 * Publish the phase 5.49 audio repairs for episodes 1 and 2.
 * Episode 3 is locked and is excluded from this script.
 * Previous blobs and versions stay. No credit balance is changed.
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

const ADMIN_ID = "cmsnergcy0000ih04f3fl6ljp";
const STEVE_ID = "cmszybweq0000jl046b7qqvt5";
const LOCKED_EPISODE_3 = {
  adminProjectId: "cmxuxj6n50001dhoi31whf53v",
  steveProjectId: "cmxwnd2ns00092jksgbjmam5l",
};

const EPISODES = [
  {
    key: "ep1",
    title: "Alles uit eigen tuin",
    adminProjectId: "cmxuxfaxb0001dhqqz66jiq5v",
    steveProjectId: "cmxwnd2j000012jkshvl8ddgi",
    durationSeconds: 39.208,
    width: 1080,
    height: 1620,
    dir: ".local-media/fase549/ep1",
    stem: "alles-uit-eigen-tuin",
    note: "Alles uit eigen tuin: audiomix opnieuw opgebouwd uit schone dialoogbronnen en één doorlopende instrumentale reggae. Eerdere versies behouden.",
  },
  {
    key: "ep2",
    title: "Onder de lampen",
    adminProjectId: "cmxuxflfu0005dhqq9e16he5i",
    steveProjectId: "cmxwnd2m000052jks28mqu4tr",
    durationSeconds: 51.708,
    width: 1080,
    height: 1920,
    dir: ".local-media/fase549/ep2",
    stem: "onder-de-lampen",
    note: "Onder de lampen: commercialbed uitsluitend uit de gecontroleerde instrumentale muziekbron. Eerdere versies behouden.",
  },
];

async function main() {
  if (EPISODES.some((episode) => episode.key === "ep3")) {
    throw new Error("EPISODE_3_LOCKED");
  }
  const { prisma } = await import("../src/lib/prisma");
  const { uploadPublicBlob } = await import("../src/lib/vercel-blob-config");

  async function upload(projectId: string, name: string, file: string, contentType: string) {
    return uploadPublicBlob({
      pathname: `studio/${ADMIN_ID}/live/${projectId}/fase549-${name}`,
      body: readFileSync(file),
      contentType,
      addRandomSuffix: false,
      allowOverwrite: false,
      context: { uploadTarget: "fase549-audio", provider: "vercel_blob" },
    });
  }

  async function nextVersion(projectId: string, ownerId: string) {
    const project = await prisma.animationProject.findFirst({
      where: { id: projectId, ownerId },
      select: { renderVersions: { select: { renderVersionNumber: true } } },
    });
    if (!project) throw new Error(`PROJECT_MISSING_${projectId}`);
    return Math.max(0, ...project.renderVersions.map((row) => row.renderVersionNumber)) + 1;
  }

  async function attach(projectId: string, version: number, note: string, title: string, snapshot: Record<string, unknown>) {
    await prisma.projectRenderVersion.updateMany({
      where: { projectId },
      data: { isDefault: false },
    });
    await prisma.projectRenderVersion.create({
      data: {
        projectId,
        renderVersionNumber: version,
        kind: "revision",
        status: "completed",
        sourceImageSetId: projectId,
        isDefault: true,
        finalVideoUrl: `/api/studio/creative-production/media?projectId=${projectId}&version=${version}`,
        cleanVideoUrl: `/api/studio/creative-production/media?projectId=${projectId}&version=${version}&clean=1`,
        promptSnapshot: { live: true, voice: "denzel-e", commercial: "emma" },
        storyboardSnapshot: { title, commercial: "emma" },
        settingsSnapshot: snapshot,
        versionNote: note,
        completedAt: new Date(),
      },
    });
  }

  const published = [];
  for (const episode of EPISODES) {
    const full = await upload(episode.adminProjectId, `${episode.key}-full.mp4`, `${episode.dir}/${episode.stem}.mp4`, "video/mp4");
    const master = await upload(episode.adminProjectId, `${episode.key}-master.mp4`, `${episode.dir}/${episode.stem}-master.mp4`, "video/mp4");
    const mobile = await upload(episode.adminProjectId, `${episode.key}-mobile.mp4`, `${episode.dir}/${episode.stem}-mobile.mp4`, "video/mp4");
    const last15 = await upload(episode.adminProjectId, `${episode.key}-last15.mp4`, `${episode.dir}/${episode.stem}-last15.mp4`, "video/mp4");
    const end = await upload(episode.adminProjectId, `${episode.key}-end.jpg`, `${episode.dir}/end.jpg`, "image/jpeg");
    const mix = await upload(episode.adminProjectId, `${episode.key}-mix.mp3`, `${episode.dir}/${episode.stem}-mix.mp3`, "audio/mpeg");
    const music = await upload(episode.adminProjectId, `${episode.key}-music.mp3`, `${episode.dir}/${episode.stem}-music.mp3`, "audio/mpeg");
    const dialogue = await upload(episode.adminProjectId, `${episode.key}-dialogue.mp3`, `${episode.dir}/${episode.stem}-dialogue.mp3`, "audio/mpeg");
    const snapshot = {
      liveMasterUrl: full.url,
      fullUrl: full.url,
      importedMasterUrl: full.url,
      brandedUrl: full.url,
      standaloneUrl: full.url,
      archiveUrl: master.url,
      masterUrl: master.url,
      mobileUrl: mobile.url,
      last10Url: last15.url,
      last12Url: last15.url,
      last15Url: last15.url,
      endCardUrl: end.url,
      mixMp3Url: mix.url,
      musicMp3Url: music.url,
      dialogueMp3Url: dialogue.url,
      durationSeconds: episode.durationSeconds,
      width: episode.width,
      height: episode.height,
      voice: "denzel-e",
      commercialVoice: "emma",
      commercialVoiceId: "9HBoEQ8LqyvVZFYDodnr",
      outro: "HomeCheff Official Series Outro v1",
    };
    const adminVersion = await nextVersion(episode.adminProjectId, ADMIN_ID);
    const steveVersion = await nextVersion(episode.steveProjectId, STEVE_ID);
    await attach(episode.adminProjectId, adminVersion, episode.note, episode.title, snapshot);
    await attach(episode.steveProjectId, steveVersion, episode.note, episode.title, {
      ...snapshot,
      sourceAdminProjectId: episode.adminProjectId,
      sourceAdminVersion: adminVersion,
    });
    published.push({
      episode: episode.key,
      adminVersion,
      steveVersion,
      full: full.url,
      master: master.url,
      mobile: mobile.url,
      last15: last15.url,
      mix: mix.url,
      music: music.url,
      dialogue: dialogue.url,
      steveProject: `https://studio.homecheff.eu/studio/app/projects/${episode.steveProjectId}`,
    });
  }

  const ep3Admin = await prisma.animationProject.findFirst({
    where: { id: LOCKED_EPISODE_3.adminProjectId, ownerId: ADMIN_ID },
    select: { renderVersions: { select: { renderVersionNumber: true, isDefault: true } } },
  });
  const ep3Steve = await prisma.animationProject.findFirst({
    where: { id: LOCKED_EPISODE_3.steveProjectId, ownerId: STEVE_ID },
    select: { renderVersions: { select: { renderVersionNumber: true, isDefault: true } } },
  });
  console.log(JSON.stringify({
    published,
    episode3: {
      locked: true,
      adminDefault: ep3Admin?.renderVersions.find((row) => row.isDefault)?.renderVersionNumber ?? null,
      steveDefault: ep3Steve?.renderVersions.find((row) => row.isDefault)?.renderVersionNumber ?? null,
    },
  }, null, 2));
  await prisma.$disconnect();
}

void main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : "PUBLISH_FAILED");
  process.exit(1);
});
