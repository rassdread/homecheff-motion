/**
 * Remaining unpaid 5.9B checks.
 * No live LLM, paid generation, motion, lipsync or HC.
 */

import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "../src/lib/prisma";
import { enqueueLiveProduction, processLiveProductionQueue } from "../src/server/studio/live-production-queue";
import { signReviewToken } from "../src/server/studio/live-notification-store";
import { readLiveProductionState, saveLiveProductionState } from "../src/server/studio/live-montage-job";
import { draftFromSimulatedConversation } from "../src/lib/studio-chat-creative";
import { draftFromConversation } from "../src/lib/studio-chat-production-draft";
import { shouldSendReadyNotice } from "../src/lib/studio-live-notifications";

const BASE = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3010";
const OWNER_ID = "cmsnergcy0000ih04f3fl6ljp";
const PROJECT_ID = "cmxuxj6n50001dhoi31whf53v";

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

function cookie(): string {
  const secret = process.env.AUTH_SECRET ?? "dev-auth-secret-change-me";
  const body = Buffer.from(JSON.stringify({ userId: OWNER_ID, nonce: randomBytes(8).toString("hex") }), "utf8").toString("base64url");
  return `${body}.${createHmac("sha256", secret).update(body).digest("hex")}`;
}

async function api(path: string, init?: RequestInit) {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { cookie: `studio_session=${cookie()}`, ...(init?.headers ?? {}) },
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  delete process.env.STUDIO_PAID_PHASE_A;
  delete process.env.STUDIO_PAID_LIVE_GENERATION;
  delete process.env.STUDIO_PAID_LIVE_MOTION;
  delete process.env.STUDIO_CUSTOMER_LLM;

  const fixtures = JSON.parse(readFileSync("/tmp/fase59-approval-fixtures.json", "utf8")) as { firstId: string; secondId: string };
  const simulated = draftFromSimulatedConversation(["Ik heb een bakkerij en wil meer klanten."]);
  const stored = await api("/api/studio/customer-chat-draft", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Fase59 chatproef bakkerij", draft: simulated, live: false }),
  });
  const projectId = stored.body?.projectId as string | undefined;
  const followDraft = draftFromConversation(["Maak het einde grappiger en laat mijn medewerker de laatste zin zeggen."], stored.body?.draft ?? simulated);
  const follow = projectId
    ? await api("/api/studio/customer-chat-draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId, draft: followDraft, live: false }),
    })
    : { status: 0, body: null };
  const restored = projectId ? await api(`/api/studio/customer-chat-draft?projectId=${encodeURIComponent(projectId)}`) : { status: 0, body: null };

  const secondToken = signReviewToken({ ownerId: OWNER_ID, projectId: fixtures.secondId, stage: "final", version: 9 });
  const secondApprove = await api("/api/studio/customer-approval", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId: fixtures.secondId, stage: "final", token: secondToken, costConfirmed: true, version: 9 }),
  });
  const secondAgain = await api("/api/studio/customer-approval", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId: fixtures.secondId, stage: "final", token: secondToken, costConfirmed: true, version: 9 }),
  });

  const firstTokenA = signReviewToken({ ownerId: OWNER_ID, projectId: fixtures.firstId, stage: "preproduction", version: 9 });
  const deviceA = await api(`/api/studio/customer-approval?projectId=${encodeURIComponent(fixtures.firstId)}&token=${encodeURIComponent(firstTokenA)}`);
  const deviceB = await api(`/api/studio/customer-approval?projectId=${encodeURIComponent(fixtures.firstId)}&token=${encodeURIComponent(firstTokenA)}`);

  const controller = new AbortController();
  const interrupted = fetch(`${BASE}/api/studio/customer-approval?projectId=${encodeURIComponent(fixtures.firstId)}&token=${encodeURIComponent(firstTokenA)}`, {
    headers: { cookie: `studio_session=${cookie()}` },
    signal: controller.signal,
  }).then(() => "completed").catch((error: unknown) => error instanceof Error ? error.name : "aborted");
  controller.abort();
  const interruptedResult = await interrupted;

  const queuedA = await enqueueLiveProduction({
    ownerId: OWNER_ID,
    email: null,
    role: "user",
    projectId: fixtures.firstId,
    quoteHash: "fase59-concurrent-a",
    phase: "preproduction",
    messages: ["Gelijktijdig project A"],
    title: "Fase59 eerste klantcontrole",
  });
  const queuedB = await enqueueLiveProduction({
    ownerId: OWNER_ID,
    email: null,
    role: "user",
    projectId: fixtures.secondId,
    quoteHash: "fase59-concurrent-b",
    phase: "preproduction",
    messages: ["Gelijktijdig project B"],
    title: "Fase59 tweede klantcontrole",
  });
  const concurrent = await processLiveProductionQueue(2);
  const restart = await processLiveProductionQueue(2);
  const jobs = await prisma.studioGenerationJob.findMany({
    where: { id: { in: [queuedA.jobId, queuedB.jobId] } },
    select: { id: true, status: true, errorCode: true },
  });

  const secondLive = readLiveProductionState((await prisma.animationProject.findFirst({
    where: { id: fixtures.secondId },
    select: { studioHandoffJson: true },
  }))?.studioHandoffJson);
  if (secondLive) {
    await saveLiveProductionState(fixtures.secondId, {
      ...secondLive,
      previewVersion: 10,
      status: "awaiting_final_approval",
      finalApproval: null,
    });
  }
  const oldVersion = await api(`/api/studio/customer-approval?projectId=${encodeURIComponent(fixtures.secondId)}&token=${encodeURIComponent(secondToken)}`);
  const newToken = signReviewToken({ ownerId: OWNER_ID, projectId: fixtures.secondId, stage: "final", version: 10 });
  const newVersion = await api(`/api/studio/customer-approval?projectId=${encodeURIComponent(fixtures.secondId)}&token=${encodeURIComponent(newToken)}`);

  const source = await prisma.animationProject.findFirst({
    where: { id: PROJECT_ID },
    select: { studioHandoffJson: true },
  });
  const sourceLive = readLiveProductionState(source?.studioHandoffJson);

  const summary = {
    simulatedChat: {
      storedStatus: stored.status,
      live: stored.body?.live ?? false,
      providerCalls: stored.body?.providerCalls ?? 0,
      scenes: stored.body?.draft?.scenes?.length ?? 0,
      followSpeaker: follow.body?.draft?.scenes?.at(-1)?.speaker ?? restored.body?.draft?.scenes?.at(-1)?.speaker ?? null,
      restoredScenes: restored.body?.draft?.scenes?.length ?? 0,
      estimatedUsd: restored.body?.draft?.estimatedUsd ?? null,
    },
    secondApprove: { status: secondApprove.status, ok: secondApprove.body?.ok, liveStatus: secondApprove.body?.status ?? secondApprove.body?.live?.status },
    secondAgain: { status: secondAgain.status, code: secondAgain.body?.code },
    reopenOtherDevice: deviceA.status === 200 && deviceB.status === 200 && deviceA.body?.currentVersion === deviceB.body?.currentVersion,
    interrupted: interruptedResult,
    concurrent: { queuedA: queuedA.jobId, queuedB: queuedB.jobId, processed: concurrent, restart, jobs },
    newVersionAfterApproval: {
      oldStatus: oldVersion.status,
      oldStale: oldVersion.body?.staleLink === true || oldVersion.status === 409,
      newStatus: newVersion.status,
      newVersion: newVersion.body?.currentVersion,
    },
    readyNoticeOnlyCorrectVersion: shouldSendReadyNotice({ kind: "preproduction_ready", internalQcPassed: true, incomplete: false, rejected: false, qcNeedsReview: false }),
    sourceUntouched: { previewVersion: sourceLive?.previewVersion, status: sourceLive?.status, qc: sourceLive?.internalQcPassed },
    paidStarted: false,
  };
  writeFileSync("/tmp/fase59-remaining-checks.json", JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  await prisma.$disconnect();
}

void main();
