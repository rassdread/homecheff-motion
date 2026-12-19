/**
 * One plan for the customer quote and the later execution.
 * It uses the existing route selector and the existing HC catalog.
 */

import { quoteCreativeCustomerProduction } from "@/server/studio/creative-customer-production";
import { inferForwardRequirements, type ForwardRequirements } from "@/lib/forward-production-plan";
import { buildCustomerProposal } from "@/lib/studio-2-customer-proposal";
import { routeStudioGeneration, type StudioGenerationMethod } from "@/lib/studio-motion-route";

const SCENE_PRESETS = new Set(["red_carpet_moment", "score_goal", "penalty_kick", "free_kick", "goal_celebration"]);

export type ReferenceDestination =
  | "image_preparation"
  | "motion_image"
  | "instruction"
  | "reuse"
  | "edit_only"
  | "unsupported";

export type CustomerReferenceTrace = {
  role: string;
  destination: ReferenceDestination;
};

export type CustomerProductionPlan = {
  method: StudioGenerationMethod | "edit_only";
  operations: Array<{ action: string; hc: number }>;
  totalHc: number;
  approvalRequired: boolean;
  fingerprint: string;
  trace: CustomerReferenceTrace[];
  forward: ForwardRequirements;
};

export function customerApprovalFingerprint(input: {
  presetId: string;
  characterIds: string[];
  environmentId?: string;
  productId?: string;
  clothing?: string;
}): string {
  return [
    input.presetId,
    ...input.characterIds.slice().sort(),
    input.environmentId ?? "",
    input.productId ?? "",
    input.clothing?.trim() ?? "",
  ].join("|");
}

export function planCustomerProduction(input: {
  presetId: string;
  requestText?: string;
  characterCount?: number;
  hasPortrait?: boolean;
  hasEnvironment?: boolean;
  hasProduct?: boolean;
  reuseApprovedScene?: boolean;
  name?: string;
  generateSounds?: boolean;
  includeMusic?: boolean;
  change?: "name" | "music" | "background" | "volume" | null;
  clothing?: string;
  characterIds?: string[];
  environmentId?: string;
  productId?: string;
  source?: "preset" | "request";
}): CustomerProductionPlan {
  if (input.source === "request") {
    const proposal = buildCustomerProposal({
      messages: [input.requestText ?? ""],
      references: [
        ...(input.characterIds ?? []).map((id) => ({ kind: "character" as const, id })),
        ...(input.environmentId ? [{ kind: "location" as const, id: input.environmentId }] : []),
        ...(input.productId ? [{ kind: "prop" as const, id: input.productId }] : []),
      ],
    });
    return {
      method: proposal.method,
      operations: proposal.costs
        .filter((line) => line.status === "priced" && line.hc != null)
        .map((line) => ({ action: line.action, hc: line.hc ?? 0 })),
      totalHc: proposal.totalHc,
      approvalRequired: proposal.confirmable,
      fingerprint: customerApprovalFingerprint({
        presetId: input.presetId,
        characterIds: input.characterIds ?? [],
        environmentId: input.environmentId,
        productId: input.productId,
        clothing: input.clothing,
      }),
      trace: proposal.costs.map((line) => ({
        role: line.action,
        destination: line.action === "image_edit" ? "image_preparation" : line.status === "reuse" ? "reuse" : "instruction",
      })),
      forward: inferForwardRequirements(input.requestText ?? ""),
    };
  }
  const change = input.change ?? null;
  const edit = change === "volume" || change === "name" || change === "music";
  const characters = input.characterCount ?? 0;
  const needsImage =
    !edit &&
    !input.reuseApprovedScene &&
    (Boolean(input.hasEnvironment) ||
      Boolean(input.hasProduct) ||
      characters > 1 ||
      SCENE_PRESETS.has(input.presetId) ||
      Boolean(input.hasPortrait));
  const quote = quoteCreativeCustomerProduction({
    presetId: input.presetId,
    hasPortrait: Boolean(input.hasPortrait) || characters > 0,
    name: input.name,
    reusePreparedPlate: !needsImage,
    generateSounds: input.generateSounds,
    includeMusic: input.includeMusic,
    change,
  });
  const route = routeStudioGeneration({
    requestText: input.requestText || input.presetId,
    characterCount: characters,
    hasLocation: needsImage,
    hasProduct: input.hasProduct,
    hasPreparedPlate: !needsImage,
    startFrame: input.hasPortrait || characters > 0 ? "local-portrait" : null,
  });
  const trace: CustomerReferenceTrace[] = [];
  if (edit) trace.push({ role: "completed_motion", destination: "edit_only" });
  else if (input.reuseApprovedScene) trace.push({ role: "approved_scene", destination: "reuse" });
  else if (needsImage) trace.push({ role: "primary_portrait", destination: "image_preparation" });
  else trace.push({ role: "primary_portrait", destination: "motion_image" });
  if (input.hasEnvironment) trace.push({ role: "location", destination: needsImage ? "image_preparation" : "unsupported" });
  if (input.hasProduct) trace.push({ role: "product", destination: needsImage ? "image_preparation" : "unsupported" });
  if (characters > 1) trace.push({ role: "additional_character", destination: needsImage ? "image_preparation" : "unsupported" });
  if (input.clothing?.trim()) trace.push({ role: "clothing", destination: "instruction" });
  trace.push({ role: "motion_plate", destination: edit ? "edit_only" : "motion_image" });
  return {
    method: edit ? "edit_only" : route.method,
    operations: quote.operations,
    totalHc: quote.totalHc,
    approvalRequired: quote.operations.some((row) => row.action === "image"),
    fingerprint: customerApprovalFingerprint({
      presetId: input.presetId,
      characterIds: input.characterIds ?? [],
      environmentId: input.environmentId,
      productId: input.productId,
      clothing: input.clothing,
    }),
    trace,
    forward: inferForwardRequirements(input.requestText ?? ""),
  };
}
