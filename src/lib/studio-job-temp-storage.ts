/**
 * Temporary job storage. Cleanup happens only after durable results exist,
 * and never deletes shared references still used by another project.
 */

import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

export const TEMP_PREFIXES = ["hc-live-", "hc-prod-qc-", "hc-plate-qc-", "hc-timeline-", "hc-job-"] as const;

export type TempJobRecord = {
  jobId: string;
  dir: string;
  peakBytes: number;
  freedBytes: number;
};

export function isTemporaryStudioPrefix(name: string): boolean {
  return TEMP_PREFIXES.some((prefix) => name.startsWith(prefix));
}

export async function createJobTempDir(jobId: string): Promise<string> {
  const safe = jobId.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 40);
  return mkdtemp(path.join(tmpdir(), `hc-job-${safe}-`));
}

export async function directoryBytes(dir: string): Promise<number> {
  let total = 0;
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += await directoryBytes(full);
    else total += (await stat(full).catch(() => ({ size: 0 }))).size;
  }
  return total;
}

export async function cleanupJobTempDir(input: {
  dir: string;
  durableResultsSaved: boolean;
  durableResultsChecked: boolean;
  sharedReferenceStillUsed?: boolean;
}): Promise<{ removed: boolean; freedBytes: number; reason: string }> {
  if (!input.durableResultsSaved || !input.durableResultsChecked) {
    return { removed: false, freedBytes: 0, reason: "DURABLE_RESULTS_REQUIRED" };
  }
  if (input.sharedReferenceStillUsed) {
    return { removed: false, freedBytes: 0, reason: "SHARED_REFERENCE_IN_USE" };
  }
  const freedBytes = await directoryBytes(input.dir).catch(() => 0);
  await rm(input.dir, { recursive: true, force: true });
  return { removed: true, freedBytes, reason: "CLEANED" };
}

export async function recoverAbandonedTempDirs(input: {
  activeJobDirs: string[];
  maxAgeMs?: number;
  now?: number;
  root?: string;
}): Promise<{ scanned: number; removed: string[]; skippedActive: string[] }> {
  const root = input.root ?? tmpdir();
  const names = await readdir(root).catch(() => []);
  const removed: string[] = [];
  const skippedActive: string[] = [];
  const now = input.now ?? Date.now();
  const maxAgeMs = input.maxAgeMs ?? 6 * 60 * 60 * 1000;
  for (const name of names) {
    if (!isTemporaryStudioPrefix(name)) continue;
    const dir = path.join(root, name);
    if (input.activeJobDirs.includes(dir)) {
      skippedActive.push(dir);
      continue;
    }
    const info = await stat(dir).catch(() => null);
    if (!info?.isDirectory()) continue;
    if (now - info.mtimeMs < maxAgeMs) continue;
    await rm(dir, { recursive: true, force: true });
    removed.push(dir);
  }
  return { scanned: names.length, removed, skippedActive };
}

export function storagePreflight(input: { freeBytes: number; neededBytes: number; minFreeBytes: number }): {
  ok: boolean;
  reason: string | null;
} {
  if (input.freeBytes < input.minFreeBytes) return { ok: false, reason: "FREE_SPACE_LOW" };
  if (input.freeBytes - input.neededBytes < input.minFreeBytes) return { ok: false, reason: "JOB_WOULD_EXCEED_LIMIT" };
  return { ok: true, reason: null };
}

export const LOCAL_STORAGE_LIMITS = {
  minFreeBytes: 2 * 1024 * 1024 * 1024,
  maxJobTempBytes: 1.5 * 1024 * 1024 * 1024,
  ramHintGb: 8,
} as const;
