import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  type AnimationAdvancedResolution,
  estimateAdvancedCredits,
  validateAdvancedSettingsForUser,
} from "@/lib/animation-advanced-settings";
import { normalizeAnimationIntent } from "@/lib/animation-intents";
import { motionRenderAuthoritativeCredits } from "@/lib/studio-video-hc-pricing";
import {
  type AnimationPresetId,
  estimateProjectCredits,
  getAnimationPreset,
  MAX_ANIMATION_USER_PROMPT_LENGTH,
  validateAnimationPresetId,
} from "@/lib/animation-presets";
import {
  captureStudioActionReservation,
  refundStudioActionReservation,
} from "@/server/studio-account/studio-credit-authorization";
import { recordCostEventLinked } from "@/server/provider-cost/provider-cost-event";
import { COST_ACTION, COST_UNIT, UNIT_COST_USD } from "@/server/provider-cost/cost-event-types";
import { requireStudioCredits } from "@/server/studio-account/with-studio-credit-gate";
import {
  assertUserActive,
  canAccessAdmin,
  canUseAdvancedAnimationControls,
  canUsePreset,
  getAdvancedAnimationLimitsForUser,
  requireActiveUser,
  requireUser,
} from "@/server/auth/permissions";
import { listAnimationProjectsForUser } from "@/server/animation-projects/list-projects-handler";
import { getTotalVideoDurationSeconds } from "@/lib/animation-duration";
import { DEFAULT_GLOBAL_ANIMATION_CONTEXT } from "@/lib/animation-global-prompt-context";
import { sanitizeProjectTitleInput } from "@/lib/project-display-title";
import type {
  CreatedAnimationTransition,
  CreateAnimationProjectErrorBody,
  CreateAnimationProjectRequest,
  CreateAnimationProjectResponse,
} from "@/types/animation-api";

const MIN_IMAGES = 2;

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) {
    return user;
  }

  const { searchParams } = new URL(request.url);
  const wantsAll = searchParams.get("all") === "true";
  const listAll = wantsAll && canAccessAdmin(user);

  const limitParsed = Number.parseInt(searchParams.get("limit") ?? "50", 10);
  const limit = Number.isFinite(limitParsed) ? limitParsed : 50;
  const pageParsed = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(pageParsed) && pageParsed > 0 ? pageParsed : 1;
  const statusFilter = searchParams.get("status")?.trim() || undefined;
  const sectionRaw = searchParams.get("section")?.trim();
  const gallerySection =
    sectionRaw === "concepts" ? "concepts"
    : sectionRaw === "completed" ? "completed"
    : "completed";

  const localeParam = searchParams.get("locale")?.trim().toLowerCase();
  const locale = localeParam === "en" ? "en" : "nl";

  const result = await listAnimationProjectsForUser({
    ownerId: listAll ? undefined : user.id,
    listAll,
    page,
    limit,
    statusFilter,
    gallerySection,
    locale,
  });

  if (!result.ok) {
    return NextResponse.json(result.body, { status: result.status });
  }

  return NextResponse.json(result.body, { status: 200 });
}

function isAdvancedEnabledPayload(value: unknown): boolean {
  return Boolean(
    value &&
      typeof value === "object" &&
      (value as { enabled?: unknown }).enabled === true
  );
}

function parseAdvancedDurationSeconds(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number.parseFloat(value.trim());
    if (Number.isFinite(n)) {
      return n;
    }
  }
  return Number.NaN;
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (user instanceof NextResponse) {
    return user;
  }

  const activeGate = assertUserActive(user);
  if (!activeGate.ok) {
    return NextResponse.json(
      {
        error: "Account is disabled.",
        code: "USER_INACTIVE",
      } satisfies CreateAnimationProjectErrorBody,
      { status: 403 }
    );
  }

  let payload: CreateAnimationProjectRequest;

  try {
    payload = (await request.json()) as CreateAnimationProjectRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." } satisfies CreateAnimationProjectErrorBody, {
      status: 400,
    });
  }

  let presetId: AnimationPresetId = "standard";
  if (
    payload.presetId !== undefined &&
    payload.presetId !== null &&
    String(payload.presetId).trim() !== ""
  ) {
    if (!validateAnimationPresetId(payload.presetId)) {
      return NextResponse.json(
        {
          error: "Invalid preset.",
          code: "PRESET_INVALID",
        } satisfies CreateAnimationProjectErrorBody,
        { status: 400 }
      );
    }
    presetId = payload.presetId;
  }

  if (!canUsePreset(user, presetId)) {
    return NextResponse.json(
      {
        error: "This quality tier is not available for your account.",
        code: "PRESET_NOT_ALLOWED",
      } satisfies CreateAnimationProjectErrorBody,
      { status: 403 }
    );
  }

  const preset = getAnimationPreset(presetId);
  const images = payload.images ?? [];

  if (images.length < MIN_IMAGES) {
    return NextResponse.json(
      {
        error: `At least ${MIN_IMAGES} images are required.`,
        code: "PRESET_INVALID",
      } satisfies CreateAnimationProjectErrorBody,
      { status: 400 }
    );
  }

  if (images.some((image) => !image.fileName || !image.previewUrl)) {
    return NextResponse.json(
      {
        error: "Each image must include fileName and previewUrl.",
        code: "PRESET_INVALID",
      } satisfies CreateAnimationProjectErrorBody,
      { status: 400 }
    );
  }

  const { resolveCustomerSuppliedMediaUrl } = await import("@/server/studio/owned-media");
  for (const image of images) {
    const resolved = await resolveCustomerSuppliedMediaUrl(user.id, image.previewUrl);
    if (!resolved) {
      return NextResponse.json(
        {
          error: "Each image must include fileName and previewUrl.",
          code: "PRESET_INVALID",
        } satisfies CreateAnimationProjectErrorBody,
        { status: 400 }
      );
    }
    image.previewUrl = resolved;
  }

  const transitionCount = images.length - 1;
  const rawAdvanced = payload.advancedSettings;
  const advancedEnabled = isAdvancedEnabledPayload(rawAdvanced);

  if (advancedEnabled && !canUseAdvancedAnimationControls(user)) {
    return NextResponse.json(
      {
        error: "Advanced settings are not available for your account.",
        code: "ADVANCED_SETTINGS_NOT_ALLOWED",
      } satisfies CreateAnimationProjectErrorBody,
      { status: 403 }
    );
  }

  let estimatedCredits: number;
  let viduModel: string;
  let viduResolution: string;
  let viduDurationSeconds: number;
  let advancedSettingsEnabled = false;

  if (advancedEnabled) {
    const limits = getAdvancedAnimationLimitsForUser(user);
    if (images.length > limits.maxImages) {
      return NextResponse.json(
        {
          error: `Advanced mode allows at most ${limits.maxImages} images.`,
          code: "ADVANCED_IMAGE_LIMIT",
          maxImages: limits.maxImages,
        } satisfies CreateAnimationProjectErrorBody,
        { status: 400 }
      );
    }
    if (transitionCount > limits.maxTransitions) {
      return NextResponse.json(
        {
          error: `Advanced mode allows at most ${limits.maxTransitions} transitions.`,
          code: "ADVANCED_TRANSITION_LIMIT",
          maxTransitions: limits.maxTransitions,
        } satisfies CreateAnimationProjectErrorBody,
        { status: 400 }
      );
    }

    const adv = rawAdvanced as Record<string, unknown>;
    const validated = validateAdvancedSettingsForUser(
      limits,
      {
        enabled: true,
        model: typeof adv.model === "string" ? adv.model : undefined,
        resolution:
          typeof adv.resolution === "string"
            ? (adv.resolution.trim().toLowerCase() as AnimationAdvancedResolution)
            : undefined,
        durationSeconds: parseAdvancedDurationSeconds(adv.durationSeconds),
      },
      images.length
    );

    if (!validated.ok) {
      const code = validated.code;
      if (code === "ADVANCED_MODEL_NOT_ALLOWED") {
        return NextResponse.json(
          {
            error: "That model is not allowed for your account.",
            code: "ADVANCED_MODEL_NOT_ALLOWED",
          } satisfies CreateAnimationProjectErrorBody,
          { status: 400 }
        );
      }
      if (code === "ADVANCED_RESOLUTION_NOT_ALLOWED") {
        return NextResponse.json(
          {
            error: "That resolution is not allowed for your account.",
            code: "ADVANCED_RESOLUTION_NOT_ALLOWED",
          } satisfies CreateAnimationProjectErrorBody,
          { status: 400 }
        );
      }
      if (code === "ADVANCED_DURATION_NOT_ALLOWED") {
        return NextResponse.json(
          {
            error: `Duration must be between 1 and ${limits.maxDurationSeconds} seconds.`,
            code: "ADVANCED_DURATION_NOT_ALLOWED",
          } satisfies CreateAnimationProjectErrorBody,
          { status: 400 }
        );
      }
      return NextResponse.json(
        {
          error: `Advanced mode allows at most ${limits.maxImages} images.`,
          code: "ADVANCED_IMAGE_LIMIT",
          maxImages: limits.maxImages,
        } satisfies CreateAnimationProjectErrorBody,
        { status: 400 }
      );
    }

    estimatedCredits = estimateAdvancedCredits(
      validated.model,
      validated.resolution,
      validated.durationSeconds,
      transitionCount
    );
    viduModel = validated.model;
    viduResolution = validated.resolution;
    viduDurationSeconds = validated.durationSeconds;
    advancedSettingsEnabled = true;
  } else {
    if (images.length > preset.maxImages) {
      return NextResponse.json(
        {
          error: `This preset allows at most ${preset.maxImages} images.`,
          code: "PRESET_MAX_IMAGES",
          maxImages: preset.maxImages,
        } satisfies CreateAnimationProjectErrorBody,
        { status: 400 }
      );
    }

    if (transitionCount > preset.maxTransitions) {
      return NextResponse.json(
        {
          error: `This preset allows at most ${preset.maxTransitions} transitions.`,
          code: "PRESET_MAX_TRANSITIONS",
          maxTransitions: preset.maxTransitions,
        } satisfies CreateAnimationProjectErrorBody,
        { status: 400 }
      );
    }

    estimatedCredits = estimateProjectCredits(images.length, preset);
    viduModel = preset.model;
    viduResolution = preset.resolution;
    viduDurationSeconds = preset.durationSeconds;
    advancedSettingsEnabled = false;
  }

  estimatedCredits = motionRenderAuthoritativeCredits(estimatedCredits, {
    resolution: viduResolution,
    durationSeconds: viduDurationSeconds,
    transitions: Math.max(1, images.length - 1),
  });

  const storedIntent = normalizeAnimationIntent(payload.intent);

  let storedUserPrompt: string | null = null;
  if (payload.userPrompt !== undefined && payload.userPrompt !== null) {
    if (typeof payload.userPrompt !== "string") {
      return NextResponse.json(
        {
          error: "User prompt must be a string.",
          code: "USER_PROMPT_INVALID",
        } satisfies CreateAnimationProjectErrorBody,
        { status: 400 }
      );
    }
    const trimmed = payload.userPrompt.trim();
    if (trimmed.length > MAX_ANIMATION_USER_PROMPT_LENGTH) {
      return NextResponse.json(
        {
          error: `User prompt is too long (max ${MAX_ANIMATION_USER_PROMPT_LENGTH} characters).`,
          code: "USER_PROMPT_TOO_LONG",
          maxLength: MAX_ANIMATION_USER_PROMPT_LENGTH,
        } satisfies CreateAnimationProjectErrorBody,
        { status: 400 }
      );
    }
    if (trimmed.length > 0) {
      storedUserPrompt = trimmed;
    }
  }

  const usageCheck = await requireStudioCredits({
    user,
    actionType: "motion_render",
    overrideCredits: estimatedCredits,
    confirmed: (payload as { confirmed?: boolean }).confirmed === true,
  });
  if ("blocked" in usageCheck) {
    const blockedBody = (await usageCheck.blocked.json()) as {
      code?: string;
      preview?: { requiredCredits?: number };
    };
    const creditCode: import("@/types/animation-api").CreateProjectErrorCode =
      advancedEnabled && blockedBody.code === "insufficient_credits"
        ? "ADVANCED_CREDIT_LIMIT"
        : "ANIMATION_CREDIT_LIMIT";
    return NextResponse.json(
      {
        error: "Insufficient Studio Credits for this render.",
        code: creditCode,
        creditGate: true,
        requiredCredits: blockedBody.preview?.requiredCredits ?? estimatedCredits,
      } satisfies CreateAnimationProjectErrorBody,
      { status: usageCheck.blocked.status }
    );
  }

  const reservation = usageCheck.reservation;

  let result: CreateAnimationProjectResponse;
  try {
    result = await prisma.$transaction(async (tx) => {
    const project = await tx.animationProject.create({
      data: {
        ownerId: user.id,
        title: sanitizeProjectTitleInput(payload.title),
        status: "generating",
        stylePreset: payload.stylePreset,
        aspectRatio: payload.aspectRatio,
        presetId: preset.id,
        viduModel,
        viduResolution,
        viduDurationSeconds,
        estimatedCredits,
        advancedSettingsEnabled,
        userPrompt: storedUserPrompt,
        intent: storedIntent,
        globalPromptContext: DEFAULT_GLOBAL_ANIMATION_CONTEXT,
      },
    });

    const createdImages = await Promise.all(
      images.map((image, index) =>
        tx.animationImage.create({
          data: {
            projectId: project.id,
            order: index,
            fileName: image.fileName,
            mimeType: image.mimeType,
            sizeBytes: image.sizeBytes,
            previewUrl: image.previewUrl,
            storageKey: image.storageKey ?? image.workingImageUrl,
          },
        })
      )
    );

    const createdTransitions: CreatedAnimationTransition[] = [];

    for (let index = 0; index < createdImages.length - 1; index += 1) {
      const image = createdImages[index];
      const nextImage = createdImages[index + 1];

      const transition = await tx.animationTransition.create({
        data: {
          projectId: project.id,
          startImageId: image.id,
          endImageId: nextImage.id,
          order: index,
          status: "queued",
          progress: 0,
        },
      });

      createdTransitions.push({
        id: transition.id,
        order: transition.order,
      });
    }

    const response: CreateAnimationProjectResponse = {
      projectId: project.id,
      transitionsCount: createdTransitions.length,
      transitions: createdTransitions,
      estimatedTotalDurationSeconds: getTotalVideoDurationSeconds(
        createdImages.length,
        viduDurationSeconds
      ),
    };

    return response;
  });
  } catch (error) {
    if (!usageCheck.adminBypass) {
      await refundStudioActionReservation({
        userId: user.id,
        reservation,
        failedGeneration: true,
        metadataJson: {
          error: error instanceof Error ? error.message : "project_create_failed",
        },
      });
    }
    throw error;
  }

  if (!usageCheck.adminBypass) {
    const providerCostEventId = await recordCostEventLinked({
      provider: "vidu",
      actionType: COST_ACTION.VIDU_RENDER,
      projectId: result.projectId,
      userId: user.id,
      relatedJobId: result.projectId,
      status: "completed",
      unitType: COST_UNIT.CREDITS,
      unitsUsed: estimatedCredits,
      unitCostUsd: UNIT_COST_USD.vidu_credit,
      isEstimated: true,
      estimateReason: "motion_project_create",
      metadataJson: {
        studioWalletCaptured: true,
        presetId: preset.id,
        estimatedCredits,
      },
    });

    await captureStudioActionReservation({
      userId: user.id,
      reservation,
      projectId: result.projectId,
      providerCostEventId,
      metadataJson: { presetId: preset.id, estimatedCredits, studioActionType: "motion_render" },
    });
  }

  return NextResponse.json(result, { status: 201 });
}
