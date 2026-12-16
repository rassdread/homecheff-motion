/**
 * Render worker observations for homecheff-motion.
 * Recorded by a health read. This module does not deploy the worker.
 */

export const FACIAL_WORKER_OBSERVATION = {
  service: "homecheff-motion",
  healthUrlHost: "homecheff-motion.onrender.com",
  observedAt: "2026-12-14",
  liveSha: "93ae371860ae5f9f53b0bfc389fb62c40a83fa0e",
  repositorySha: "0d197a2eac8c3f0993696a195a7e133f36b881a4",
  liveFfmpeg: "5.1.9",
  rhubarbOnWorker: false,
  rhubarbVersionTestedLocally: "1.14.0",
  rhubarbLicense: "MIT",
  rhubarbMacSha256: "93fa4a16ae1cc88a89d59743057521407843fc7139e23808c9e6587c6cc946d3",
  rhubarbLinuxSha256: "UNKNOWN",
  gpuRequired: false,
  additionalSubscription: false,
  memoryLimit: "UNKNOWN",
  concurrentJobs: "UNKNOWN",
} as const;

export function workerMatchesRepository(liveSha: string, repositorySha: string): boolean {
  return liveSha === repositorySha;
}

export function workerCanRunRhubarb(input: { rhubarbOnWorker: boolean; licenseNoticeIncluded: boolean }): boolean {
  return input.rhubarbOnWorker && input.licenseNoticeIncluded;
}
