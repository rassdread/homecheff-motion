/**
 * Reconcile historical Vidu jobs with task status.
 * GET task status is not a new paid generation.
 * Completed jobs must not stay running.
 */

import { prisma } from "@/lib/prisma";
import { VIDU_CREDIT_USD } from "@/lib/studio-2-vidu-quote";
import { classifyProviderEvent } from "@/lib/studio-live-cost-ledger";
import { assertViduApiKeyPresent, viduBaseUrl } from "@/server/video-providers/vidu-config";
import { getViduCreditBalance } from "@/server/video-providers/vidu-credits";

export type ViduReconcileRow = {
  eventId: string;
  relatedJobId: string | null;
  previousStatus: string;
  nextStatus: string;
  credits: number | null;
  usd: number | null;
  costClass: string;
  taskState: string | null;
};

async function readTask(taskId: string): Promise<{ state: string | null; credits: number | null }> {
  assertViduApiKeyPresent();
  const res = await fetch(`${viduBaseUrl()}/ent/v2/tasks/${encodeURIComponent(taskId)}/creations`, {
    method: "GET",
    headers: { Authorization: `Token ${process.env.VIDU_API_KEY!.trim()}` },
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const state = typeof json.state === "string" ? json.state.toLowerCase() : null;
  const credits = typeof json.credits === "number" ? json.credits : typeof json.credit === "number" ? json.credit : null;
  return { state, credits };
}

export async function reconcileRunningViduEvents(input?: { projectId?: string; apply?: boolean }): Promise<{
  balanceCredits: number | null;
  rows: ViduReconcileRow[];
  stillRunning: number;
}> {
  const balance = await getViduCreditBalance({ bypassCache: true });
  const events = await prisma.providerCostEvent.findMany({
    where: {
      provider: "vidu",
      status: { in: ["running", "pending"] },
      ...(input?.projectId ? { projectId: input.projectId } : {}),
    },
    orderBy: { createdAt: "asc" },
  });
  const rows: ViduReconcileRow[] = [];
  for (const event of events) {
    const taskId = event.relatedJobId || event.providerJobId;
    let taskState: string | null = null;
    let credits = event.unitsUsed;
    let creditsFromTask = false;
    if (taskId) {
      try {
        const task = await readTask(taskId);
        taskState = task.state;
        if (task.credits != null) {
          credits = task.credits;
          creditsFromTask = true;
        }
      } catch {
        taskState = null;
      }
    }
    const success = taskState === "success" || taskState === "succeeded" || taskState === "completed";
    const failed = taskState === "failed" || taskState === "error";
    const nextStatus = success ? "completed" : failed ? "failed" : event.status;
    const costClass = classifyProviderEvent({
      status: nextStatus,
      isEstimated: !creditsFromTask,
      rejected: failed,
      development: Boolean(event.metadataJson && typeof event.metadataJson === "object" && (event.metadataJson as { development?: boolean }).development),
      repair: Boolean(event.metadataJson && typeof event.metadataJson === "object" && (event.metadataJson as { repair?: boolean }).repair),
    });
    if (input?.apply && nextStatus !== event.status) {
      await prisma.providerCostEvent.update({
        where: { id: event.id },
        data: {
          status: nextStatus,
          completedAt: nextStatus === "running" ? null : new Date(),
          unitsUsed: credits ?? event.unitsUsed,
          internalCostUsd: credits == null ? event.internalCostUsd : credits * VIDU_CREDIT_USD,
          isEstimated: !creditsFromTask,
          needsReview: nextStatus === "running",
          metadataJson: {
            ...((event.metadataJson as Record<string, unknown> | null) ?? {}),
            reconciledAt: new Date().toISOString(),
            taskState,
            costClass,
            certainty: creditsFromTask ? "confirmed" : "estimated",
          },
        },
      });
    }
    rows.push({
      eventId: event.id,
      relatedJobId: taskId,
      previousStatus: event.status,
      nextStatus,
      credits: credits ?? null,
      usd: credits == null ? event.internalCostUsd : credits * VIDU_CREDIT_USD,
      costClass,
      taskState,
    });
  }
  return {
    balanceCredits: balance.ok && balance.credits != null ? balance.credits : null,
    rows,
    stillRunning: rows.filter((row) => row.nextStatus === "running" || row.nextStatus === "pending").length,
  };
}
