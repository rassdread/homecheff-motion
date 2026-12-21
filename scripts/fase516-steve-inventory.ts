/**
 * Read-only Steve inventory for phase 5.16.
 * Does not change wallets, passwords, or projects.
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

const STEVE_EMAIL = "steve@homecheff.eu";

async function main() {
  const steve = await prisma.user.findUnique({
    where: { email: STEVE_EMAIL },
    select: { id: true, email: true, studioWallet: true, centralUserId: true, role: true },
  });
  if (!steve) throw new Error("STEVE_MISSING");
  const projects = await prisma.animationProject.findMany({
    where: { ownerId: steve.id },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      status: true,
      bundleKey: true,
      sourceProjectId: true,
      updatedAt: true,
      studioHandoffJson: true,
      renderVersions: {
        orderBy: { renderVersionNumber: "desc" },
        take: 6,
        select: {
          renderVersionNumber: true,
          status: true,
          isDefault: true,
          finalVideoUrl: true,
          versionNote: true,
        },
      },
    },
  });
  const characters = await prisma.studioCharacter.count({ where: { ownerId: steve.id } });
  console.log(JSON.stringify({
    steve: {
      id: steve.id,
      email: steve.email,
      role: steve.role,
      studioWallet: steve.studioWallet,
      centralUserId: steve.centralUserId,
    },
    characterCount: characters,
    projectCount: projects.length,
    projects: projects.map((project) => {
      const handoff = project.studioHandoffJson && typeof project.studioHandoffJson === "object" && !Array.isArray(project.studioHandoffJson)
        ? project.studioHandoffJson as Record<string, unknown>
        : {};
      const live = handoff.liveProduction && typeof handoff.liveProduction === "object"
        ? handoff.liveProduction as { shots?: unknown[]; previewVersion?: number }
        : null;
      return {
        id: project.id,
        title: project.title,
        status: project.status,
        bundleKey: project.bundleKey,
        sourceProjectId: project.sourceProjectId,
        updatedAt: project.updatedAt.toISOString(),
        importedKind: typeof handoff.importedKind === "string" ? handoff.importedKind : null,
        editableStudioProject: handoff.editableStudioProject === true,
        importedFromProjectId: typeof handoff.importedFromProjectId === "string" ? handoff.importedFromProjectId : null,
        liveShots: Array.isArray(live?.shots) ? live.shots.length : 0,
        previewVersion: live?.previewVersion ?? null,
        versions: project.renderVersions.map((row) => ({
          number: row.renderVersionNumber,
          status: row.status,
          isDefault: row.isDefault,
          hasVideo: Boolean(row.finalVideoUrl),
          publicBlob: typeof row.finalVideoUrl === "string" && row.finalVideoUrl.includes("public.blob.vercel-storage.com"),
          note: row.versionNote,
        })),
      };
    }),
  }, null, 2));
}

void main().finally(() => prisma.$disconnect());
