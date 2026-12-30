import assert from "node:assert/strict";
import { test } from "node:test";
import type { Prisma } from "@prisma/client";
import { runChatCapabilityTurn } from "./studio-chat-capability-client";
import { localMontageMedia, localMontageStatusText, type LocalMontageJobStatus } from "./studio-local-montage-status";

const request = {
  projectId: "private-project", sourceVersion: 2, message: "Zet de achtergrondmuziek zachter",
  capabilityId: "montage_local", confirmed: true,
};
const makeJob = (status: LocalMontageJobStatus["status"]): LocalMontageJobStatus => ({
  id: "job", projectId: request.projectId, status, stage: null, version: null,
  previewUrl: null, downloadUrl: null, code: null, queuedAt: new Date(0).toISOString(),
  startedAt: null, completedAt: null, measurements: null,
});

test("the confirmed revision returns immediately on acceptance without another planning call", async (t) => {
  const job = makeJob("queued");
  const fetchCalls: unknown[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    fetchCalls.push(JSON.parse(String(init.body)));
    return Response.json({ ok: true, queued: true, job, reply: localMontageStatusText(job, false) }, { status: 202 });
  });
  const result = await runChatCapabilityTurn(request);
  assert.equal(fetchCalls.length, 1);
  assert.equal((fetchCalls[0] as { sourceVersion: number }).sourceVersion, request.sourceVersion);
  assert.deepEqual(result?.job, job);
  assert.match(result?.reply ?? "", /wachtrij/);
});

test("a lost acknowledgement allows an exact retry, without assuming failure or a new base version", async (t) => {
  const bodies: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    bodies.push(String(init.body));
    if (bodies.length === 1) throw new TypeError("disconnected");
    const job = { ...makeJob("succeeded"), version: 3, ...localMontageMedia(request.projectId, 3) };
    return Response.json({ ok: true, job, reply: localMontageStatusText(job, false) });
  });
  const unavailable = await runChatCapabilityTurn(request);
  assert.equal(unavailable?.retryable, true);
  assert.match(unavailable?.reply ?? "", /geen ontvangstbevestiging/);
  const resumed = await runChatCapabilityTurn(request);
  assert.equal(bodies[0], bodies[1]);
  assert.equal(resumed?.job?.version, 3);
  assert.match(resumed?.job?.downloadUrl ?? "", /id=3&download=1$/);
});

test("a local montage proposal does not enqueue before approval, even with a zero-HC quote", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ ok: true, plan: { capability: { id: "montage_local" }, hc: 0 } }));
  const proposal = await runChatCapabilityTurn({ message: "Maak een montage uit mijn clips", projectId: request.projectId, assetIds: ["clip"] });
  assert.equal(mock.mock.callCount(), 1);
  assert.equal(proposal?.pending?.hc, 0);
  assert.equal(proposal?.job, undefined);
});

test("status distinguishes progress and a stale source from successful private delivery", () => {
  assert.match(localMontageStatusText({ ...makeJob("processing"), stage: "storage" }, false), /slaat je privéversie op/);
  assert.match(localMontageStatusText({ ...makeJob("failed"), code: "STALE_REVIEW_VERSION" }, false), /nieuw voorstel/);
  assert.match(localMontageStatusText({ ...makeJob("succeeded"), version: 3 }, false), /Privéversie 3.*0 HC/);
});

test("the persistent status lookup scopes project and job to their authenticated owner", async (t) => {
  const { LOCAL_MONTAGE_ADAPTER, readLocalMontageJob } = await import("@/server/studio/local-montage-queue");
  const lookup = t.mock.fn(async ({ where }: Prisma.StudioGenerationJobFindFirstArgs) => {
    assert.equal(where?.storyboardId, request.projectId);
    assert.equal(where?.providerAdapter, LOCAL_MONTAGE_ADAPTER);
    if (where?.ownerId !== "owner") return null;
    return {
      id: "job", storyboardId: request.projectId, status: "succeeded", metadataJson: { version: 3 },
      createdAt: new Date(0), startedAt: new Date(1000), completedAt: new Date(2000), errorCode: "", failedAt: null,
      attempt: 1, maxAttempts: 2,
    };
  });
  assert.equal(await readLocalMontageJob("another-owner", request.projectId, "job", lookup), null);
  const resumed = await readLocalMontageJob("owner", request.projectId, undefined, lookup);
  assert.equal(resumed?.status, "succeeded");
  assert.equal(resumed?.version, 3);
  assert.equal(lookup.mock.callCount(), 2);
});
