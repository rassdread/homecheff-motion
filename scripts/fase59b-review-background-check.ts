import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "../src/lib/prisma";
import { enqueueLiveProduction, processLiveProductionQueue } from "../src/server/studio/live-production-queue";
import { signReviewToken } from "../src/server/studio/live-notification-store";
import { shouldSendReadyNotice } from "../src/lib/studio-live-notifications";

const BASE = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3010";
const OWNER_ID = "cmsnergcy0000ih04f3fl6ljp";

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
  const fixtures = JSON.parse(readFileSync("/tmp/fase59-approval-fixtures.json", "utf8")) as { firstId: string; secondId: string };
  const firstToken = signReviewToken({ ownerId: OWNER_ID, projectId: fixtures.firstId, stage: "preproduction", version: 9 });
  const secondToken = signReviewToken({ ownerId: OWNER_ID, projectId: fixtures.secondId, stage: "final", version: 9 });
  const firstReview = await api(`/api/studio/customer-approval?projectId=${encodeURIComponent(fixtures.firstId)}&token=${encodeURIComponent(firstToken)}`);
  const secondReview = await api(`/api/studio/customer-approval?projectId=${encodeURIComponent(fixtures.secondId)}&token=${encodeURIComponent(secondToken)}`);
  const firstBlocked = await api("/api/studio/customer-approval", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId: fixtures.firstId, stage: "first", token: firstToken, costConfirmed: true, version: 9 }),
  });
  const change = await api("/api/studio/customer-approval", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId: fixtures.firstId, stage: "change", token: firstToken, instruction: "Maak de eindpose iets ruimer." }),
  });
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
  const queued = await enqueueLiveProduction({
    ownerId: OWNER_ID,
    email: null,
    role: "user",
    projectId: fixtures.firstId,
    quoteHash: "fase59-background",
    phase: "preproduction",
    messages: ["Achtergrondtest zonder browser"],
    title: "Fase59 eerste klantcontrole",
  });
  const processed = await processLiveProductionQueue(1);
  const job = await prisma.studioGenerationJob.findUnique({ where: { id: queued.jobId }, select: { status: true, errorCode: true } });
  const summary = {
    firstReview: { status: firstReview.status, version: firstReview.body?.currentVersion, qcBlocked: firstReview.body?.qcBlocked, preview: Boolean(firstReview.body?.previewUrl) },
    secondReview: { status: secondReview.status, version: secondReview.body?.currentVersion, liveStatus: secondReview.body?.live?.status, preview: Boolean(secondReview.body?.previewUrl) },
    firstBlocked: { status: firstBlocked.status, code: firstBlocked.body?.code },
    change: { status: change.status, ok: change.body?.ok, requests: change.body?.live?.changeRequests ?? null },
    secondApprove: { status: secondApprove.status, ok: secondApprove.body?.ok, liveStatus: secondApprove.body?.status ?? secondApprove.body?.live?.status },
    secondAgain: { status: secondAgain.status, code: secondAgain.body?.code },
    readyNoticeBlocked: shouldSendReadyNotice({ kind: "preproduction_ready", internalQcPassed: false, incomplete: false, rejected: false, qcNeedsReview: true }) === false,
    background: { queued: queued.jobId, processed, job },
    paidStarted: false,
  };
  writeFileSync("/tmp/fase59-review-background.json", JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  await prisma.$disconnect();
}

void main();
