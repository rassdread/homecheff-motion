import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "../src/lib/prisma";
import { readLiveProductionState } from "../src/server/studio/live-montage-job";
import { episode3V9MotionPlan } from "../src/lib/studio-fase59-motion-cost";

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

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  const project = await prisma.animationProject.findFirst({
    where: { id: "cmxuxj6n50001dhoi31whf53v" },
    select: { studioHandoffJson: true },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  const reuse = new Set(["ep3-return-living-room", "ep3-commercial-closeup", "ep3-commercial-stall", "ep3-commercial-fry", "ep3-commercial-pack"]);
  const plan = episode3V9MotionPlan((state?.shots ?? []).map((shot) => ({
    id: shot.id,
    seconds: shot.seconds,
    speaker: shot.speaker,
    lipsync: shot.lipsync === true,
    reuseMotion: reuse.has(shot.id),
  })));
  const jobs = await prisma.studioGenerationJob.findMany({
    where: { capability: "LIVE_PRODUCTION" },
    orderBy: { updatedAt: "desc" },
    take: 12,
    select: { id: true, ownerId: true, status: true, errorCode: true, updatedAt: true, metadataJson: true },
  });
  const finals = await prisma.animationProject.findMany({
    where: { ownerId: "cmsnergcy0000ih04f3fl6ljp" },
    select: { id: true, title: true, status: true, studioHandoffJson: true },
    take: 40,
    orderBy: { updatedAt: "desc" },
  });
  const finalReady = finals.flatMap((row) => {
    const live = readLiveProductionState(row.studioHandoffJson);
    if (!live) return [];
    return [{ id: row.id, title: row.title, status: live.status, previewVersion: live.previewVersion, qc: live.internalQcPassed, review: live.qcNeedsReview }];
  });
  const summary = { plan, jobs: jobs.map((job) => ({ id: job.id, status: job.status, errorCode: job.errorCode, updatedAt: job.updatedAt })), liveProjects: finalReady };
  writeFileSync("/tmp/fase59-motion-jobs.json", JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  await prisma.$disconnect();
}

void main();
