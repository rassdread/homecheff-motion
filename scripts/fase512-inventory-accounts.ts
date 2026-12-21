/**
 * Read-only account and project inventory for FASE 5.12.
 * Prints no secrets, password hashes, or wallet mutations.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/prisma";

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

async function main() {
  loadEnvFile(".env");
  const host = (() => {
    try { return new URL(process.env.DATABASE_URL ?? "").hostname; } catch { return "unknown"; }
  })();
  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      role: true,
      isActive: true,
      centralUserId: true,
      createdAt: true,
      _count: { select: { animationProjects: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  const interesting = users.filter((user) =>
    /steve|sergio|admin|homecheff|localhost|phase4|test/i.test(user.email) || user.role !== "user",
  );
  const ownerIds = [...new Set([
    "cmsnergcy0000ih04f3fl6ljp",
    ...interesting.map((user) => user.id),
  ])];
  const projects = await prisma.animationProject.findMany({
    where: { ownerId: { in: ownerIds } },
    select: {
      id: true,
      ownerId: true,
      title: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: "desc" },
  });
  const episode = await prisma.animationProject.findUnique({
    where: { id: "cmxuxj6n50001dhoi31whf53v" },
    select: { id: true, ownerId: true, title: true, status: true, updatedAt: true },
  });
  const library = await prisma.studioLibraryAsset.groupBy({
    by: ["ownerId", "family"],
    _count: { _all: true },
  }).catch(() => []);
  const report = {
    databaseHost: host,
    userCount: users.length,
    interestingUsers: interesting.map((user) => ({
      id: user.id,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      centralUserId: user.centralUserId,
      createdAt: user.createdAt,
      projectCount: user._count.animationProjects,
    })),
    episode3: episode,
    ownerProjects: projects,
    library,
  };
  const outDir = path.join(process.cwd(), ".local-media", "fase512");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, `inventory-${host.replace(/[^a-z0-9.-]/gi, "_")}.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await prisma.$disconnect();
}

void main();
