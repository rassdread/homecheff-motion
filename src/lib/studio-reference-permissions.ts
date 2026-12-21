/**
 * Per-reference rights. Missing permission is never treated as approved.
 * One entrepreneur's reference cannot enter another customer's production.
 */

export type ReferenceKind =
  | "entrepreneur"
  | "staff"
  | "face"
  | "voice"
  | "product"
  | "shop"
  | "stall"
  | "workspace"
  | "logo"
  | "facade"
  | "location"
  | "clothing";

export type ReferencePermission = {
  id: string;
  ownerId: string;
  kind: ReferenceKind;
  source: string;
  allowedUse: string[];
  allowedProjectIds: string[];
  externalProcessing: boolean | null;
  publication: boolean | null;
  commercialPromotion: boolean | null;
  validUntil?: string | null;
  revoked: boolean;
};

export function permissionGranted(value: boolean | null | undefined): boolean {
  return value === true;
}

export function missingPermissionIsNotApproved(permission: ReferencePermission): boolean {
  return permission.externalProcessing !== true
    || permission.publication !== true
    || permission.commercialPromotion !== true
    || permission.revoked;
}

export function referenceAllowedForProject(permission: ReferencePermission, projectId: string, ownerId: string): boolean {
  if (permission.revoked) return false;
  if (permission.ownerId !== ownerId) return false;
  if (permission.allowedProjectIds.length && !permission.allowedProjectIds.includes(projectId)) return false;
  return true;
}

export function isolateCustomerReference(permission: ReferencePermission, requesterOwnerId: string): boolean {
  return permission.ownerId === requesterOwnerId;
}

export function publicMarketingMediaDiffersFromPrivateProduction(kind: "marketing" | "production"): "public_ok" | "private_required" {
  return kind === "marketing" ? "public_ok" : "private_required";
}
