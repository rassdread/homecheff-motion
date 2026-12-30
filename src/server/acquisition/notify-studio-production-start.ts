import { OFFICIAL_STUDIO_ORIGIN } from "@/lib/public-origin";

/** Notification from the existing worker. Studio verifies the committed job before sending anything. */
export function notifyStudioProductionStart(jobId: string) {
  if (process.env.STUDIO_META_WORKER_NOTIFY !== "enabled"
    || (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production")) return;
  const secret = process.env.STUDIO_HC_INTERNAL_SECRET?.trim() || process.env.HC_INTERNAL_PROBE_SECRET?.trim();
  if (!secret) return;
  void fetch(`${OFFICIAL_STUDIO_ORIGIN}/api/acquisition/confirmed-event`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-studio-hc-internal-secret": secret },
    body: JSON.stringify({ kind: "production", jobId }),
    signal: AbortSignal.timeout(6_000),
    redirect: "error",
  }).catch(() => undefined);
}
