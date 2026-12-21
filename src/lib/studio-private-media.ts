/**
 * Ownership checks for Studio media.
 * Existing public blob URLs stay in place. New access decisions fail closed.
 * No destructive storage migration runs from this helper.
 */

export type MediaAccessDecision = {
  allowed: boolean;
  reason: "owner" | "review_token" | "expired" | "revoked" | "wrong_owner" | "wrong_project" | "missing_auth";
};

export function decideMediaAccess(input: {
  ownerId: string | null;
  requesterId: string | null;
  projectId: string | null;
  requestedProjectId: string | null;
  reviewTokenValid?: boolean;
  expired?: boolean;
  revoked?: boolean;
}): MediaAccessDecision {
  if (input.expired) return { allowed: false, reason: "expired" };
  if (input.revoked) return { allowed: false, reason: "revoked" };
  if (input.reviewTokenValid) return { allowed: true, reason: "review_token" };
  if (!input.requesterId) return { allowed: false, reason: "missing_auth" };
  if (!input.ownerId || input.ownerId !== input.requesterId) return { allowed: false, reason: "wrong_owner" };
  if (input.projectId && input.requestedProjectId && input.projectId !== input.requestedProjectId) {
    return { allowed: false, reason: "wrong_project" };
  }
  return { allowed: true, reason: "owner" };
}

export function publicBlobUrlIsNotProofOfOwnership(url: string): boolean {
  return /public\.blob\.vercel-storage\.com/.test(url);
}

export const PRIVATE_MEDIA_MIGRATION_PLAN = [
  "Inventariseer bestaande publieke blob-URL's per eigenaar en project. Verwijder niets.",
  "Nieuwe uploads naar private opslag, met server-side eigendomscontrole.",
  "Downloads via een geauthenticeerde route of een tijdelijke ondertekende URL.",
  "Reviewlinks blijven versiegebonden en verlopen of kunnen worden ingetrokken.",
  "Bestaande productiemedia blijven bereikbaar voor de eigenaar tijdens de overgang.",
  "Een destructieve migratie start pas na afzonderlijke toestemming.",
] as const;

export function studioPrivateBlobStoreRequired(message: string): boolean {
  return /cannot use private access on a public store/i.test(message);
}

export function customerMediaUrl(projectId: string, version: number): string {
  return `/api/studio/creative-production/media?projectId=${encodeURIComponent(projectId)}&version=${version}`;
}
