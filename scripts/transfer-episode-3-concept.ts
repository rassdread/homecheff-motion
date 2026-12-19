/**
 * Copy the local O DENNENBOOM music concept into the live owner library.
 * Does not regenerate media, charge HC, or publish. Local concept stays.
 */

import { PrismaClient } from "@prisma/client";
import { prisma } from "../src/lib/prisma";

const OWNER_EMAIL = process.env.HC_IMPORT_OWNER_EMAIL?.trim() || "admin@homecheff.eu";
const LOCAL_ID = "cmxuuqx7o0001dhdlkioqw9m1";
const BUNDLE_KEY = "homecheff-episode-3-o-dennenboom";
const LOCAL_URL = process.env.HC_LOCAL_DATABASE_URL?.trim() || "postgresql://sergioarrias@127.0.0.1:5432/homecheff_phase4d1";

async function main() {
  const owner = await prisma.user.findUnique({ where: { email: OWNER_EMAIL } });
  if (!owner) throw new Error(`OWNER_NOT_FOUND:${OWNER_EMAIL}`);
  const existing = await prisma.animationProject.findFirst({
    where: { ownerId: owner.id, bundleKey: BUNDLE_KEY },
  });
  if (existing) {
    console.log(JSON.stringify({ reused: true, projectId: existing.id, title: existing.title }, null, 2));
    return;
  }
  const local = new PrismaClient({ datasources: { db: { url: LOCAL_URL } } });
  const source = await local.animationProject.findUnique({ where: { id: LOCAL_ID } });
  await local.$disconnect();
  if (!source) throw new Error("LOCAL_EPISODE_3_MISSING");
  const project = await prisma.animationProject.create({
    data: {
      ownerId: owner.id,
      title: source.title || "O DENNENBOOM",
      status: "draft",
      projectType: source.projectType,
      userPrompt: source.userPrompt?.startsWith("creative-preset:") ? source.userPrompt : "creative-preset:music-concept:kerstballen",
      bundleName: "HomeCheff comedy",
      bundleKey: BUNDLE_KEY,
      aspectRatio: source.aspectRatio || "9:16",
      instantOutputDurationSeconds: source.instantOutputDurationSeconds || 22,
      studioHandoffJson: source.studioHandoffJson ?? {},
    },
  });
  console.log(JSON.stringify({ reused: false, projectId: project.id, title: project.title, localId: LOCAL_ID }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}).finally(async () => {
  await prisma.$disconnect();
});
