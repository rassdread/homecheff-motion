/**
 * Each reference has explicit roles. Providers only receive the selected function.
 * Rejected pictures never become positive references. Street View stays local.
 */

export const REFERENCE_ROLES = [
  "face",
  "identity",
  "body_scale",
  "clothing",
  "product",
  "location",
  "architecture",
  "composition",
  "camera",
  "pose",
  "light",
  "visual_style",
  "continuity",
] as const;

export type ReferenceRole = (typeof REFERENCE_ROLES)[number];

export type TraitClass = "fixed" | "variable" | "forbidden" | "scene";

export type RoleReference = {
  id: string;
  ownerId: string;
  fileName: string;
  roles: ReferenceRole[];
  localOnly: boolean;
  rejected: boolean;
  approved: boolean;
  groupPhoto: boolean;
  streetView: boolean;
  cropAvailable: boolean;
};

export type RoleNeed = {
  shotId: string;
  roles: ReferenceRole[];
  allowGroupComposition: boolean;
};

export function selectReferencesForRoles(input: {
  ownerId: string;
  need: RoleNeed;
  library: RoleReference[];
}): { delivered: RoleReference[]; blocked: string[]; localOnly: RoleReference[] } {
  const owned = input.library.filter((item) => item.ownerId === input.ownerId);
  const blocked: string[] = [];
  const localOnly: RoleReference[] = [];
  const delivered: RoleReference[] = [];
  for (const role of input.need.roles) {
    const candidates = owned.filter((item) => item.roles.includes(role) && !item.rejected && item.approved);
    const match = candidates.find((item) => !item.groupPhoto) ?? candidates[0];
    if (!match) {
      blocked.push(role);
      continue;
    }
    if (match.streetView || match.localOnly) {
      localOnly.push(match);
      continue;
    }
    if (match.groupPhoto && !input.need.allowGroupComposition && (role === "face" || role === "identity" || role === "clothing")) {
      if (!match.cropAvailable) {
        blocked.push(`${role}:group-crop-required`);
        continue;
      }
    }
    if (!delivered.some((item) => item.id === match.id)) delivered.push(match);
  }
  return { delivered, blocked, localOnly };
}

export function rejectedAssetMayNotBePositiveReference(reference: RoleReference): boolean {
  return reference.rejected || !reference.approved;
}

export function latestApprovedChoiceWins<T extends { approvedAt: string; value: string }>(choices: T[]): T | null {
  const approved = choices.filter((item) => item.approvedAt);
  return approved.sort((left, right) => right.approvedAt.localeCompare(left.approvedAt))[0] ?? null;
}

export function providerPayloadExcludesHistory(input: {
  prompt: string;
  conversationHistory: string[];
  referenceIds: string[];
  streetViewIds: string[];
}): { prompt: string; referenceIds: string[]; historySent: false } {
  const blocked = new Set(input.streetViewIds);
  return {
    prompt: input.prompt,
    referenceIds: input.referenceIds.filter((id) => !blocked.has(id)),
    historySent: false,
  };
}

export function faceOnlyPayloadUsesCrop(reference: RoleReference, needed: ReferenceRole[]): boolean {
  if (!needed.includes("face") && !needed.includes("identity")) return true;
  if (!reference.groupPhoto) return true;
  return reference.cropAvailable;
}
