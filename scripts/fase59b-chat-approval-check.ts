/**
 * Unpaid chat persistence and approval checks.
 * Does not start live LLM, paid generation, motion or HC.
 */

import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { prisma } from "../src/lib/prisma";
import { signReviewToken } from "../src/server/studio/live-notification-store";

const BASE = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3010";
const PROJECT_ID = "cmxuxj6n50001dhoi31whf53v";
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

function sessionCookie(): string {
  const secret = process.env.AUTH_SECRET ?? "dev-auth-secret-change-me";
  const body = Buffer.from(JSON.stringify({
    userId: OWNER_ID,
    nonce: randomBytes(8).toString("hex"),
  }), "utf8").toString("base64url");
  return `${body}.${createHmac("sha256", secret).update(body).digest("hex")}`;
}

async function api(path: string, init?: RequestInit) {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      cookie: `studio_session=${sessionCookie()}`,
      ...(init?.headers ?? {}),
    },
  });
  const body = await response.json().catch(() => null);
  return { status: response.status, body };
}

async function main() {
  loadEnvFile(".env");
  loadEnvFile(".env.local");
  const first = await api("/api/studio/customer-chat-draft", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: "Fase59 chatproef bakkerij",
      messages: ["Ik heb een bakkerij en wil meer klanten."],
      live: false,
    }),
  });
  const projectId = first.body?.projectId as string | undefined;
  const follow = projectId
    ? await api("/api/studio/customer-chat-draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId,
        messages: ["Ik heb een bakkerij en wil meer klanten.", "Maak het einde grappiger en laat mijn medewerker de laatste zin zeggen."],
        live: false,
      }),
    })
    : { status: 0, body: null };
  const restored = projectId
    ? await api(`/api/studio/customer-chat-draft?projectId=${encodeURIComponent(projectId)}`)
    : { status: 0, body: null };
  const latest = await api("/api/studio/customer-chat-draft");
  const token = signReviewToken({ ownerId: OWNER_ID, projectId: PROJECT_ID, stage: "preproduction", version: 9 });
  const stale = signReviewToken({ ownerId: OWNER_ID, projectId: PROJECT_ID, stage: "preproduction", version: 8 });
  const review = await api(`/api/studio/customer-approval?projectId=${encodeURIComponent(PROJECT_ID)}&token=${encodeURIComponent(token)}`);
  const staleReview = await api(`/api/studio/customer-approval?projectId=${encodeURIComponent(PROJECT_ID)}&token=${encodeURIComponent(stale)}`);
  const blocked = await api("/api/studio/customer-approval", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId: PROJECT_ID, stage: "first", token, costConfirmed: true, version: 9 }),
  });
  const duplicate = await api("/api/studio/customer-approval", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectId: PROJECT_ID, stage: "first", token, costConfirmed: true, version: 9 }),
  });
  const jobs = await prisma.studioGenerationJob.findMany({
    where: { ownerId: OWNER_ID, capability: "LIVE_PRODUCTION" },
    orderBy: { updatedAt: "desc" },
    take: 5,
    select: { id: true, status: true, errorCode: true, updatedAt: true },
  });
  const summary = {
    chatFirstStatus: first.status,
    chatLive: first.body?.live ?? null,
    chatProviderCalls: first.body?.providerCalls ?? null,
    chatProjectId: projectId ?? null,
    chatSummary: first.body?.draft?.summary ?? null,
    chatScenes: first.body?.draft?.scenes?.length ?? 0,
    followSpeaker: follow.body?.draft?.scenes?.at?.(-1)?.speaker ?? follow.body?.draft?.scenes?.[follow.body?.draft?.scenes?.length - 1]?.speaker ?? null,
    restoredSummary: restored.body?.draft?.summary ?? null,
    latestProjectId: latest.body?.projectId ?? latest.body?.draft?.projectId ?? null,
    reviewStatus: review.status,
    reviewVersion: review.body?.currentVersion ?? null,
    qcBlocked: review.body?.qcBlocked ?? null,
    staleLink: staleReview.body?.staleLink ?? null,
    approvalBlockedStatus: blocked.status,
    approvalBlockedCode: blocked.body?.code ?? null,
    duplicateStatus: duplicate.status,
    jobs,
    paidStarted: false,
  };
  writeFileSync("/tmp/fase59-chat-approval.json", JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  await prisma.$disconnect();
}

void main();
