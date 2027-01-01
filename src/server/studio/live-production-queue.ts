/**
 * Persistent live production jobs.
 * The worker claims queued work. Browser polling only reads status.
 */

import { prisma } from "@/lib/prisma";
import { canClaimJob, concurrencyLimit, LIVE_PRODUCTION_CAPABILITY, liveJobKey, liveProductionClaimData, STALE_LOCK_MS } from "@/lib/studio-live-queue";
import { notifyStudioProductionStart } from "@/server/acquisition/notify-studio-production-start";
import { advanceLiveProduction, readLiveProduction } from "@/server/studio/customer-live-production";
import { recordOrchestrationCost } from "@/server/studio/live-cost-recorder";
import { paidLiveGenerationAllowed } from "@/lib/studio-live-paid-gate";
import { enterPaidActor } from "@/lib/studio-paid-actor";
import { assertLiveReleaseCompatible } from "@/server/studio/live-release-gate";
import { publishStudioNotification, sendDueReminders } from "@/server/studio/live-notification-store";
import { LOCAL_MONTAGE_ADAPTER, runLocalMontageJob } from "@/server/studio/local-montage-queue";
import { CHAT_PHOTO_MOTION_ADAPTER, runChatPhotoMotionJob } from "@/server/studio/chat-photo-motion-job";

type JobMeta = {
  projectId: string;
  phase: "preproduction" | "animation";
  quoteHash: string;
  email: string | null;
  role: string;
  messages: string[];
  title: string | null;
  selectedCharacterIds?: string[];
};

function metaOf(raw: unknown): JobMeta | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<JobMeta>;
  if (!row.projectId || !row.phase || !row.quoteHash) return null;
  return {
    projectId: row.projectId,
    phase: row.phase,
    quoteHash: row.quoteHash,
    email: row.email ?? null,
    role: row.role ?? "customer",
    messages: Array.isArray(row.messages) ? row.messages.filter((item): item is string => typeof item === "string") : [],
    title: row.title ?? null,
    selectedCharacterIds: Array.isArray(row.selectedCharacterIds) ? row.selectedCharacterIds.filter((item): item is string => typeof item === "string") : [],
  };
}

export async function enqueueLiveProduction(input: {
  ownerId: string;
  email: string | null;
  role: string;
  projectId: string;
  quoteHash: string;
  phase: "preproduction" | "animation";
  messages: string[];
  title: string | null;
  selectedCharacterIds?: string[];
}): Promise<{ jobId: string; reused: boolean }> {
  const idempotencyKey = liveJobKey(input.projectId, input.phase, input.quoteHash);
  const existing = await prisma.studioGenerationJob.findUnique({
    where: { ownerId_idempotencyKey: { ownerId: input.ownerId, idempotencyKey } },
  });
  if (existing && (existing.status === "queued" || existing.status === "generating" || existing.status === "starting" || existing.status === "processing")) {
    return { jobId: existing.id, reused: true };
  }
  if (existing && existing.status === "succeeded") {
    const live = await readLiveProduction(input.ownerId, input.projectId);
    const recoverableLookCheck = live?.status === "needs_review" && live.error === "PLATE_QC_NEEDS_REVIEW" && Boolean(live.firstApproval?.approvedAt);
    if (live && !recoverableLookCheck && (live.status === "awaiting_first_approval" || live.status === "awaiting_final_approval" || live.status === "completed" || live.status === "needs_review")) {
      return { jobId: existing.id, reused: true };
    }
  }
  const metadataJson = {
    projectId: input.projectId,
    phase: input.phase,
    quoteHash: input.quoteHash,
    email: input.email,
    role: input.role,
    messages: input.messages,
    title: input.title,
    selectedCharacterIds: input.selectedCharacterIds ?? [],
  };
  if (existing) {
    await prisma.studioGenerationJob.update({
      where: { id: existing.id },
      data: { status: "queued", metadataJson, errorCode: "", startedAt: null, completedAt: null, attempt: existing.attempt + 1 },
    });
    return { jobId: existing.id, reused: false };
  }
  const created = await prisma.studioGenerationJob.create({
    data: {
      ownerId: input.ownerId,
      capability: LIVE_PRODUCTION_CAPABILITY,
      actionType: "LIVE_PRODUCTION",
      status: "queued",
      executionMode: "local_process",
      providerAdapter: "studio-live",
      idempotencyKey,
      maxAttempts: 8,
      metadataJson,
    },
  });
  return { jobId: created.id, reused: false };
}

async function runningCount(): Promise<number> {
  const staleBefore = new Date(Date.now() - STALE_LOCK_MS);
  return prisma.studioGenerationJob.count({
    where: {
      capability: LIVE_PRODUCTION_CAPABILITY,
      status: { in: ["generating", "starting", "processing"] },
      updatedAt: { gte: staleBefore },
    },
  });
}

export async function resumeStaleLiveJobs(localOnly = false): Promise<number> {
  const staleBefore = new Date(Date.now() - STALE_LOCK_MS);
  const stale = await prisma.studioGenerationJob.findMany({
    where: {
      capability: LIVE_PRODUCTION_CAPABILITY,
      ...(process.env.VERCEL ? { providerAdapter: { notIn: [LOCAL_MONTAGE_ADAPTER, CHAT_PHOTO_MOTION_ADAPTER] } }
        : localOnly ? { providerAdapter: LOCAL_MONTAGE_ADAPTER } : {}),
      status: { in: ["generating", "starting", "processing"] },
      updatedAt: { lt: staleBefore },
    },
    select: { id: true, attempt: true, status: true, providerAdapter: true, maxAttempts: true },
  });
  for (const job of stale) {
    const local = job.providerAdapter === LOCAL_MONTAGE_ADAPTER;
    await prisma.studioGenerationJob.updateMany({
      where: { id: job.id, attempt: job.attempt, status: job.status, updatedAt: { lt: staleBefore } },
      data: local && job.attempt >= job.maxAttempts
        ? { status: "failed", failedAt: new Date(), errorCode: "LOCAL_MONTAGE_INTERRUPTED" }
        : local ? { status: "queued", startedAt: null, metadataJson: { queuedAt: new Date().toISOString() } }
          : { status: "queued", attempt: job.attempt + 1 },
    });
  }
  return stale.length;
}

export async function processLiveProductionQueue(limit = 1, localOnly = process.env.LIVE_PRODUCTION_POLLER === "local"): Promise<{ claimed: number; advanced: number }> {
  if (localOnly && process.env.VERCEL) return { claimed: 0, advanced: 0 };
  await resumeStaleLiveJobs(localOnly);
  const active = await runningCount();
  const room = Math.max(0, concurrencyLimit() - active);
  if (room <= 0) return { claimed: 0, advanced: 0 };
  const queued = await prisma.studioGenerationJob.findMany({
    where: { capability: LIVE_PRODUCTION_CAPABILITY, status: "queued",
      ...(process.env.VERCEL ? { providerAdapter: { notIn: [LOCAL_MONTAGE_ADAPTER, CHAT_PHOTO_MOTION_ADAPTER] } }
        : localOnly ? { providerAdapter: LOCAL_MONTAGE_ADAPTER } : {}) },
    orderBy: { createdAt: "asc" },
    take: Math.min(limit, room),
  });
  let claimed = 0;
  let advanced = 0;
  for (const job of queued) {
    const local = job.providerAdapter === LOCAL_MONTAGE_ADAPTER;
    const photo = job.providerAdapter === CHAT_PHOTO_MOTION_ADAPTER;
    const meta = metaOf(job.metadataJson);
    if (!local && !photo && !meta) continue;
    if (!local && meta && !paidLiveGenerationAllowed("plate", meta.email) && job.errorCode.startsWith("PAID_GENERATION_DISABLED")) continue;
    try {
      await assertLiveReleaseCompatible();
    } catch (error) {
      await prisma.studioGenerationJob.updateMany({
        where: { id: job.id, status: "queued", attempt: job.attempt },
        data: { status: "queued", errorCode: error instanceof Error ? error.message : "WORKER_CONTRACT_MISSING" },
      });
      continue;
    }
    const claimable = canClaimJob({
      job: {
        id: job.id,
        ownerId: job.ownerId,
        projectId: meta?.projectId ?? job.storyboardId ?? "",
        phase: meta?.phase ?? "montage",
        status: "queued",
        idempotencyKey: job.idempotencyKey,
        attempt: job.attempt,
      },
      runningCount: active + claimed,
    });
    if (!claimable) continue;
    const locked = await prisma.studioGenerationJob.updateMany({
      where: { id: job.id, status: "queued", attempt: job.attempt },
      data: liveProductionClaimData(job.attempt),
    });
    if (locked.count !== 1) continue;
    claimed += 1;
    if (job.attempt === 0) notifyStudioProductionStart(job.id);
    const heartbeat = setInterval(() => {
      void prisma.studioGenerationJob.updateMany({
        where: { id: job.id, status: "generating", attempt: job.attempt + 1 },
        data: { updatedAt: new Date() },
      }).catch(() => undefined);
    }, 20_000);
    try {
      if (local) {
        await runLocalMontageJob(job);
        advanced += 1;
        continue;
      }
      if (photo) {
        await runChatPhotoMotionJob(job);
        advanced += 1;
        continue;
      }
      if (!meta) continue;
      enterPaidActor(meta.email);
      const result = await advanceLiveProduction({
        userId: job.ownerId,
        email: meta.email,
        role: meta.role,
        messages: meta.messages,
        quoteHash: meta.quoteHash,
        confirmed: true,
        projectId: meta.projectId,
        title: meta.title,
        selectedCharacterIds: meta.selectedCharacterIds,
      });
      advanced += 1;
      await recordOrchestrationCost({ userId: job.ownerId, projectId: meta.projectId, steps: 1, jobId: `${job.id}:${job.attempt}` });
      const status = result.ok ? result.status : "failed";
      const paused = Boolean(result.ok && result.live && typeof result.live === "object" && "error" in result.live && String((result.live as { error?: string }).error ?? "").startsWith("PAID_GENERATION_DISABLED"));
      const done = status === "awaiting_first_approval" || status === "awaiting_final_approval" || status === "completed" || status === "needs_review" || status === "failed";
      if (paused) {
        await publishStudioNotification({
          ownerId: job.ownerId,
          email: meta.email ?? "",
          projectId: meta.projectId,
          kind: "production_delay",
          eventKey: `${meta.projectId}:delay:paid-disabled`,
          internalQcPassed: false,
          incomplete: true,
          rejected: false,
        });
      }
      await prisma.studioGenerationJob.update({
        where: { id: job.id },
        data: {
          status: paused ? "queued" : done ? (status === "failed" ? "failed" : "succeeded") : "queued",
          completedAt: done ? new Date() : null,
          errorCode: paused ? "PAID_GENERATION_DISABLED" : result.ok ? "" : result.code,
        },
      });
    } catch (error) {
      await prisma.studioGenerationJob.updateMany({
        where: { id: job.id, status: "generating", attempt: job.attempt + 1 },
        data: { status: "queued", errorCode: photo ? "MOTION_PROCESSING_DELAY" : error instanceof Error ? error.message : "QUEUE_FAILED" },
      });
    } finally {
      clearInterval(heartbeat);
    }
  }
  return { claimed, advanced };
}

let timer: ReturnType<typeof setInterval> | null = null;

export function startLiveProductionPoller(): void {
  if (timer || process.env.LIVE_PRODUCTION_POLLER === "0") return;
  timer = setInterval(() => {
    void processLiveProductionQueue(concurrencyLimit()).catch(() => undefined);
    if (process.env.LIVE_PRODUCTION_POLLER !== "local") void sendDueReminders().catch(() => undefined);
  }, 4000);
  timer.unref?.();
}
