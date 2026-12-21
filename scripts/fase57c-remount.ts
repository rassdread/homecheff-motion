import { readFileSync } from "node:fs";
import { finishLiveMontage } from "../src/server/studio/live-montage-job";
import { prisma } from "../src/lib/prisma";

function loadEnvFile(file: string) {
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
  const done = await finishLiveMontage({
    userId: "cmsnergcy0000ih04f3fl6ljp",
    projectId: "cmxuxj6n50001dhoi31whf53v",
    previewKind: "storyboard",
    force: true,
    forceNewVersion: true,
    versionNote: "Voorlopige storyboardvideo",
  });
  console.log(JSON.stringify({ status: done.status, previewVersion: done.previewVersion, fullUrl: done.fullUrl, internalQcPassed: done.internalQcPassed }));
  await prisma.$disconnect();
}

void main();
