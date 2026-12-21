import { existsSync, readFileSync } from "node:fs";
import { prisma } from "../src/lib/prisma";
import { readLiveProductionState } from "../src/server/studio/live-montage-job";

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
  const rows = await prisma.animationProject.findMany({
    select: { id: true, title: true, ownerId: true, status: true, studioHandoffJson: true },
    orderBy: { updatedAt: "desc" },
    take: 80,
  });
  const live = rows.flatMap((row) => {
    const state = readLiveProductionState(row.studioHandoffJson);
    if (!state) return [];
    return [{ id: row.id, title: row.title, ownerId: row.ownerId, status: state.status, previewVersion: state.previewVersion, qc: state.internalQcPassed, review: state.qcNeedsReview, fullUrl: Boolean(state.fullUrl) }];
  });
  console.log(JSON.stringify({ liveCount: live.length, live }, null, 2));
  await prisma.$disconnect();
}

void main();
