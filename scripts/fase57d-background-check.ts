import { readFileSync } from "node:fs";
import { prisma } from "../src/lib/prisma";
import { readLiveProductionState } from "../src/server/studio/live-montage-job";
import { listNotifications, listSimulatedMail, reviewTokenIsStale, signReviewToken } from "../src/server/studio/live-notification-store";
import { resumeAfterInterruption, liveJobKey } from "../src/lib/studio-live-queue";
import { shouldSendReadyNotice } from "../src/lib/studio-live-notifications";
import { paidLiveGenerationAllowed } from "../src/lib/studio-live-paid-gate";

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
  const projectId = "cmxuxj6n50001dhoi31whf53v";
  const ownerId = "cmsnergcy0000ih04f3fl6ljp";
  const project = await prisma.animationProject.findFirst({
    where: { id: projectId },
    select: { studioHandoffJson: true, ownerId: true },
  });
  const state = readLiveProductionState(project?.studioHandoffJson);
  const jobs = await prisma.studioGenerationJob.findMany({
    where: { ownerId, capability: "LIVE_PRODUCTION" },
    select: { id: true, status: true, capability: true, attempt: true, updatedAt: true, errorCode: true, metadataJson: true },
    orderBy: { updatedAt: "desc" },
    take: 12,
  });
  const notices = (await listNotifications(ownerId)).filter((item) => item.projectId === projectId);
  const mail = (await listSimulatedMail(ownerId)).filter((item) => item.href.includes(projectId));
  const stale = signReviewToken({ ownerId, projectId, stage: "preproduction", version: 6 });
  const current = signReviewToken({ ownerId, projectId, stage: "preproduction", version: 8 });
  const resumed = resumeAfterInterruption([{
    id: "sim",
    ownerId,
    projectId,
    phase: "preproduction",
    status: "running",
    idempotencyKey: liveJobKey(projectId, "preproduction", state?.quoteHash ?? "q"),
    lockedAt: new Date(Date.now() - 120_000).toISOString(),
    attempt: 1,
  }]);
  console.log(JSON.stringify({
    previewVersion: state?.previewVersion,
    status: state?.status,
    firstApproval: state?.firstApproval ?? null,
    internalQcPassed: state?.internalQcPassed ?? null,
    hcReserved: state?.hcReserved ?? 0,
    hcConsumed: state?.hcConsumed ?? 0,
    paidMotion: paidLiveGenerationAllowed("motion"),
    paidPlate: paidLiveGenerationAllowed("plate"),
    jobs,
    noticeCount: notices.length,
    latestNotice: notices[0] ? { kind: notices[0].kind, href: notices[0].href, createdAt: notices[0].createdAt } : null,
    v8Notices: notices.filter((item) => item.href.includes("version=8")).length,
    mailSimulated: mail.every((item) => item.simulated === true),
    mailCount: mail.length,
    stale6: reviewTokenIsStale(stale, 8),
    current8: reviewTokenIsStale(current, 8),
    readyWithoutQc: shouldSendReadyNotice({ kind: "preproduction_ready", internalQcPassed: false, incomplete: true, rejected: false }),
    resumedStatus: resumed[0]?.status,
    emailProvider: {
      resend: Boolean(process.env.RESEND_API_KEY),
      smtp: Boolean(process.env.SMTP_URL || process.env.EMAIL_SERVER),
    },
  }, null, 2));
}

void main().finally(() => prisma.$disconnect());
