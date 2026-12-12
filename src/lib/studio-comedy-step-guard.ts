/** A failed attempt that captured no HC and stored no video may be sent again. */
export function comedyUnpaidFailureShouldClear(step: {
  status?: string;
  hc?: number;
  videoUrl?: string;
} | undefined): boolean {
  return step?.status === "failed" && (step.hc ?? 0) === 0 && !step.videoUrl;
}
