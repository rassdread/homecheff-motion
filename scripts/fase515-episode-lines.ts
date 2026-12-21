/**
 * Read-only: extract spoken lines and wallets for FASE 5.15.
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

function collectLines(value: unknown, path: string, out: Array<{ path: string; speaker: string; speech: string; lipsync?: boolean; voiceId?: string }>) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectLines(item, `${path}[${index}]`, out));
    return;
  }
  const row = value as Record<string, unknown>;
  const speaker = typeof row.speaker === "string" ? row.speaker : typeof row.speakerName === "string" ? row.speakerName : "";
  const speech = typeof row.speech === "string" ? row.speech : typeof row.dialogue === "string" ? row.dialogue : typeof row.text === "string" && speaker ? row.text : "";
  if (speaker && speech) {
    out.push({
      path,
      speaker,
      speech,
      lipsync: typeof row.lipsync === "boolean" ? row.lipsync : undefined,
      voiceId: typeof row.voiceId === "string" ? row.voiceId : undefined,
    });
  }
  for (const [key, child] of Object.entries(row)) collectLines(child, path ? `${path}.${key}` : key, out);
}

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
        select: { renderVersionNumber: true, isDefault: true, finalVideoUrl: true, cleanVideoUrl: true, versionNote: true },
        orderBy: { renderVersionNumber: "desc" },
      },
    },
  });

  const wallets = await prisma.studioWallet.findMany({
    where: { userId: { in: ["cmsnergcy0000ih04f3fl6ljp", "cmszybweq0000jl046b7qqvt5", "cmoez6kkh0000lb04f9emsa5f"] } },
  });

  const rasta = await prisma.studioCharacter.findUnique({
    where: { id: "cmxgs7euv001fkw08764lu15b" },
    include: { voiceHistory: { orderBy: { createdAt: "desc" }, take: 5 } },
  });

  const report = projects.map((project) => {
    const lines: Array<{ path: string; speaker: string; speech: string; lipsync?: boolean; voiceId?: string }> = [];
    collectLines(project.studioHandoffJson, "", lines);
    const unique = new Map<string, typeof lines[number]>();
    for (const line of lines) unique.set(`${line.speaker}|${line.speech}`, line);
    return {
      id: project.id,
      ownerId: project.ownerId,
      title: project.title,
      status: project.status,
      versions: project.renderVersions,
      lines: [...unique.values()],
    };
  });

  console.log(JSON.stringify({
    rasta: rasta && {
      id: rasta.id,
      ownerId: rasta.ownerId,
      voiceProfile: rasta.voiceProfile,
      voiceProvider: rasta.voiceProvider,
      voiceLanguage: rasta.voiceLanguage,
      voiceDescription: rasta.voiceDescription,
      voiceNotes: rasta.voiceNotes,
      voiceLock: rasta.voiceLock,
      voiceProfilesJson: rasta.voiceProfilesJson,
      history: rasta.voiceHistory,
    },
    wallets,
    projects: report,
  }, null, 2));
}

void main().finally(() => prisma.$disconnect());
