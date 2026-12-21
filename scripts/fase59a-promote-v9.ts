/**
 * Keep the corrected unpaid montage as owner-review version 9.
 * Version 8 stays available. No paid generation.
 */

import { prisma } from "../src/lib/prisma";
import { uploadPublicBlob } from "../src/lib/vercel-blob-config";
import { readLiveProductionState, saveLiveProductionState } from "../src/server/studio/live-montage-job";

const PROJECT_ID = "cmxuxj6n50001dhoi31whf53v";
const OWNER_ID = "cmsnergcy0000ih04f3fl6ljp";
const BASE = `https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/${OWNER_ID}/live/${PROJECT_ID}`;

function filesFrom(version: number): Array<{ from: string; to: string; type: string }> {
  return [
    { from: `v${version}-full.mp4`, to: "v9-full.mp4", type: "video/mp4" },
    { from: `v${version}-master.mp4`, to: "v9-master.mp4", type: "video/mp4" },
    { from: `v${version}-branded.mp4`, to: "v9-branded.mp4", type: "video/mp4" },
    { from: `v${version}-subtitled.mp4`, to: "v9-subtitled.mp4", type: "video/mp4" },
    { from: `v${version}-standalone.mp4`, to: "v9-standalone.mp4", type: "video/mp4" },
    { from: `v${version}-audio-master.m4a`, to: "v9-audio-master.m4a", type: "audio/mp4" },
    { from: `v${version}-dialogue-stem.m4a`, to: "v9-dialogue-stem.m4a", type: "audio/mp4" },
    { from: `v${version}-commercial-stem.m4a`, to: "v9-commercial-stem.m4a", type: "audio/mp4" },
    { from: `v${version}-sfx-stem.m4a`, to: "v9-sfx-stem.m4a", type: "audio/mp4" },
    { from: `v${version}-standalone-music.mp3`, to: "v9-standalone-music.mp3", type: "audio/mpeg" },
    { from: `v${version}-dialogue.srt`, to: "v9-dialogue.srt", type: "application/x-subrip" },
    { from: `v${version}-dialogue.vtt`, to: "v9-dialogue.vtt", type: "text/vtt" },
    { from: `v${version}-cover.jpg`, to: "v9-cover.jpg", type: "image/jpeg" },
  ];
}

async function download(name: string): Promise<Buffer | null> {
  const response = await fetch(`${BASE}/${name}`);
  if (!response.ok) return null;
  return Buffer.from(await response.arrayBuffer());
}

async function main() {
  const latest = await prisma.projectRenderVersion.findFirst({
    where: { projectId: PROJECT_ID },
    orderBy: { renderVersionNumber: "desc" },
    select: { renderVersionNumber: true },
  });
  const sourceVersion = latest?.renderVersionNumber ?? 10;
  const FILES = filesFrom(sourceVersion > 9 ? sourceVersion : 10);
  const uploaded: Record<string, string> = {};
  for (const file of FILES) {
    const body = await download(file.from);
    if (!body) {
      console.log(JSON.stringify({ skip: file.from }));
      continue;
    }
    const result = await uploadPublicBlob({
      pathname: `studio/${OWNER_ID}/live/${PROJECT_ID}/${file.to}`,
      body,
      contentType: file.type,
      addRandomSuffix: false,
      allowOverwrite: true,
      context: { uploadTarget: "live-production-export", provider: "vercel_blob" },
    });
    uploaded[file.to] = result.url;
  }
  const project = await prisma.animationProject.findFirst({
    where: { id: PROJECT_ID, ownerId: OWNER_ID },
    select: { studioHandoffJson: true },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  if (!state) throw new Error("LIVE_STATE_MISSING");
  const next = {
    ...state,
    previewVersion: 9,
    fullUrl: uploaded["v9-full.mp4"] ?? state.fullUrl,
    masterUrl: uploaded["v9-master.mp4"] ?? state.masterUrl,
    brandedUrl: uploaded["v9-branded.mp4"] ?? state.brandedUrl,
    subtitledUrl: uploaded["v9-subtitled.mp4"] ?? state.subtitledUrl,
    audioMasterUrl: uploaded["v9-audio-master.m4a"] ?? state.audioMasterUrl,
    dialogueStemUrl: uploaded["v9-dialogue-stem.m4a"] ?? state.dialogueStemUrl,
    commercialStemUrl: uploaded["v9-commercial-stem.m4a"] ?? state.commercialStemUrl,
    sfxStemUrl: uploaded["v9-sfx-stem.m4a"] ?? state.sfxStemUrl,
    standaloneMusicUrl: uploaded["v9-standalone-music.mp3"] ?? state.standaloneMusicUrl,
    srtUrl: uploaded["v9-dialogue.srt"] ?? state.srtUrl,
    vttUrl: uploaded["v9-dialogue.vtt"] ?? state.vttUrl,
    posterUrl: uploaded["v9-cover.jpg"] ?? state.posterUrl,
    internalQcPassed: false,
    qcNeedsReview: true,
  };
  await saveLiveProductionState(PROJECT_ID, next);
  const version = await prisma.projectRenderVersion.findFirst({
    where: { projectId: PROJECT_ID, renderVersionNumber: 9 },
    select: { id: true, settingsSnapshot: true },
  });
  if (version) {
    const current = version.settingsSnapshot && typeof version.settingsSnapshot === "object" && !Array.isArray(version.settingsSnapshot)
      ? version.settingsSnapshot as Record<string, unknown>
      : {};
    await prisma.projectRenderVersion.update({
      where: { id: version.id },
      data: {
        settingsSnapshot: {
          ...current,
          liveMasterUrl: next.fullUrl,
          fullUrl: next.fullUrl,
          audioMasterUrl: next.audioMasterUrl,
          srtUrl: next.srtUrl,
          vttUrl: next.vttUrl,
          subtitledUrl: next.subtitledUrl,
          commercialStemUrl: next.commercialStemUrl,
          sfxStemUrl: next.sfxStemUrl,
          standaloneUrl: uploaded["v9-standalone.mp4"] ?? current.standaloneUrl,
          posterUrl: next.posterUrl,
        },
      },
    });
  }
  console.log(JSON.stringify({ previewVersion: 9, fullUrl: next.fullUrl, uploaded: Object.keys(uploaded) }, null, 2));
  await prisma.$disconnect();
}

void main();
