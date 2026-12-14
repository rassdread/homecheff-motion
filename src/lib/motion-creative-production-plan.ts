/**
 * Plans a preset from an input fixture. It does not call a provider or a wallet.
 */

import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import { getMotionActionPreset } from "@/lib/motion-action-presets";
import { evaluateMotionPresetPipeline } from "@/lib/motion-preset-engine-orchestrator";
import { buildInputFixture, type InputFixtureId } from "@/lib/motion-input-fixtures";
import { selectMotionEngine } from "@/lib/studio-motion-route";
import type { MotionActionPresetId } from "@/types/motion-action-presets";

const STILL_HC = STUDIO_NL_HC_ACTION_TARGETS.image_generation;
const MOTION_HC = STUDIO_NL_HC_ACTION_TARGETS.motion_render_5s_720p_turbo;
const VOICE_HC = STUDIO_NL_HC_ACTION_TARGETS.voice_generation;
const MUSIC_HC = STUDIO_NL_HC_ACTION_TARGETS.music_generation;
const SFX_HC = STUDIO_NL_HC_ACTION_TARGETS.sfx_generation;

export type PlannedOperation = {
  action: "image_generation" | "motion_render_5s_720p_turbo" | "voice_generation" | "music_generation" | "sfx_generation";
  count: number;
  hcEach: number;
};

export type CreativeProductionPlan = {
  presetId: MotionActionPresetId;
  fixtureId: InputFixtureId;
  analysis: "simulated_metadata" | "unanalyzed";
  customerSummary: string;
  customerMessages: string[];
  inputUsableAsStart: boolean;
  preparationRequired: boolean;
  needsChoice: boolean;
  blocked: boolean;
  unsupported: string[];
  simpler: { operations: PlannedOperation[]; estimatedHc: number };
  complete: { operations: PlannedOperation[]; estimatedHc: number } | null;
  execute: false;
  confirmationRequired: boolean;
  providerCalls: 0;
  walletReservations: 0;
  route: string;
};

function sum(operations: PlannedOperation[]): number {
  return operations.reduce((total, row) => total + row.count * row.hcEach, 0);
}

function op(action: PlannedOperation["action"], count: number, hcEach: number): PlannedOperation | null {
  if (count <= 0) return null;
  return { action, count, hcEach };
}

export function planCreativeProduction(input: {
  presetId: MotionActionPresetId;
  fixtureId: InputFixtureId;
  personalizedName?: boolean;
  nameLineCount?: number;
  includeOptionalSound?: boolean;
}): CreativeProductionPlan {
  const preset = getMotionActionPreset(input.presetId);
  const fixture = buildInputFixture(input.fixtureId);
  const snapshot = evaluateMotionPresetPipeline({
    presetId: input.presetId,
    references: fixture.references,
    imageCount: fixture.references.length,
    instantMode: "transition",
    transitionSeconds: 5,
    detectionsByReferenceId: fixture.detectionsByReferenceId,
  });
  const plan = preset?.creativePlan;
  const fit = plan?.inputFit ?? "portrait";
  const messages: string[] = [];
  const unsupported: string[] = [];
  const faceCount = snapshot.visionPipeline?.workloadFaceCount ?? 0;

  if (input.fixtureId === "multiple_people" || faceCount > 1) {
    messages.push("Op deze foto staan meerdere personen. Wie wil je gebruiken?");
  }
  if (input.fixtureId === "television") {
    unsupported.push("television_extraction");
    messages.push("Een televisiefoto kunnen we nog niet automatisch uitsnijden. Kies een gewone foto van het veld, of laat ons een scène voorbereiden.");
  }
  if (input.fixtureId === "poor" || input.fixtureId === "no_subject" || input.fixtureId === "landscape") {
    if (fit === "portrait" || fit === "full_body") {
      messages.push("Gebruik een foto waarop je gezicht duidelijk zichtbaar is.");
    }
  }
  if ((fit === "product" || fit === "logo" || fit === "mascot") && !snapshot.requirementEvaluation.canRender) {
    messages.push(
      fit === "product"
        ? "Upload een duidelijke foto van het product."
        : fit === "logo"
          ? "Upload het logo dat hetzelfde moet blijven."
          : "Upload de mascotte die in beeld moet blijven."
    );
  }

  const uploadMatches =
    (fit === "full_body" && (input.fixtureId === "full_body" || input.fixtureId === "stored_character")) ||
    (fit === "portrait" &&
      (input.fixtureId === "portrait" ||
        input.fixtureId === "full_body" ||
        input.fixtureId === "stored_character" ||
        input.fixtureId === "unanalyzed_identity")) ||
    (fit === "product" && input.fixtureId === "product") ||
    (fit === "mascot" && input.fixtureId === "stored_character") ||
    (fit === "logo" && input.fixtureId === "product");

  const preparationRequired =
    !uploadMatches &&
    messages.length === 0 &&
    (fit === "full_body" || fit === "portrait" || input.fixtureId === "character_environment");

  if (preparationRequired) {
    messages.push("Voor deze beweging maken we eerst een passende scène.");
  }
  if (input.fixtureId === "character_environment" || input.fixtureId === "character_product" || input.fixtureId === "television") {
    unsupported.push("reference2video");
    messages.push("Je foto en de achtergrond worden niet als begin- en eindbeeld gebruikt.");
  }
  if (plan && !plan.executionReady) {
    unsupported.push("visual_result_unverified");
    messages.push("Deze actie is gepland. Het resultaat is nog niet met een echte video gecontroleerd.");
  }

  const shots = plan?.shots ?? 1;
  const segments = plan?.motionSegments ?? 1;
  const multi = shots > 1 || segments > 1;
  const startEnd = !multi && (plan?.resultKind === "sports" || plan?.resultKind === "multi_shot");
  let stills = 0;
  let motions = segments;
  if (multi) {
    stills = uploadMatches ? Math.max(0, shots - 1) : shots;
    motions = segments;
  } else if (startEnd) {
    stills = uploadMatches ? 1 : 2;
    motions = 1;
  } else {
    stills = uploadMatches ? 0 : 1;
    motions = 1;
  }

  const blocked =
    input.fixtureId === "multiple_people" ||
    faceCount > 1 ||
    input.fixtureId === "poor" ||
    input.fixtureId === "no_subject" ||
    input.fixtureId === "landscape" ||
    (fit !== "product" && fit !== "logo" && fit !== "mascot" && input.fixtureId === "product") ||
    ((fit === "product" || fit === "logo" || fit === "mascot") && !snapshot.requirementEvaluation.canRender);

  const simplerOps = [op("image_generation", blocked ? 0 : stills, STILL_HC), op("motion_render_5s_720p_turbo", blocked ? 0 : motions, MOTION_HC)].filter(
    (row): row is PlannedOperation => Boolean(row)
  );

  const nameLines = input.personalizedName ? Math.min(3, Math.max(1, input.nameLineCount ?? 1)) : 0;
  const wantSound = Boolean(input.includeOptionalSound);
  const completeOps = [
    ...simplerOps,
    wantSound && (plan?.audio.sfx.length ?? 0) > 0 ? op("sfx_generation", 1, SFX_HC) : null,
    wantSound && plan?.audio.music ? op("music_generation", 1, MUSIC_HC) : null,
    nameLines > 0 ? op("voice_generation", nameLines, VOICE_HC) : null,
  ].filter((row): row is PlannedOperation => Boolean(row));
  const hasOptional = completeOps.length > simplerOps.length;

  const route = selectMotionEngine({
    requestText: preset?.motionSettings.movement ?? preset?.promptTemplate ?? "",
    startImageUrl: fixture.references[0] ? "fixture://start" : null,
    endImageUrl: fixture.references[1] ? "fixture://end" : null,
    imageRoles: fixture.imageRoles,
  });

  if (!plan?.executionReady) {
    unsupported.push("execution_not_visually_verified");
  }

  return {
    presetId: input.presetId,
    fixtureId: input.fixtureId,
    analysis: fixture.analysis,
    customerSummary: plan?.customerSummary ?? preset?.userFacingDescription ?? "",
    customerMessages: [...new Set(messages)],
    inputUsableAsStart: uploadMatches,
    preparationRequired,
    needsChoice: input.fixtureId === "multiple_people" || faceCount > 1,
    blocked,
    unsupported: [...new Set(unsupported)],
    simpler: { operations: simplerOps, estimatedHc: sum(simplerOps) },
    complete: hasOptional ? { operations: completeOps, estimatedHc: sum(completeOps) } : null,
    execute: false,
    confirmationRequired: sum(simplerOps) > 0 || hasOptional,
    providerCalls: 0,
    walletReservations: 0,
    route: route.engine,
  };
}
