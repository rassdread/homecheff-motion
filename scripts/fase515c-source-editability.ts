/**
 * Read-only check: whether episodes 1 and 2 still have editable shot state.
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
import { readLiveProductionState } from "../src/server/studio/live-montage-job";

const IDS = [
  "cmxuxfaxb0001dhqqz66jiq5v",
  "cmxuxflfu0005dhqq9e16he5i",
  "cmxuxj6n50001dhoi31whf53v",
  "cmxwnd2j000012jkshvl8ddgi",
  "cmxwnd2m000052jks28mqu4tr",
  "cmxwnd2ns00092jksgbjmam5l",
];

async function main() {
  const rows = await prisma.animationProject.findMany({
    where: { id: { in: IDS } },
    select: { id: true, title: true, ownerId: true, studioHandoffJson: true },
  });
  console.log(JSON.stringify(rows.map((row) => {
    const live = readLiveProductionState(row.studioHandoffJson);
    const handoff = row.studioHandoffJson && typeof row.studioHandoffJson === "object" && !Array.isArray(row.studioHandoffJson)
      ? row.studioHandoffJson as Record<string, unknown>
      : {};
    return {
      id: row.id,
      title: row.title,
      ownerId: row.ownerId,
      importedKind: handoff.importedKind ?? null,
      editableStudioProject: handoff.editableStudioProject === true,
      liveShots: live?.shots.length ?? 0,
      plates: live?.shots.filter((shot) => shot.plateUrl).length ?? 0,
      speech: live?.shots.filter((shot) => shot.speechUrl).length ?? 0,
      lipsync: live?.shots.filter((shot) => shot.lipsyncUrl).length ?? 0,
    };
  }), null, 2));
}

void main().finally(() => prisma.$disconnect());
