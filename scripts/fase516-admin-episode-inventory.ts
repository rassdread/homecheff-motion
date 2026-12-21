/**
 * Read-only inventory of the three official admin episodes.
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
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile(".env");
loadEnvFile(".env.local");

import { prisma } from "../src/lib/prisma";

const IDS = [
  "cmxuxfaxb0001dhqqz66jiq5v",
  "cmxuxflfu0005dhqq9e16he5i",
  "cmxuxj6n50001dhoi31whf53v",
];

async function main() {
  const projects = await prisma.animationProject.findMany({
    where: { id: { in: IDS } },
    select: {
      id: true,
      ownerId: true,
      title: true,
      status: true,
      studioHandoffJson: true,
      renderVersions: {
        orderBy: { renderVersionNumber: "desc" },
        take: 4,
        select: {
          renderVersionNumber: true,
          status: true,
          isDefault: true,
          finalVideoUrl: true,
          versionNote: true,
          settingsSnapshot: true,
        },
      },
    },
  });
  console.log(JSON.stringify(projects.map((project) => {
    const handoff = project.studioHandoffJson && typeof project.studioHandoffJson === "object" && !Array.isArray(project.studioHandoffJson)
      ? project.studioHandoffJson as Record<string, unknown>
      : {};
    const live = handoff.liveProduction && typeof handoff.liveProduction === "object"
      ? handoff.liveProduction as Record<string, unknown>
      : null;
    return {
      id: project.id,
      ownerId: project.ownerId,
      title: project.title,
      status: project.status,
      liveShots: Array.isArray(live?.shots) ? live.shots.length : 0,
      previewVersion: live?.previewVersion ?? null,
      hasMobile: typeof live?.mobileUrl === "string" || typeof (live as { mobileExportUrl?: string } | null)?.mobileExportUrl === "string",
      liveKeys: live ? Object.keys(live).filter((key) => /url|Url|mobile|archive|social|srt/i.test(key)) : [],
      versions: project.renderVersions.map((row) => {
        const snap = row.settingsSnapshot && typeof row.settingsSnapshot === "object" && !Array.isArray(row.settingsSnapshot)
          ? row.settingsSnapshot as Record<string, unknown>
          : {};
        return {
          number: row.renderVersionNumber,
          status: row.status,
          isDefault: row.isDefault,
          note: row.versionNote,
          hasVideo: Boolean(row.finalVideoUrl),
          snapKeys: Object.keys(snap).filter((key) => /url|Url|mobile|archive|social|srt/i.test(key)),
        };
      }),
    };
  }), null, 2));
}

void main().finally(() => prisma.$disconnect());
