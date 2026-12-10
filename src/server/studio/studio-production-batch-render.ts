/**
 * Server-side production batch render — one Motion batch per orchestrator plan slice.
 */

import { mapHandoffSceneToPersistedImage, mapHandoffSceneToPersistedText } from "@/lib/studio-motion-handoff-map";
import { mapStudioContinuityToWizardStrength, mapStudioStyleProfileToWizardPreset } from "@/lib/studio-motion-handoff-style-map";
import { resolveMotionHandoffExecutionPrefill } from "@/lib/motion-handoff-execution-prefill";
import { filterMotionHandoffBySceneIndices } from "@/lib/studio-production-handoff-filter";
import { resolveInstantPremiumOutputPlan } from "@/lib/instant-premium-output-plan";
import { readCastContinuityFromHandoff } from "@/lib/exact-frame-continuity";
import { assessProductionOutputContract } from "@/lib/studio-production-output-contract";
import type { ProductionOutputContract } from "@/lib/studio-production-output-contract";
import { buildMinimalProductionStudioImport } from "@/lib/studio-project-metadata";
import {
  logProductionPayloadReport,
  measureProductionPayloadReport,
} from "@/lib/studio-production-payload-size";
import {
  createInstantPremiumAnimationProject,
  validateInstantPremiumCreatePayload,
  type InstantPremiumCreatePayload,
} from "@/server/instant-premium/create-instant-premium-project";
import { startProjectJobs } from "@/server/animation-jobs/service";
import { createMotionHandoffPayload } from "@/server/studio/create-motion-handoff-payload";
import type { SessionUser } from "@/server/auth/session";
import type { CreateAnimationProjectImageInput } from "@/types/animation-api";
import type { InstantSceneText } from "@/lib/instant-premium-mode-types";
import type { MotionHandoffPayload } from "@/types/motion-handoff-payload";

function handoffImages(payload: MotionHandoffPayload): CreateAnimationProjectImageInput[] {
  const images: CreateAnimationProjectImageInput[] = [];
  for (const scene of payload.scenes) {
    const persisted = mapHandoffSceneToPersistedImage(scene);
    if (!persisted?.remoteWorkingUrl) continue;
    const url = persisted.remoteWorkingUrl;
    images.push({
      fileName: persisted.originalFileName,
      previewUrl: url,
      workingImageUrl: url,
      mimeType: persisted.mimeType,
      sizeBytes: persisted.sizeBytes,
    });
  }
  return images;
}

/** Motion create accepts a short user intent. Longer storyboard briefs are clipped, not rejected. */
export function clipMotionUserIntent(value: string, maxLength = 500): string | null {
  const clipped = value.trim().slice(0, maxLength);
  return clipped.length > 0 ? clipped : null;
}

function buildCreatePayloadFromHandoff(payload: MotionHandoffPayload): InstantPremiumCreatePayload {
  const prefill = resolveMotionHandoffExecutionPrefill(payload);
  const images = handoffImages(payload);
  const sceneTexts = payload.scenes.map((scene) =>
    mapHandoffSceneToPersistedText(scene, prefill.transitionSeconds)
  );
  const plan = resolveInstantPremiumOutputPlan({
    imageCount: images.length,
    instantMode: prefill.instantMode,
    transitionSeconds: prefill.transitionSeconds,
  });

  return {
    images,
    title: payload.title,
    instantMode: prefill.instantMode,
    instantTransitionSeconds: prefill.transitionSeconds,
    instantSceneTexts: sceneTexts as unknown as InstantSceneText[],
    stylePreset: mapStudioStyleProfileToWizardPreset(payload.promptStyleProfile),
    duration: plan.providerDurationSeconds,
    aspectRatio: "9:16",
    userIntent: clipMotionUserIntent(payload.description.trim() || payload.title.trim()),
    continuityStrength: mapStudioContinuityToWizardStrength(payload.continuityStrength),
    lockedTextMode: true,
    lockedTextLayers: [],
    studioImport: buildMinimalProductionStudioImport(payload),
  };
}

export async function renderProductionBatch(params: {
  viewer: SessionUser;
  storyboardId: string;
  sceneIndices: number[];
  batchIndex: number;
}): Promise<
  | { ok: true; projectId: string; warnings?: string[] }
  | {
      ok: false;
      error: string;
      code: string;
      httpStatus: number;
      outputContract?: ProductionOutputContract;
    }
> {
  const handoffResult = await createMotionHandoffPayload(params.storyboardId, params.viewer);
  if ("error" in handoffResult) {
    return {
      ok: false,
      error: handoffResult.error.message,
      code: handoffResult.error.code,
      httpStatus: handoffResult.error.httpStatus,
    };
  }

  const filtered = filterMotionHandoffBySceneIndices(handoffResult.payload, params.sceneIndices);
  if (filtered.scenes.length === 0) {
    return { ok: false, error: "No scenes in batch", code: "NO_SCENES", httpStatus: 400 };
  }

  const createPayload = buildCreatePayloadFromHandoff(filtered);
  const outputContract = assessProductionOutputContract({
    sceneDurationsSeconds: filtered.scenes.map((scene) => scene.durationSeconds),
    requestedAspect: createPayload.aspectRatio,
    castContinuity: readCastContinuityFromHandoff(filtered),
  });
  if (!outputContract.paidRenderAllowed) {
    return {
      ok: false,
      error: "The production plan is not ready for a paid render.",
      code: "OUTPUT_CONTRACT_UNACHIEVABLE",
      httpStatus: 409,
      outputContract,
    };
  }
  if (outputContract.motion.operation === "start_end") {
    createPayload.instantMode = "transition";
    createPayload.segmentDurationSeconds = outputContract.requestedSegmentSeconds;
  }
  const sizeReport = measureProductionPayloadReport(
    `batch-${params.storyboardId}-${params.batchIndex}`,
    createPayload
  );
  logProductionPayloadReport(sizeReport);
  if (!sizeReport.withinLimits) {
    return {
      ok: false,
      error: sizeReport.violations.join("; "),
      code: "PAYLOAD_TOO_LARGE",
      httpStatus: 400,
    };
  }

  const validated = validateInstantPremiumCreatePayload(createPayload);
  if (!validated.ok) {
    return { ok: false, error: validated.error, code: "VALIDATION_ERROR", httpStatus: validated.status };
  }

  const created = await createInstantPremiumAnimationProject(params.viewer.id, validated.data);
  if (!created.ok) {
    return {
      ok: false,
      error: created.error,
      code: "CREATE_FAILED",
      httpStatus: created.status,
    };
  }

  try {
    await startProjectJobs(created.projectId);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Job start failed",
      code: "JOB_START_FAILED",
      httpStatus: 500,
    };
  }

  return { ok: true, projectId: created.projectId, warnings: created.warnings };
}
