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

const ids = [
  "cmxuxfaxb0001dhqqz66jiq5v",
  "cmxuxflfu0005dhqq9e16he5i",
  "cmxuxj6n50001dhoi31whf53v",
  "cmxwnd2j000012jkshvl8ddgi",
  "cmxwnd2m000052jks28mqu4tr",
  "cmxwnd2ns00092jksgbjmam5l",
];

async function main() {
  const rows = await prisma.animationProject.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      title: true,
      ownerId: true,
      renderVersions: {
        where: { isDefault: true },
        select: { renderVersionNumber: true, finalVideoUrl: true, settingsSnapshot: true, versionNote: true },
      },
    },
  });
  for (const row of rows) {
    const version = row.renderVersions[0];
    const snap = (version?.settingsSnapshot ?? {}) as Record<string, unknown>;
    const pick = [
      "liveMasterUrl",
      "duration",
      "durationSeconds",
      "mobileUrl",
      "masterUrl",
      "last10Url",
      "endUrl",
      "voice",
      "cta",
      "productUrl",
      "previewVersion",
    ];
    const slim: Record<string, unknown> = {};
    for (const key of pick) if (key in snap) slim[key] = snap[key];
    console.log(JSON.stringify({
      id: row.id,
      title: row.title,
      ownerId: row.ownerId,
      version: version?.renderVersionNumber,
      finalVideoUrl: version?.finalVideoUrl,
      note: version?.versionNote,
      snap: slim,
    }));
  }
}

void main().finally(() => prisma.$disconnect());
