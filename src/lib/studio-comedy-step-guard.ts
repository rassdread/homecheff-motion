/** A failed provider attempt that captured no HC and has no job to poll may be sent again. */
export function comedyUnpaidFailureShouldClear(step: {
  status?: string;
  hc?: number;
  providerJobId?: string;
} | undefined): boolean {
  return step?.status === "failed" && (step.hc ?? 0) === 0 && !step.providerJobId;
}
