import { createHash } from "node:crypto";
import type { Prisma, StudioGenerationJob } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { LIVE_PRODUCTION_CAPABILITY } from "@/lib/studio-live-queue";
import { localMontageMedia, localMontageStatusText, type LocalMontageJobStatus, type LocalMontageMeasurements, type LocalMontageStage } from "@/lib/studio-local-montage-status";
import { parseLiveCaptionEdit } from "@/lib/studio-live-caption-revision";
import { parseLiveTimelineEdit, planLiveTimelineEdit } from "@/lib/studio-live-timeline-edit";
import { planOwnedMontage, type OwnedMontageRequest } from "@/lib/studio-owned-montage";
import { capabilityHc } from "@/lib/studio-universal-capability-registry";
import { assertRegisteredExecutableCapability } from "@/lib/studio-universal-director";
import { assertLiveReleaseCompatible } from "@/server/studio/live-release-gate";
import { finishLiveCaptionRevision, finishLiveMontage, readLiveProductionState } from "@/server/studio/live-montage-job";
import { finishOwnedMontage } from "@/server/studio/owned-montage-job";
import { parseEditorWork, type EditorWork } from "@/lib/studio-production-editor";
import { editorHc, editorQuoteHash, quoteStudioEditor } from "@/server/studio/production-editor";

export const LOCAL_MONTAGE_ADAPTER = "studio-local-montage";
type Request = { kind: "initial"; montage: OwnedMontageRequest } |
  { kind: "caption" | "timeline"; sourceVersion: number; instruction: string } |
  { kind: "editor"; work: EditorWork; mode: "timeline" | "captions"; quoteHash: string };
type Metadata = { queuedAt?: string; stage?: LocalMontageStage; version?: number; measurements?: LocalMontageMeasurements };
type StatusRow = Pick<StudioGenerationJob, "id" | "storyboardId" | "status" | "metadataJson" | "errorCode" |
  "createdAt" | "startedAt" | "completedAt" | "failedAt" | "attempt" | "maxAttempts">;
export type LocalMontageProgress = {
  stage: (stage: LocalMontageStage) => Promise<void>;
  saved: (tx: Prisma.TransactionClient, version: number, measurements: LocalMontageMeasurements) => Promise<void>;
};

const publicErrors = new Set([
  "STALE_REVIEW_VERSION", "CAPTION_TEXT_NOT_UNIQUE", "CAPTIONS_SOURCE_MISSING", "TIMELINE_SOURCE_UNAVAILABLE",
  "MONTAGE_SOURCE_UNAVAILABLE", "MONTAGE_NEW_DRAFT_REQUIRED", "MONTAGE_SOURCE_CHANGED", "MONTAGE_MUSIC_RIGHTS_REQUIRED",
  "CAPTION_TEXT_TOO_LONG", "EDITOR_NO_CHANGES", "QUOTE_CHANGED",
]);
const canRetry = (job: StatusRow) => job.status === "failed" && job.attempt < job.maxAttempts &&
  ["LOCAL_MONTAGE_FAILED", "LOCAL_MONTAGE_INTERRUPTED"].includes(job.errorCode);

function serialize(job: StatusRow): LocalMontageJobStatus {
  const meta = job.metadataJson as Metadata | null;
  const status = job.status === "generating" ? "processing" : job.status === "succeeded" || job.status === "failed" ? job.status : "queued";
  const version = status === "succeeded" ? meta?.version ?? null : null;
  return {
    id: job.id, projectId: job.storyboardId!, status, version, stage: status === "processing" ? meta?.stage ?? null : null,
    ...(version ? localMontageMedia(job.storyboardId!, version) : { previewUrl: null, downloadUrl: null }),
    code: status === "failed" ? job.errorCode : null,
    retryable: canRetry(job),
    measurements: status === "succeeded" ? meta?.measurements ?? null : null,
    queuedAt: meta?.queuedAt ?? job.createdAt.toISOString(), startedAt: job.startedAt?.toISOString() ?? null,
    completedAt: (job.completedAt ?? job.failedAt)?.toISOString() ?? null,
  };
}

export async function readLocalMontageJob(ownerId: string, projectId?: string, jobId?: string,
  find: (query: Prisma.StudioGenerationJobFindFirstArgs) => Promise<StatusRow | null> = (query) => prisma.studioGenerationJob.findFirst(query)) {
  const job = await find({
    where: { ownerId, storyboardId: projectId, id: jobId, capability: LIVE_PRODUCTION_CAPABILITY, providerAdapter: LOCAL_MONTAGE_ADAPTER },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return job ? serialize(job) : null;
}

export async function retryLocalMontageJob(ownerId: string, jobId: string) {
  const where = { id: jobId, ownerId, capability: LIVE_PRODUCTION_CAPABILITY, providerAdapter: LOCAL_MONTAGE_ADAPTER };
  const job = await prisma.studioGenerationJob.findFirst({ where });
  if (!job) throw new Error("JOB_NOT_FOUND");
  if (!canRetry(job)) return serialize(job);
  const input = job.inputSnapshotJson as Request | null;
  if (!job.storyboardId || !input) throw new Error("JOB_NOT_FOUND");
  const project = await prisma.animationProject.findFirst({
    where: { ownerId, id: job.storyboardId },
    select: { studioHandoffJson: true, status: true },
  });
  if (!project) throw new Error("JOB_NOT_FOUND");
  const live = readLiveProductionState(project.studioHandoffJson);
  if (input.kind === "initial" ? live || !["draft", "concept"].includes(project.status)
    : !live || !["completed", "awaiting_final_approval"].includes(live.status) ||
      live.previewVersion !== (input.kind === "editor" ? input.work.activeVersion : input.sourceVersion)) {
    throw new Error("STALE_REVIEW_VERSION");
  }
  await assertLiveReleaseCompatible({ localMontageQueue: true });
  await prisma.studioGenerationJob.updateMany({
    where: { ...where, status: "failed", attempt: job.attempt },
    data: { status: "queued", startedAt: null, failedAt: null, errorCode: "", metadataJson: { queuedAt: new Date().toISOString() } },
  });
  return serialize(await prisma.studioGenerationJob.findFirstOrThrow({ where }));
}

export async function enqueueLocalMontage(ownerId: string, projectId: string, input: Request) {
  const project = await prisma.animationProject.findFirst({
    where: { id: projectId, ownerId },
    select: { studioHandoffJson: true, status: true },
  });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  const normalized = input.kind === "editor" ? parseEditorWork(input.work) : input.kind === "initial" ? planOwnedMontage(input.montage) :
    input.kind === "caption" ? parseLiveCaptionEdit(input.instruction) : parseLiveTimelineEdit(input.instruction);
  if (!normalized) throw new Error("INVALID_MONTAGE_INPUT");
  if (input.kind === "editor") {
    const work = parseEditorWork(normalized);
    if (editorQuoteHash(projectId, work, editorHc(input.mode)) !== input.quoteHash) throw new Error("QUOTE_CHANGED");
    input = { ...input, work };
  }
  const inputHash = createHash("sha256").update(JSON.stringify([input.kind, normalized])).digest("hex");
  // An exact approval retry reuses this job, even after the source version advances.
  const idempotencyKey = `local-montage:${projectId}:${input.kind === "initial" ? 0 : input.kind === "editor" ? input.work.sourceVersion : input.sourceVersion}:${inputHash}`;
  const identity = { ownerId, idempotencyKey };
  const unique = { ownerId_idempotencyKey: identity };
  const respond = (row: StudioGenerationJob) => {
    const job = serialize(row);
    return { ok: true as const, queued: job.status === "queued" || job.status === "processing", projectId, job,
      reply: localMontageStatusText(job, false), previewUrl: job.previewUrl, downloadUrl: job.downloadUrl,
      chargedHc: 0, hcReserved: 0, hcConsumed: 0, providerCalls: 0, paidStarted: false };
  };
  const existing = await prisma.studioGenerationJob.findUnique({ where: unique });
  if (existing) return respond(existing);
  const live = readLiveProductionState(project.studioHandoffJson);
  if (input.kind === "initial") {
    if (live || !["draft", "concept"].includes(project.status)) throw new Error("MONTAGE_NEW_DRAFT_REQUIRED");
  } else if (input.kind === "editor") {
    const quote = await quoteStudioEditor(ownerId, projectId, input.work);
    if (quote.hash !== input.quoteHash || quote.mode !== input.mode) throw new Error("QUOTE_CHANGED");
    if (quote.hc !== 0) throw new Error("FREE_MONTAGE_PRICE_REQUIRED");
  } else {
    if (!live || !["completed", "awaiting_final_approval"].includes(live.status) || !input.sourceVersion || live.previewVersion !== input.sourceVersion) {
      throw new Error("STALE_REVIEW_VERSION");
    }
    if (input.kind === "timeline") {
      const edit = parseLiveTimelineEdit(input.instruction)!;
      if (!planLiveTimelineEdit(live, edit).ok) throw new Error("TIMELINE_SOURCE_UNAVAILABLE");
    } else if (!live.srt || !live.brandedUrl) throw new Error("CAPTIONS_SOURCE_MISSING");
  }
  if (input.kind !== "editor" && capabilityHc(assertRegisteredExecutableCapability(input.kind === "caption" ? "text_layers_local" : "montage_local")) !== 0) {
    throw new Error("FREE_MONTAGE_PRICE_REQUIRED");
  }
  await assertLiveReleaseCompatible({ localMontageQueue: true });
  const job = await prisma.studioGenerationJob.upsert({
    where: unique,
    update: {},
    create: { ...identity, inputHash, storyboardId: projectId, capability: LIVE_PRODUCTION_CAPABILITY,
      actionType: "montage_local", providerAdapter: LOCAL_MONTAGE_ADAPTER, executionMode: "local_process",
      status: "queued", maxAttempts: 3, inputSnapshotJson: input as Prisma.InputJsonValue },
  }).catch(async (error: unknown) => {
    if (!(error && typeof error === "object" && "code" in error && error.code === "P2002")) throw error;
    return prisma.studioGenerationJob.findUniqueOrThrow({ where: unique });
  });
  return respond(job);
}

export async function runLocalMontageJob(job: StudioGenerationJob) {
  const input = job.inputSnapshotJson as Request | null;
  const projectId = job.storyboardId;
  const attempt = job.attempt + 1;
  const lease = { id: job.id, status: "generating", attempt };
  const queuedAt = (job.metadataJson as Metadata | null)?.queuedAt ?? job.createdAt.toISOString();
  const saved = async (tx: Pick<Prisma.TransactionClient, "studioGenerationJob">, version: number, measurements?: LocalMontageMeasurements) => {
    const result = await tx.studioGenerationJob.updateMany({ where: lease, data: {
      status: "succeeded", completedAt: new Date(), errorCode: "",
      metadataJson: { queuedAt, version, ...(measurements ? { measurements } : {}) },
    } });
    if (result.count !== 1) throw new Error("LOCAL_MONTAGE_LEASE_LOST");
  };
  const progress: LocalMontageProgress = {
    stage: async (stage) => {
      const result = await prisma.studioGenerationJob.updateMany({ where: lease, data: { metadataJson: { queuedAt, stage } } });
      if (result.count !== 1) throw new Error("LOCAL_MONTAGE_LEASE_LOST");
    },
    saved,
  };
  try {
    if (!input || !projectId) throw new Error("INVALID_MONTAGE_INPUT");
    const hc = input.kind === "editor" ? editorHc(input.mode) :
      capabilityHc(assertRegisteredExecutableCapability(input.kind === "caption" ? "text_layers_local" : "montage_local"));
    if (hc !== 0) throw new Error("FREE_MONTAGE_PRICE_REQUIRED");
    await progress.stage("sources");
    const caption = input.kind === "caption" ? parseLiveCaptionEdit(input.instruction) : null;
    if (input.kind === "caption" && !caption) throw new Error("INVALID_MONTAGE_INPUT");
    const live = input.kind === "editor"
      ? input.mode === "captions"
        ? (await finishLiveCaptionRevision({ userId: job.ownerId, projectId, instruction: { changes: input.work.changes },
          sourceVersion: input.work.sourceVersion, progress })).live
        : await finishLiveMontage({ userId: job.ownerId, projectId, previewKind: "final", forceNewVersion: true, reuseOnly: true,
          timelineRevision: input.work, progress })
      : input.kind === "initial" ? await finishOwnedMontage(job.ownerId, projectId, input.montage, progress)
        : caption ? (await finishLiveCaptionRevision({ userId: job.ownerId, projectId, instruction: caption, sourceVersion: input.sourceVersion, progress })).live
          : await finishLiveMontage({ userId: job.ownerId, projectId, previewKind: "final", forceNewVersion: true, reuseOnly: true,
            timelineRevision: { instruction: input.instruction, sourceVersion: input.sourceVersion }, progress });
    // A no-op doesn't have a version transaction; complete it under the same lease.
    if (live.previewVersion) await prisma.studioGenerationJob.updateMany({ where: lease, data: {
      status: "succeeded", completedAt: new Date(), errorCode: "", metadataJson: { queuedAt, version: live.previewVersion },
    } });
    else throw new Error("OWNED_MONTAGE_NOT_SAVED");
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "LOCAL_MONTAGE_LEASE_LOST") return;
    console.warn("[studio-local-montage] attempt failed", {
      jobId: job.id, attempt, kind: input?.kind,
      code: publicErrors.has(code) || /^FINAL_QC_FAILED:(?:export-[a-z-]+,?)+$/.test(code) ? code : "LOCAL_MONTAGE_FAILED",
    });
    await prisma.studioGenerationJob.updateMany({ where: lease, data: {
      status: "failed", failedAt: new Date(), errorCode: publicErrors.has(code) ? code : "LOCAL_MONTAGE_FAILED",
    } });
  }
}
