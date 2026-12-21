/**
 * Read-only shot inventory for FASE 5.15C. No provider calls.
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

const IDS = [
  "cmxuxfaxb0001dhqqz66jiq5v",
  "cmxuxflfu0005dhqq9e16he5i",
  "cmxuxj6n50001dhoi31whf53v",
  "cmxwnd2j000012jkshvl8ddgi",
  "cmxwnd2m000052jks28mqu4tr",
  "cmxwnd2ns00092jksgbjmam5l",
];

type Shot = {
  id?: string;
  speaker?: string | null;
  speech?: string | null;
  seconds?: number;
  lipsync?: boolean;
  speechUrl?: string;
  motionUrl?: string;
  lipsyncUrl?: string;
  plateUrl?: string;
};

async function main() {
  const projects = await prisma.animationProject.findMany({
    where: { id: { in: IDS } },
    select: { id: true, title: true, ownerId: true, studioHandoffJson: true },
  });
  const report = projects.map((project) => {
    const handoff = project.studioHandoffJson as { liveProduction?: { shots?: Shot[]; status?: string } } | null;
    const shots = handoff?.liveProduction?.shots ?? [];
    return {
      id: project.id,
      title: project.title,
      ownerId: project.ownerId,
      liveStatus: handoff?.liveProduction?.status ?? null,
      shotCount: shots.length,
      shots: shots.map((shot) => ({
        id: shot.id,
        speaker: shot.speaker ?? null,
        speech: shot.speech ?? null,
        seconds: shot.seconds ?? null,
        lipsync: shot.lipsync ?? null,
        hasSpeech: Boolean(shot.speechUrl),
        hasMotion: Boolean(shot.motionUrl),
        hasLipsync: Boolean(shot.lipsyncUrl),
        hasPlate: Boolean(shot.plateUrl),
        speechUrl: shot.speechUrl ?? null,
        motionUrl: shot.motionUrl ?? null,
        lipsyncUrl: shot.lipsyncUrl ?? null,
      })),
    };
  });
  console.log(JSON.stringify(report, null, 2));
}

void main().finally(() => prisma.$disconnect());
