/**
 * Persistent live-production queue rules.
 * Claiming is idempotent. Browser polling is not required to continue work.
 */

export const LIVE_PRODUCTION_CAPABILITY = "LIVE_PRODUCTION";
export const DEFAULT_LIVE_CONCURRENCY = 2;
export const STALE_LOCK_MS = 90_000;

export type QueueJob = {
  id: string;
  ownerId: string;
  projectId: string;
  phase: "preproduction" | "animation" | "montage";
  status: "queued" | "running" | "succeeded" | "failed";
  idempotencyKey: string;
  lockedAt?: string | null;
  attempt: number;
};

export function liveJobKey(projectId: string, phase: QueueJob["phase"], quoteHash: string): string {
  return `live:${projectId}:${phase}:${quoteHash}`;
}

export function concurrencyLimit(raw = process.env.LIVE_PRODUCTION_CONCURRENCY): number {
  const parsed = Number.parseInt(String(raw ?? DEFAULT_LIVE_CONCURRENCY), 10);
  if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_LIVE_CONCURRENCY;
  return Math.min(8, parsed);
}

/** Use in the atomic queued → generating claim only. A retry is not a new start. */
export function liveProductionClaimData(attempt: number, now = new Date()) {
  return {
    status: "generating",
    startedAt: now,
    attempt: attempt + 1,
    ...(attempt === 0 ? { firstProductionStartedAt: now } : {}),
  };
}

export function canClaimJob(input: {
  job: QueueJob;
  runningCount: number;
  limit?: number;
  now?: Date;
}): boolean {
  const limit = input.limit ?? concurrencyLimit();
  if (input.runningCount >= limit) return false;
  if (input.job.status === "queued") return true;
  if (input.job.status !== "running" || !input.job.lockedAt) return false;
  const locked = Date.parse(input.job.lockedAt);
  const now = (input.now ?? new Date()).getTime();
  return Number.isFinite(locked) && now - locked >= STALE_LOCK_MS;
}

export function resumeAfterInterruption(jobs: QueueJob[], now = new Date()): QueueJob[] {
  return jobs.map((job) => {
    if (job.status !== "running") return job;
    if (!canClaimJob({ job, runningCount: 0, now, limit: 99 })) return job;
    return { ...job, status: "queued", lockedAt: null, attempt: job.attempt + 1 };
  });
}

export function duplicatePaidCall(existingTaskId: string | undefined, nextWouldStart: boolean): boolean {
  return Boolean(existingTaskId) && nextWouldStart;
}
