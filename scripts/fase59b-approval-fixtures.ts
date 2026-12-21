/**
 * Separate unpaid review fixtures using existing v9 media.
 * Does not approve O DENNENBOOM and does not start paid generation.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "../src/lib/prisma";
import { readLiveProductionState, saveLiveProductionState } from "../src/server/studio/live-montage-job";

const OWNER_ID = "cmsnergcy0000ih04f3fl6ljp";
const SOURCE_ID = "cmxuxj6n50001dhoi31whf53v";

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

async function upsertFixture(title: string, patch: Record<string, unknown>) {
  const source = await prisma.animationProject.findFirst({
    where: { id: SOURCE_ID, ownerId: OWNER_ID },
    select: { studioHandoffJson: true },
  });
  const live = readLiveProductionState(source?.studioHandoffJson);
  if (!live) throw new Error("SOURCE_LIVE_MISSING");
  const existing = await prisma.animationProject.findFirst({
    where: { ownerId: OWNER_ID, title },
    select: { id: true },
  });
  const project = existing ?? await prisma.animationProject.create({
    data: { ownerId: OWNER_ID, title, status: "draft" },
    select: { id: true },
  });
  await saveLiveProductionState(project.id, {
    ...live,
    ...patch,
    title,
  });
  return project.id;
}

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  const firstId = await upsertFixture("Fase59 eerste klantcontrole", {
    status: "awaiting_first_approval",
    previewVersion: 9,
    internalQcPassed: false,
    qcNeedsReview: true,
    firstApproval: null,
    finalApproval: null,
  });
  const source = await prisma.animationProject.findFirst({
    where: { id: SOURCE_ID, ownerId: OWNER_ID },
    select: { studioHandoffJson: true },
  });
  const live = readLiveProductionState(source?.studioHandoffJson);
  const secondId = await upsertFixture("Fase59 tweede klantcontrole", {
    status: "awaiting_final_approval",
    previewVersion: 9,
    internalQcPassed: true,
    qcNeedsReview: false,
    firstApproval: { approvedAt: new Date().toISOString(), version: 9, quoteHash: live?.quoteHash ?? "fase59-fixture" },
    finalApproval: null,
  });
  const summary = { firstId, secondId, paidStarted: false, sourceUntouched: SOURCE_ID };
  writeFileSync("/tmp/fase59-approval-fixtures.json", JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  await prisma.$disconnect();
}

void main();
