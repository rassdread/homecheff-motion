/**
 * Functional frontend/worker compatibility.
 * Matching Git SHAs are sufficient. Different SHAs stay allowed only when
 * every shared contract version matches. HTTP 200 alone is not enough.
 */

export const CHARACTER_RESOLVER_VERSION = "575-identity-variant-v1";
export const JOB_PAYLOAD_CONTRACT_VERSION = "live-production-job-v2";
export const MEDIA_PIPELINE_CONTRACT_VERSION = "private-blob-live-montage-v2";
export const QC_CONTRACT_VERSION = "real-media-qc-v3";
export const PROVIDER_ADAPTER_CONTRACT_VERSION = "openai-gpt-image-2-vidu-q3-elevenlabs-v1";
export const DATABASE_CONTRACT_VERSION = "prisma-studio-live-v1";

export type StudioReleaseContract = {
  characterResolver: string;
  jobPayload: string;
  mediaPipeline: string;
  qc: string;
  providerAdapter: string;
  database: string;
};

export const STUDIO_RELEASE_CONTRACT: StudioReleaseContract = {
  characterResolver: CHARACTER_RESOLVER_VERSION,
  jobPayload: JOB_PAYLOAD_CONTRACT_VERSION,
  mediaPipeline: MEDIA_PIPELINE_CONTRACT_VERSION,
  qc: QC_CONTRACT_VERSION,
  providerAdapter: PROVIDER_ADAPTER_CONTRACT_VERSION,
  database: DATABASE_CONTRACT_VERSION,
};

export type ReleaseCompatibilityInput = {
  frontendCommit?: string | null;
  workerCommit?: string | null;
  workerHealthOk?: boolean | null;
  frontendContract?: Partial<StudioReleaseContract> | null;
  workerContract?: Partial<StudioReleaseContract> | null;
  hasSubtitles?: boolean | null;
  hasAss?: boolean | null;
  fontReadable?: boolean | null;
  frontendCatalog1080pHc?: number | null;
  workerCatalog1080pHc?: number | null;
};

export type ReleaseCompatibility =
  | { ok: true; shaMatch: boolean; contractMatch: true }
  | { ok: false; code: "WORKER_HEALTH_FAILED" | "WORKER_CONTRACT_MISSING" | "WORKER_CONTRACT_MISMATCH" | "WORKER_LIBASS_MISSING" | "WORKER_PRICE_CATALOG_MISMATCH"; reason: string; shaMatch: boolean; contractMatch: boolean };

const CONTRACT_KEYS = [
  "characterResolver",
  "jobPayload",
  "mediaPipeline",
  "qc",
  "providerAdapter",
  "database",
] as const;

function commitsReferToSameRevision(left: string, right: string): boolean {
  return left === right || left.startsWith(right) || right.startsWith(left);
}

export function readReleaseContract(value: unknown): StudioReleaseContract | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<StudioReleaseContract>;
  for (const key of CONTRACT_KEYS) {
    if (typeof row[key] !== "string" || !row[key]?.trim()) return null;
  }
  return {
    characterResolver: row.characterResolver!.trim(),
    jobPayload: row.jobPayload!.trim(),
    mediaPipeline: row.mediaPipeline!.trim(),
    qc: row.qc!.trim(),
    providerAdapter: row.providerAdapter!.trim(),
    database: row.database!.trim(),
  };
}

export function contractsMatch(left: StudioReleaseContract, right: StudioReleaseContract): boolean {
  return CONTRACT_KEYS.every((key) => left[key] === right[key]);
}

export function assessReleaseCompatibility(input: ReleaseCompatibilityInput): ReleaseCompatibility {
  const frontendCommit = input.frontendCommit?.trim() ?? "";
  const workerCommit = input.workerCommit?.trim() ?? "";
  const shaMatch = Boolean(frontendCommit && workerCommit && commitsReferToSameRevision(frontendCommit, workerCommit));
  if (input.workerHealthOk !== true) {
    return { ok: false, code: "WORKER_HEALTH_FAILED", reason: "De worker meldt geen gezonde videopijplijn.", shaMatch, contractMatch: false };
  }
  if (input.hasSubtitles !== true || input.hasAss !== true || input.fontReadable !== true) {
    return { ok: false, code: "WORKER_LIBASS_MISSING", reason: "De worker mist ondertitel- of lettertypefilters.", shaMatch, contractMatch: false };
  }
  const frontendContract = readReleaseContract(input.frontendContract ?? STUDIO_RELEASE_CONTRACT);
  const workerContract = readReleaseContract(input.workerContract);
  if (!frontendContract || !workerContract) {
    return { ok: false, code: "WORKER_CONTRACT_MISSING", reason: "Frontend of worker meldt geen gedeelde contractversies.", shaMatch, contractMatch: false };
  }
  if (!contractsMatch(frontendContract, workerContract)) {
    return { ok: false, code: "WORKER_CONTRACT_MISMATCH", reason: "Frontend en worker gebruiken incompatibele contractversies.", shaMatch, contractMatch: false };
  }
  const frontendCatalog = input.frontendCatalog1080pHc ?? null;
  const workerCatalog = input.workerCatalog1080pHc ?? null;
  if (frontendCatalog !== workerCatalog) {
    return { ok: false, code: "WORKER_PRICE_CATALOG_MISMATCH", reason: "Frontend en worker gebruiken niet dezelfde 1080p-klantprijs.", shaMatch, contractMatch: false };
  }
  return { ok: true, shaMatch, contractMatch: true };
}
