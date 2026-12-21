/**
 * Mandatory check before a paid provider request.
 * Unreliable input blocks the request. Automatic repair only when unambiguous.
 */

import { generationFingerprint, type GenerationFingerprintInput } from "@/lib/studio-generation-fingerprint";
import { rejectedAssetMayNotBePositiveReference, type RoleReference } from "@/lib/studio-reference-roles";

export type PreGenerationInput = {
  ownerId: string;
  projectOwnerId: string;
  projectId: string;
  expectedProjectId: string;
  version: number;
  expectedVersion: number;
  shotId: string;
  expectedShotId: string;
  characters: string[];
  expectedCharacters: string[];
  clothing: string[];
  expectedClothing: string[];
  location: string | null;
  expectedLocation: string | null;
  allowedLogos: string[];
  requestedLogos: string[];
  references: RoleReference[];
  requiredReferenceIds: string[];
  prompt: string;
  contradictory: string[];
  duplicateOf?: string | null;
  staleFiles: string[];
  rightsOk: boolean;
  budgetRemainingUsd: number;
  estimatedUsd: number;
  consentOk: boolean;
  streetViewIds: string[];
  fingerprintInput: GenerationFingerprintInput;
};

export type PreGenerationResult = {
  ok: boolean;
  blockers: string[];
  repaired: string[];
  fingerprint: string;
  paidRequestAllowed: boolean;
};

export function preGenerationQc(input: PreGenerationInput): PreGenerationResult {
  const blockers: string[] = [];
  const repaired: string[] = [];
  if (input.ownerId !== input.projectOwnerId) blockers.push("wrong_owner");
  if (input.projectId !== input.expectedProjectId) blockers.push("wrong_project");
  if (input.version !== input.expectedVersion) blockers.push("wrong_version");
  if (input.shotId !== input.expectedShotId) blockers.push("wrong_shot");
  if (input.expectedCharacters.some((name) => !input.characters.includes(name))) blockers.push("wrong_characters");
  if (input.expectedClothing.some((item) => !input.clothing.includes(item))) blockers.push("wrong_clothing");
  if (input.expectedLocation && input.location !== input.expectedLocation) blockers.push("wrong_location");
  if (input.requestedLogos.some((logo) => !input.allowedLogos.includes(logo))) blockers.push("forbidden_logo");
  for (const id of input.requiredReferenceIds) {
    const match = input.references.find((item) => item.id === id);
    if (!match) blockers.push(`missing_reference:${id}`);
    else if (match.ownerId !== input.ownerId) blockers.push(`foreign_reference:${id}`);
    else if (rejectedAssetMayNotBePositiveReference(match)) blockers.push(`rejected_reference:${id}`);
    else if (match.streetView || input.streetViewIds.includes(id)) repaired.push(`street_view_kept_local:${id}`);
  }
  if (input.contradictory.length) blockers.push("contradictory_instructions");
  if (input.duplicateOf) blockers.push("duplicate_order");
  if (input.staleFiles.length) blockers.push("stale_files");
  if (!input.rightsOk) blockers.push("rights");
  if (input.budgetRemainingUsd < input.estimatedUsd) blockers.push("budget");
  if (!input.consentOk) blockers.push("consent");
  if (/street view|google maps/i.test(input.prompt) && input.streetViewIds.length) {
    repaired.push("street_view_removed_from_prompt");
  }
  const fingerprint = generationFingerprint(input.fingerprintInput);
  return {
    ok: blockers.length === 0,
    blockers,
    repaired,
    fingerprint,
    paidRequestAllowed: blockers.length === 0,
  };
}
