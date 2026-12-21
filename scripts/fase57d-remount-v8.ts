import { readFileSync } from "node:fs";
import { finishLiveMontage } from "../src/server/studio/live-montage-job";
import { prisma } from "../src/lib/prisma";
import { publishStudioNotification } from "../src/server/studio/live-notification-store";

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
  if (process.env.STUDIO_PAID_PHASE_A === "1" || process.env.STUDIO_PAID_LIVE_MOTION === "1") {
    throw new Error("PAID_GATES_MUST_STAY_CLOSED");
  }
  const done = await finishLiveMontage({
    userId: "cmsnergcy0000ih04f3fl6ljp",
    projectId: "cmxuxj6n50001dhoi31whf53v",
    previewKind: "storyboard",
    force: true,
    forceNewVersion: false,
    versionNote: "Voorproductie versie 8: muziekcontinuïteit, mix en eindkaart",
  });
  const notice = await publishStudioNotification({
    ownerId: "cmsnergcy0000ih04f3fl6ljp",
    email: "admin@homecheff.eu",
    projectId: "cmxuxj6n50001dhoi31whf53v",
    kind: "preproduction_ready",
    eventKey: `cmxuxj6n50001dhoi31whf53v:awaiting_first_approval:${done.quoteHash}:${done.previewVersion ?? 8}`,
    internalQcPassed: done.internalQcPassed === true,
    incomplete: false,
    rejected: false,
    previewVersion: done.previewVersion,
  });
  console.log(JSON.stringify({
    status: done.status,
    previewVersion: done.previewVersion,
    fullUrl: done.fullUrl,
    audioMasterUrl: done.audioMasterUrl,
    standaloneMusicUrl: done.standaloneMusicUrl,
    firstApproval: done.firstApproval ?? null,
    internalQcPassed: done.internalQcPassed,
    noticeCreated: notice.created,
    noticeHref: notice.notification?.href ?? null,
  }, null, 2));
}

void main().finally(() => prisma.$disconnect());
