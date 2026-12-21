/**
 * Read-only inventory for FASE 5.15. No writes, no provider generation.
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

const RASTA_OLD = "GLpuYaUYNnusyOVvP3PM";
const RASTA_NEW = "dhwafD61uVd8h85wAZSE";
const EP3 = "cmxuxj6n50001dhoi31whf53v";
const STEVE = "cmszybweq0000jl046b7qqvt5";
const ADMIN = "cmsnergcy0000ih04f3fl6ljp";

async function main() {
  const users = await prisma.user.findMany({
    where: { email: { in: ["admin@homecheff.eu", "steve@homecheff.eu", "sergio@homecheff.eu"] } },
    select: { id: true, email: true, centralUserId: true },
  });

  const characters = await prisma.studioCharacter.findMany({
    where: {
      OR: [
        { id: "cmxgs7euv001fkw08764lu15b" },
        { name: { contains: "Rasta", mode: "insensitive" } },
        { voiceProfile: { contains: RASTA_OLD } },
        { voiceProfile: { contains: RASTA_NEW } },
      ],
    },
    select: {
      id: true,
      ownerId: true,
      name: true,
      voiceProfile: true,
      voiceProfilesJson: true,
      voiceLanguage: true,
      voiceLock: true,
      updatedAt: true,
    },
  });

  const projects = await prisma.animationProject.findMany({
    where: {
      OR: [
        { id: { in: [EP3, "cmxwnd2j000012jkshvl8ddgi", "cmxwnd2m000052jks28mqu4tr", "cmxwnd2ns00092jksgbjmam5l", "cmxuxfaxb0001dhqqz66jiq5v", "cmxuxflfu0005dhqq9e16he5i"] } },
        { ownerId: { in: [STEVE, ADMIN] } },
      ],
    },
    select: {
      id: true,
      ownerId: true,
      title: true,
      status: true,
      updatedAt: true,
      renderVersions: { select: { renderVersionNumber: true, isDefault: true, finalVideoUrl: true }, orderBy: { renderVersionNumber: "desc" }, take: 3 },
    },
    orderBy: { updatedAt: "desc" },
  });

  const assets = await prisma.studioLibraryAsset.findMany({
    where: {
      OR: [
        { title: { contains: "Rasta", mode: "insensitive" } },
        { title: { contains: "Donovan", mode: "insensitive" } },
        { title: { contains: "Denzel", mode: "insensitive" } },
      ],
    },
    select: { id: true, ownerId: true, family: true, title: true, previewUrl: true, downloadUrl: true, sourceId: true },
    take: 50,
  }).catch(() => []);

  console.log(JSON.stringify({ users, characters, projectCount: projects.length, projects, assets }, null, 2));
}

void main().finally(() => prisma.$disconnect());
