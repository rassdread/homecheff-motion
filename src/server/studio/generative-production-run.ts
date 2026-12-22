/**
 * One customer-chat step of the approved Dutch comedy.
 * A stored URL is reused. A failed attempt that captured HC is not sent again.
 * An unpaid failure with no stored video may be sent once more.
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { buildVoiceRequest, synthesizeElevenLabsSpeech } from "@/lib/elevenlabs-voice";
import { generateElevenLabsMusic } from "@/lib/elevenlabs-music-sfx";
import {
  buildComedyProductionQuote,
  DUTCH_COMEDY_LINES,
  quoteIdFor,
  type GenerativeQuoteLine,
} from "@/lib/studio-generative-chat";
import {
  buildGenerativeExecutionSteps,
  type GenerativeExecutionStep,
} from "@/lib/studio-generative-execution";
import { selectComedyMotionPlates } from "@/lib/studio-generative-montage";
import {
  buildComedyStillOffer,
  comedyLipsyncPlate,
  COMEDY_STILL_HC,
  ownedProductionUpload,
  type ComedyStillOffer,
} from "@/lib/studio-comedy-sources";
import {
  listComedyPlateChoices,
  renderComedyPlateStill,
  resolveOwnedComedyPlate,
  type ComedyPlateChoice,
} from "@/server/studio/comedy-plate-sources";
import { probeWorkerComedyMontage } from "@/lib/video-worker-client";
import { approvedVoiceForCharacter } from "@/lib/studio-approved-character-voices";
import { formatLibraryVoiceProfileRef } from "@/lib/studio-voice-profile-ref";
import { getVoiceProfilePreset } from "@/lib/studio-voice-profiles";
import { isReuseFollowUp, readReuseMediaAdjustment, REUSE_DEFAULT_END_CARD_SECONDS, REUSE_DEFAULT_MUSIC_VOLUME } from "@/lib/studio-reuse-media-request";
import { isVideoRenderWorkerMode } from "@/lib/video-render-mode";
import { requestWorkerComedyMontage } from "@/lib/video-worker-client";
import { comedyUnpaidFailureShouldClear } from "@/lib/studio-comedy-step-guard";
import { getReplicatePrediction } from "@/server/admin/replicate-client";
import { startReplicateSonicLipsync } from "@/server/lipsync/providers/replicate-sonic";
import { uploadStoryboardVoiceAudio } from "@/server/studio/studio-voice-blob";
import { COST_ACTION, COST_UNIT, UNIT_COST_USD } from "@/server/provider-cost/cost-event-types";
import { previewStudioCreditAuthorization } from "@/server/studio-account/studio-credit-authorization";
import type { ProviderCostSpec } from "@/server/studio-account/studio-action-cost-mapping";
import { withStudioCreditGate } from "@/server/studio-account/with-studio-credit-gate";
import { ViduVideoProvider } from "@/server/video-providers/vidu";
import { persistQuotaCheckedBlob } from "@/server/studio-account/studio-storage-enforcement";
import type { SessionUser } from "@/server/auth/session";
import {
  finishComedyMontage,
  readComedyRunState,
  type ComedyRunState,
  type ComedyStepRecord,
} from "@/server/studio/generative-montage-production";

export const APPROVED_COMEDY_QUOTE_ID = "653920f734ec8c81";

const MOTION_SECONDS = 10;
const MOTION_UNIT_HC = 80;
const RUNNING_WINDOW_MS = 8 * 60_000;

type Customer = Pick<SessionUser, "id" | "email" | "role">;

export type ComedyStepResponse = {
  ok: boolean;
  code: string;
  providerCalls: number;
  creditsConsumed: number;
  spentHc: number;
  maxHc: number;
  quoteId: string;
  projectId?: string;
  stepId?: string;
  customerSummary: string;
  exportUrl?: string;
  playbackHref?: string;
  editorHref?: string;
  version?: number;
  stillHc?: number;
  sources?: {
    stills: ComedyPlateChoice[];
    slots: { garden: boolean; basket: boolean; cheff: boolean };
    offer: ComedyStillOffer;
  };
};

function summary(state: ComedyRunState, text: string): string {
  return `${text} · ${state.spentHc}/${state.maxHc} HC · offerte ${state.quoteId}`;
}

async function saveState(projectId: string, state: ComedyRunState): Promise<void> {
  await prisma.animationProject.update({
    where: { id: projectId },
    data: {
      estimatedCredits: state.spentHc,
      status: state.exportUrl ? "completed" : "rendering",
      studioHandoffJson: { generativeComedy: state } as Prisma.InputJsonValue,
    },
  });
}

async function ensureProject(userId: string, prompt: string, state: ComedyRunState): Promise<string> {
  const project = await prisma.animationProject.create({
    data: {
      ownerId: userId,
      title: "Nederlandse comedy",
      status: "rendering",
      projectType: "instant_premium",
      aspectRatio: "9:16",
      estimatedCredits: 0,
      userPrompt: prompt.slice(0, 2000),
      studioHandoffJson: { generativeComedy: state } as Prisma.InputJsonValue,
    },
  });
  return project.id;
}

async function applyPlateAssignment(
  userId: string,
  assignment: ComedyPlateAssignment | null | undefined
): Promise<{ garden?: string; basket?: string; cheff?: string } | "rejected"> {
  if (!assignment) return {};
  const garden = await plateUrl(userId, assignment.gardenStillId, assignment.gardenUpload);
  const basket = await plateUrl(userId, assignment.basketStillId, assignment.basketUpload);
  const cheff = await plateUrl(userId, assignment.cheffStillId, assignment.cheffUpload);
  if (garden === "rejected" || basket === "rejected" || cheff === "rejected") return "rejected";
  return { garden: garden ?? undefined, basket: basket ?? undefined, cheff: cheff ?? undefined };
}

async function plateUrl(
  userId: string,
  stillId: string | undefined,
  upload: { storageKey: string; url: string } | undefined
): Promise<string | null | "rejected"> {
  if (upload?.storageKey || upload?.url) {
    if (!upload.storageKey || !upload.url || !ownedProductionUpload(userId, upload.storageKey, upload.url)) {
      return "rejected";
    }
    return upload.url;
  }
  if (!stillId?.trim()) return null;
  const url = await resolveOwnedComedyPlate(userId, stillId);
  return url ?? "rejected";
}

async function needsSources(ownerId: string, projectId: string, state: ComedyRunState): Promise<ComedyStepResponse> {
  const stills = await listComedyPlateChoices(ownerId);
  const missing = [
    state.plates?.garden ? "" : "tuin",
    state.plates?.basket ? "" : "mand",
    state.plates?.cheff ? "" : "CHEFF",
  ].filter(Boolean);
  return {
    ok: false,
    code: "NEEDS_SOURCES",
    providerCalls: 0,
    creditsConsumed: 0,
    spentHc: state.spentHc,
    maxHc: state.maxHc,
    quoteId: state.quoteId,
    projectId,
    stillHc: state.stillHc ?? 0,
    customerSummary: `Kies een bestaand beeld, upload er een, of keur het extra beeldwerk goed. Ontbreekt: ${missing.join(" en ")}. De comedy blijft ${state.maxHc} HC. Er is niets van die offerte afgeschreven.`,
    sources: {
      stills,
      slots: {
        garden: Boolean(state.plates?.garden),
        basket: Boolean(state.plates?.basket),
        cheff: Boolean(state.plates?.cheff),
      },
      offer: buildComedyStillOffer(),
    },
  };
}

async function confirmComedyStill(input: {
  user: Customer;
  projectId: string;
  state: ComedyRunState;
  slot: "garden" | "basket" | "cheff";
  hc: number;
  replace?: boolean;
}): Promise<{ ok: true } | { ok: false; code: string; summary: string }> {
  if (input.state.plates?.[input.slot] && !input.replace) return { ok: true };
  if (input.slot !== "garden" && !input.state.plates?.garden) {
    return {
      ok: false,
      code: "GARDEN_STILL_FIRST",
      summary: "Maak eerst het tuinbeeld. De mand en CHEFF gebruiken dat beeld als continuïteit. Er is niets afgeschreven.",
    };
  }
  if (input.hc !== COMEDY_STILL_HC) {
    return { ok: false, code: "PRICE_CHANGED", summary: "Het beeldtarief komt niet overeen. Er is niets afgeschreven." };
  }
  const gated = await chargeStep({
    user: input.user,
    projectId: input.projectId,
    actionType: "image_generation",
    expectedHc: COMEDY_STILL_HC,
    isFailure: (result) => !result.ok,
    execute: () =>
      renderComedyPlateStill({
        ownerId: input.user.id,
        projectId: input.projectId,
        slot: input.slot,
        continuityUrl: input.slot === "garden" ? undefined : input.state.plates?.garden,
      }),
  });
  if (!gated.ok) return { ok: false, code: gated.code, summary: "Het extra beeld is niet gestart." };
  if (!gated.result.ok) {
    return { ok: false, code: gated.result.code, summary: "Het extra beeld is niet gelukt. De comedy is niet gestart." };
  }
  input.state.plates = { ...input.state.plates, [input.slot]: gated.result.url };
  input.state.stillHc = (input.state.stillHc ?? 0) + gated.hc;
  return { ok: true };
}

async function platesFor(ownerId: string): Promise<{ garden: string | null; basket: string | null }> {
  const [locations, props] = await Promise.all([
    prisma.studioLocation.findMany({
      where: { ownerId },
      select: { name: true, category: true, referenceImageUrl: true },
    }),
    prisma.studioProp.findMany({
      where: { ownerId },
      select: { name: true, category: true, referenceImageUrl: true },
    }),
  ]);
  return selectComedyMotionPlates({ locations, props });
}

function nextStep(steps: GenerativeExecutionStep[], state: ComedyRunState): GenerativeExecutionStep | null {
  return (
    steps.find((step) => {
      const row = state.steps[step.id];
      if (row?.status === "done") return false;
      return step.dependsOn.every((id) => state.steps[id]?.status === "done");
    }) ?? null
  );
}

async function chargeStep<T>(input: {
  user: Customer;
  projectId: string;
  actionType: string;
  expectedHc: number;
  execute: () => Promise<T>;
  isFailure: (result: T) => boolean;
  relatedJobId?: string;
  buildCostEvent?: (result: T) => ProviderCostSpec | null | Promise<ProviderCostSpec | null>;
}): Promise<{ ok: true; result: T; hc: number } | { ok: false; code: string }> {
  const preview = await previewStudioCreditAuthorization({
    user: input.user,
    actionType: input.actionType,
    projectId: input.projectId,
    overrideCredits: input.expectedHc,
  });
  if (preview.requiredCredits !== input.expectedHc) {
    return { ok: false, code: "PRICE_CHANGED" };
  }
  if (!preview.allowed) {
    return { ok: false, code: preview.reason ?? "CREDIT_BLOCKED" };
  }
  const gated = await withStudioCreditGate({
    storage: { kind: "none" },
    user: input.user,
    actionType: input.actionType,
    projectId: input.projectId,
    confirmed: true,
    overrideCredits: input.expectedHc,
    relatedJobId: input.relatedJobId,
    execute: input.execute,
    isFailure: input.isFailure,
    buildCostEvent: input.buildCostEvent,
  });
  if ("blocked" in gated) return { ok: false, code: "CREDIT_BLOCKED" };
  if ((gated.estimatedCredits ?? input.expectedHc) !== input.expectedHc) {
    return { ok: false, code: "PRICE_CHANGED" };
  }
  return { ok: true, result: gated.result, hc: input.expectedHc };
}

function lineFor(lines: GenerativeQuoteLine[], id: string): GenerativeQuoteLine | undefined {
  return lines.find((line) => line.id === id);
}

async function mirrorVideo(ownerId: string, projectId: string, sourceUrl: string, name: string): Promise<string> {
  const { downloadStudioMedia } = await import("@/lib/vercel-blob-config");
  const response = await downloadStudioMedia(sourceUrl);
  if (!response.ok) throw new Error("MOTION_MIRROR_FAILED");
  const body = Buffer.from(await response.arrayBuffer());
  const uploaded = await persistQuotaCheckedBlob(ownerId, {
    pathname: `studio/${ownerId}/comedy/${projectId}/${name}.mp4`,
    body,
    contentType: "video/mp4",
    allowOverwrite: true,
    context: { projectId, uploadTarget: name, provider: "vidu" },
  });
  return uploaded.url;
}

export type ComedyPlateAssignment = {
  gardenStillId?: string;
  basketStillId?: string;
  cheffStillId?: string;
  gardenUpload?: { storageKey: string; url: string };
  basketUpload?: { storageKey: string; url: string };
  cheffUpload?: { storageKey: string; url: string };
};

export async function runCustomerComedyStep(input: {
  user: Customer;
  prompt: string;
  quoteId: string;
  projectId?: string | null;
  assignPlates?: ComedyPlateAssignment | null;
  confirmStill?: { slot: "garden" | "basket" | "cheff"; hc: number; replace?: boolean } | null;
}): Promise<ComedyStepResponse> {
  if (input.user.role === "admin") {
    return {
      ok: false,
      code: "CUSTOMER_REQUIRED",
      providerCalls: 0,
      creditsConsumed: 0,
      spentHc: 0,
      maxHc: 990,
      quoteId: input.quoteId,
      customerSummary: "De uitvoering hoort bij een gewone klant.",
    };
  }
  const quote = buildComedyProductionQuote("nl");
  const liveQuoteId = quoteIdFor(quote.lines);
  if (input.quoteId !== liveQuoteId || input.quoteId !== APPROVED_COMEDY_QUOTE_ID || quote.totalHc !== 990) {
    return {
      ok: false,
      code: "QUOTE_MISMATCH",
      providerCalls: 0,
      creditsConsumed: 0,
      spentHc: 0,
      maxHc: 990,
      quoteId: liveQuoteId,
      customerSummary: "De offerte komt niet overeen met het akkoord. Dit deel is niet gestart.",
    };
  }

  let projectId = input.projectId?.trim() || null;
  let state: ComedyRunState | null = null;
  if (projectId) {
    const project = await prisma.animationProject.findFirst({
      where: { id: projectId, ownerId: input.user.id },
      select: { studioHandoffJson: true },
    });
    state = project ? readComedyRunState(project.studioHandoffJson) : null;
    if (!state || state.quoteId !== APPROVED_COMEDY_QUOTE_ID) {
      return {
        ok: false,
        code: "PROJECT_NOT_FOUND",
        providerCalls: 0,
        creditsConsumed: 0,
        spentHc: 0,
        maxHc: 990,
        quoteId: liveQuoteId,
        customerSummary: "Dit project hoort niet bij de goedgekeurde offerte.",
      };
    }
  }

  if (state?.exportUrl && !isReuseFollowUp(input.prompt)) {
    return {
      ok: true,
      code: "EXPORT_READY",
      providerCalls: 0,
      creditsConsumed: 0,
      spentHc: state.spentHc,
      maxHc: state.maxHc,
      quoteId: state.quoteId,
      projectId: projectId ?? undefined,
      customerSummary: summary(state, "De eerdere export blijft staan"),
      exportUrl: state.exportUrl,
      playbackHref: state.playbackHref,
      editorHref: state.editorHref,
      version: state.version,
    };
  }

  const lookedUp = await platesFor(input.user.id);
  if (!state || !projectId) {
    state = {
      quoteId: liveQuoteId,
      maxHc: 990,
      spentHc: 0,
      providerUsd: 0,
      steps: {},
      musicVolume: REUSE_DEFAULT_MUSIC_VOLUME,
      endCardSeconds: REUSE_DEFAULT_END_CARD_SECONDS,
      prompt: input.prompt,
      plates: {},
    };
    projectId = await ensureProject(input.user.id, input.prompt, state);
  }
  state.plates = {
    garden: state.plates?.garden || lookedUp.garden || undefined,
    basket: state.plates?.basket || lookedUp.basket || undefined,
    cheff: state.plates?.cheff || undefined,
  };

  const assigned = await applyPlateAssignment(input.user.id, input.assignPlates);
  if (assigned === "rejected") {
    return {
      ok: false,
      code: "PLATE_NOT_OWNED",
      providerCalls: 0,
      creditsConsumed: 0,
      spentHc: state.spentHc,
      maxHc: state.maxHc,
      quoteId: state.quoteId,
      projectId,
      stillHc: state.stillHc ?? 0,
      customerSummary: "Dat beeld hoort niet bij dit account. Er is niets afgeschreven.",
    };
  }
  if (assigned.garden) state.plates.garden = assigned.garden;
  if (assigned.basket) state.plates.basket = assigned.basket;
  if (assigned.cheff) state.plates.cheff = assigned.cheff;

  if (input.confirmStill) {
    const confirmed = await confirmComedyStill({
      user: input.user,
      projectId,
      state,
      slot: input.confirmStill.slot,
      hc: input.confirmStill.hc,
      replace: input.confirmStill.replace === true && input.confirmStill.slot === "cheff",
    });
    if (!confirmed.ok) {
      return {
        ok: false,
        code: confirmed.code,
        providerCalls: 0,
        creditsConsumed: 0,
        spentHc: state.spentHc,
        maxHc: state.maxHc,
        quoteId: state.quoteId,
        projectId,
        stillHc: state.stillHc ?? 0,
        customerSummary: summary(state, confirmed.summary),
      };
    }
  }
  await saveState(projectId, state);

  const plates = {
    garden: state.plates.garden ?? null,
    basket: state.plates.basket ?? null,
    cheff: state.plates.cheff ?? null,
  };
  if (!plates.garden || !plates.basket || !plates.cheff) {
    return needsSources(input.user.id, projectId, state);
  }

  if (!(await probeWorkerComedyMontage())) {
    const panel = await needsSources(input.user.id, projectId, state);
    return {
      ...panel,
      code: "WORKER_TIMELINE_NOT_DEPLOYED",
      customerSummary:
        "De gekozen beelden staan op dit project. De montageroute op de worker is nog niet live. Er is niets van de 990 HC afgeschreven.",
    };
  }

  const steps = buildGenerativeExecutionSteps(quote.lines);
  const step = nextStep(steps, state);
  if (!step) {
    return {
      ok: true,
      code: "EXPORT_READY",
      providerCalls: 0,
      creditsConsumed: 0,
      spentHc: state.spentHc,
      maxHc: state.maxHc,
      quoteId: state.quoteId,
      projectId,
      customerSummary: summary(state, "Klaar"),
      exportUrl: state.exportUrl,
      playbackHref: state.playbackHref,
      editorHref: state.editorHref,
      version: state.version,
    };
  }

  let current: ComedyStepRecord | undefined = state.steps[step.id];
  if (
    step.kind !== "motion" &&
    step.kind !== "lipsync" &&
    current?.status === "running" &&
    current.startedAt &&
    Date.now() - current.startedAt < RUNNING_WINDOW_MS
  ) {
    return {
      ok: true,
      code: "RUNNING",
      providerCalls: 0,
      creditsConsumed: 0,
      spentHc: state.spentHc,
      maxHc: state.maxHc,
      quoteId: state.quoteId,
      projectId,
      stepId: step.id,
      customerSummary: summary(state, `${step.id} loopt nog`),
    };
  }
  if (comedyUnpaidFailureShouldClear(current)) {
    delete state.steps[step.id];
    current = undefined;
  } else if (current?.status === "failed" && current.providerStarted) {
    return {
      ok: false,
      code: "STEP_FAILED",
      providerCalls: 0,
      creditsConsumed: 0,
      spentHc: state.spentHc,
      maxHc: state.maxHc,
      quoteId: state.quoteId,
      projectId,
      stepId: step.id,
      customerSummary: summary(state, `${step.id} is niet opnieuw verstuurd`),
    };
  }

  if (step.kind === "timeline" || step.kind === "montage" || step.kind === "export" || step.kind === "editor") {
    const finished = await runMontage(input.user.id, projectId);
    if (!finished.ok) {
      return {
        ok: false,
        code: finished.code,
        providerCalls: 0,
        creditsConsumed: 0,
        spentHc: state.spentHc,
        maxHc: state.maxHc,
        quoteId: state.quoteId,
        projectId,
        stepId: step.id,
        customerSummary: summary(state, finished.code),
      };
    }
    for (const id of ["timeline", "montage", "export", "editor"]) {
      state.steps[id] = { status: "done", hc: 0 };
    }
    state.exportUrl = finished.exportUrl;
    state.playbackHref = finished.playbackHref;
    state.editorHref = finished.editorHref;
    state.version = finished.version;
    await saveState(projectId, state);
    return {
      ok: true,
      code: "EXPORT_READY",
      providerCalls: 0,
      creditsConsumed: 0,
      spentHc: state.spentHc,
      maxHc: state.maxHc,
      quoteId: state.quoteId,
      projectId,
      customerSummary: summary(state, `Export v${finished.version}`),
      exportUrl: finished.exportUrl,
      playbackHref: finished.playbackHref,
      editorHref: finished.editorHref,
      version: finished.version,
    };
  }

  const expected =
    step.kind === "motion" ? MOTION_UNIT_HC : step.hc;
  if (state.spentHc + expected > state.maxHc) {
    return {
      ok: false,
      code: "QUOTE_CAP_EXCEEDED",
      providerCalls: 0,
      creditsConsumed: 0,
      spentHc: state.spentHc,
      maxHc: state.maxHc,
      quoteId: state.quoteId,
      projectId,
      stepId: step.id,
      customerSummary: summary(state, "Het plafond van 990 HC is bereikt"),
    };
  }

  state.steps[step.id] = {
    ...(current ?? { hc: 0 }),
    status: "running",
    startedAt: Date.now(),
    hc: current?.hc ?? 0,
  };
  await saveState(projectId, state);

  try {
    const outcome = await performStep({
      user: input.user,
      projectId,
      step,
      line: lineFor(quote.lines, step.id),
      state,
      plates,
    });
    if (!outcome.ok && outcome.code === "RUNNING") {
      return {
        ok: true,
        code: "RUNNING",
        providerCalls: outcome.providerCalls ?? 0,
        creditsConsumed: 0,
        spentHc: state.spentHc,
        maxHc: state.maxHc,
        quoteId: state.quoteId,
        projectId,
        stepId: step.id,
        customerSummary: summary(state, `${step.id} wordt opgehaald`),
      };
    }
    if (!outcome.ok) {
      const kept = state.steps[step.id];
      if (outcome.code === "MOTION_FAILED" || outcome.code === "LIPSYNC_FAILED") {
        state.steps[step.id] = {
          ...(kept ?? { hc: 0 }),
          status: "failed",
          providerStarted: true,
          error: outcome.code,
        };
      } else if (!outcome.providerStarted && !kept?.providerJobId && !kept?.videoUrl) {
        delete state.steps[step.id];
      } else if (kept) {
        state.steps[step.id] = { ...kept, status: "running", error: outcome.code };
      }
      await saveState(projectId, state);
      return {
        ok: false,
        code: outcome.code,
        providerCalls: 0,
        creditsConsumed: 0,
        spentHc: state.spentHc,
        maxHc: state.maxHc,
        quoteId: state.quoteId,
        projectId,
        stepId: step.id,
        customerSummary: summary(state, outcome.code),
      };
    }
    state.steps[step.id] = outcome.record;
    if (outcome.chargedHc > 0) {
      state.spentHc += outcome.chargedHc;
      state.providerUsd = Math.round((state.providerUsd + (outcome.providerUsd ?? 0)) * 10000) / 10000;
    }
    await saveState(projectId, state);
    const more = nextStep(steps, state);
    return {
      ok: true,
      code: more ? "STEP_SAVED" : "EXPORT_READY",
      providerCalls: outcome.providerCalls,
      creditsConsumed: outcome.chargedHc,
      spentHc: state.spentHc,
      maxHc: state.maxHc,
      quoteId: state.quoteId,
      projectId,
      stepId: step.id,
      customerSummary: summary(state, `${step.id} opgeslagen`),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "STEP_FAILED";
    const previous = state.steps[step.id];
    if (previous?.providerJobId) {
      state.steps[step.id] = { ...previous, status: "running", error: message.slice(0, 180) };
      await saveState(projectId, state);
      return {
        ok: true,
        code: "RUNNING",
        providerCalls: 0,
        creditsConsumed: 0,
        spentHc: state.spentHc,
        maxHc: state.maxHc,
        quoteId: state.quoteId,
        projectId,
        stepId: step.id,
        customerSummary: summary(state, "Het beeld wordt opnieuw opgehaald"),
      };
    }
    const paidAttempt = !message.includes("MUSIC_MOCK") && !message.includes("VOICE_MODEL");
    state.steps[step.id] = {
      status: "failed",
      providerStarted: paidAttempt,
      error: message.slice(0, 180),
      hc: previous?.hc ?? 0,
    };
    await saveState(projectId, state);
    return {
      ok: false,
      code: "STEP_FAILED",
      providerCalls: 0,
      creditsConsumed: 0,
      spentHc: state.spentHc,
      maxHc: state.maxHc,
      quoteId: state.quoteId,
      projectId,
      stepId: step.id,
      customerSummary: summary(state, message.slice(0, 120)),
    };
  }
}

async function performStep(input: {
  user: Customer;
  projectId: string;
  step: GenerativeExecutionStep;
  line: GenerativeQuoteLine | undefined;
  state: ComedyRunState;
  plates: { garden: string | null; basket: string | null; cheff: string | null };
}): Promise<
  | { ok: true; record: ComedyStepRecord; chargedHc: number; providerCalls: number; providerUsd?: number }
  | { ok: false; code: string; providerStarted: boolean; providerCalls?: number }
> {
  if (input.step.kind === "voice") {
    const scriptLine = DUTCH_COMEDY_LINES.find((line) => line.id === input.step.id.replace("nl-voice-", ""));
    const voice = scriptLine ? approvedVoiceForCharacter(scriptLine.characterId) : null;
    const spoken = input.line?.requestText || input.line?.spokenText;
    if (!voice || !spoken) return { ok: false, code: "VOICE_NOT_APPROVED", providerStarted: false };
    const request = buildVoiceRequest({
      script: spoken,
      voiceProfile: "warm_narrator",
      voiceLanguage: "nl",
      narrationMode: "dialogue",
      preset: getVoiceProfilePreset("warm_narrator"),
    });
    if (request.model_id !== "eleven_multilingual_v2") {
      return { ok: false, code: "VOICE_MODEL_NOT_V2", providerStarted: false };
    }
    const gated = await chargeStep({
      user: input.user,
      projectId: input.projectId,
      actionType: "voice_generation",
      expectedHc: input.step.hc,
      isFailure: () => false,
      execute: async () => {
        const audio = await synthesizeElevenLabsSpeech({
          request,
          voiceProfile: formatLibraryVoiceProfileRef(voice.voiceId),
        });
        if (audio.providerModelId !== "eleven_multilingual_v2") {
          throw new Error("VOICE_MODEL_NOT_V2");
        }
        const stored = await uploadStoryboardVoiceAudio({
          ownerId: input.user.id,
          storyboardId: input.projectId,
          language: "nl",
          voiceAssetId: input.step.id,
          audioBuffer: audio.audioBuffer,
          contentType: "audio/mpeg",
        });
        return { url: stored.audioUrl, durationSeconds: audio.durationSeconds };
      },
    });
    if (!gated.ok) return { ok: false, code: gated.code, providerStarted: false };
    return {
      ok: true,
      chargedHc: gated.hc,
      providerCalls: 1,
      providerUsd: input.line?.providerUsd ?? undefined,
      record: {
        status: "done",
        audioUrl: gated.result.url,
        durationSeconds: gated.result.durationSeconds,
        hc: gated.hc,
        providerUsd: input.line?.providerUsd ?? undefined,
        providerStarted: true,
      },
    };
  }

  if (input.step.kind === "music") {
    const seconds = Math.max(5, Math.round(input.line?.durationSeconds ?? 14));
    const gated = await chargeStep({
      user: input.user,
      projectId: input.projectId,
      actionType: "music_generation",
      expectedHc: input.step.hc,
      isFailure: () => false,
      execute: async () => {
        const audio = await generateElevenLabsMusic({
          prompt: "Instrumental reggae dub, no vocals, warm bass, sunny and playful, short comedy bed",
          durationSeconds: seconds,
          instrumental: true,
        });
        if (audio.provider === "mock") throw new Error("MUSIC_MOCK_REFUSED");
        const stored = await uploadStoryboardVoiceAudio({
          ownerId: input.user.id,
          storyboardId: input.projectId,
          language: "music",
          voiceAssetId: input.step.id,
          audioBuffer: audio.audioBuffer,
          contentType: "audio/mpeg",
        });
        return { url: stored.audioUrl, durationSeconds: audio.durationSeconds, provider: audio.provider };
      },
    });
    if (!gated.ok) return { ok: false, code: gated.code, providerStarted: false };
    return {
      ok: true,
      chargedHc: gated.hc,
      providerCalls: 1,
      providerUsd: input.line?.providerUsd ?? undefined,
      record: {
        status: "done",
        audioUrl: gated.result.url,
        durationSeconds: gated.result.durationSeconds,
        hc: gated.hc,
        providerStarted: true,
      },
    };
  }

  if (input.step.kind === "lipsync") {
    const voiceId = input.step.id.replace("-lipsync-", "-voice-");
    const audioUrl = input.state.steps[voiceId]?.audioUrl;
    const scriptLine = DUTCH_COMEDY_LINES.find((line) => line.id === input.step.id.replace("nl-lipsync-", ""));
    if (!audioUrl || !scriptLine) return { ok: false, code: "LIPSYNC_WITHOUT_VOICE", providerStarted: false };
    const character = await prisma.studioCharacter.findFirst({
      where: { id: scriptLine.characterId, ownerId: input.user.id },
      select: { referenceImageUrl: true },
    });
    const portraitUrl = character?.referenceImageUrl ?? "";
    if (!portraitUrl.startsWith("http")) return { ok: false, code: "CHARACTER_STILL_MISSING", providerStarted: false };
    const imageUrl = comedyLipsyncPlate({
      stepId: input.step.id,
      portraitUrl,
      gardenUrl: input.plates.garden,
      basketUrl: input.plates.basket,
      cheffUrl: input.plates.cheff,
    });
    const existing = input.state.steps[input.step.id];
    let providerJobId = existing?.providerJobId;
    let createdThisCall = false;
    if (!providerJobId) {
      const started = await startReplicateSonicLipsync({
        ownerId: input.user.id,
        projectId: input.projectId,
        imageUrl,
        audioUrl,
        name: input.step.id,
      });
      if (!started.ok) return { ok: false, code: "LIPSYNC_FAILED", providerStarted: false };
      providerJobId = started.providerJobId;
      createdThisCall = true;
      input.state.steps[input.step.id] = {
        status: "running",
        providerJobId,
        providerStarted: true,
        hc: existing?.hc ?? 0,
        startedAt: Date.now(),
      };
      await saveState(input.projectId, input.state);
    }
    if (existing?.videoUrl && (existing.hc ?? 0) >= input.step.hc) {
      return {
        ok: true,
        chargedHc: 0,
        providerCalls: 0,
        record: {
          status: "done",
          videoUrl: existing.videoUrl,
          providerJobId,
          durationSeconds: existing.durationSeconds ?? input.state.steps[voiceId]?.durationSeconds,
          hc: existing.hc,
          providerStarted: true,
        },
      };
    }
    const prediction = await getReplicatePrediction(providerJobId);
    if (!prediction || prediction.status === "starting" || prediction.status === "processing") {
      input.state.steps[input.step.id] = {
        status: "running",
        providerJobId,
        providerStarted: true,
        videoUrl: existing?.videoUrl,
        hc: existing?.hc ?? 0,
        startedAt: Date.now(),
      };
      await saveState(input.projectId, input.state);
      return { ok: false, code: "RUNNING", providerStarted: true, providerCalls: createdThisCall ? 1 : 0 };
    }
    if (prediction.status !== "succeeded") {
      return { ok: false, code: "LIPSYNC_FAILED", providerStarted: true, providerCalls: createdThisCall ? 1 : 0 };
    }
    const output = prediction.output;
    const remoteUrl = typeof output === "string" ? output : Array.isArray(output) ? String(output[0] ?? "") : "";
    if (!remoteUrl.startsWith("http")) {
      return { ok: false, code: "LIPSYNC_FAILED", providerStarted: true, providerCalls: createdThisCall ? 1 : 0 };
    }
    const videoUrl =
      existing?.videoUrl ??
      (await mirrorVideo(input.user.id, input.projectId, remoteUrl, input.step.id));
    input.state.steps[input.step.id] = {
      status: "running",
      providerJobId,
      providerStarted: true,
      videoUrl,
      hc: existing?.hc ?? 0,
      startedAt: existing?.startedAt ?? Date.now(),
    };
    await saveState(input.projectId, input.state);
    const gated = await chargeStep({
      user: input.user,
      projectId: input.projectId,
      actionType: "lipsync_talking_avatar",
      expectedHc: input.step.hc,
      isFailure: () => false,
      execute: async () => ({ videoUrl }),
    });
    if (!gated.ok) return { ok: false, code: gated.code, providerStarted: false, providerCalls: createdThisCall ? 1 : 0 };
    return {
      ok: true,
      chargedHc: gated.hc,
      providerCalls: createdThisCall ? 1 : 0,
      providerUsd: input.line?.providerUsd ?? undefined,
      record: {
        status: "done",
        videoUrl,
        providerJobId,
        durationSeconds: input.state.steps[voiceId]?.durationSeconds,
        hc: (existing?.hc ?? 0) + gated.hc,
        providerStarted: true,
      },
    };
  }

  if (input.step.kind === "motion") {
    const plate = input.step.id.includes("basket") ? input.plates.basket : input.plates.garden;
    if (!plate) return { ok: false, code: "MOTION_PLATE_MISSING", providerStarted: false };
    const existing = input.state.steps[input.step.id];
    let providerJobId = existing?.providerJobId;
    if (!providerJobId) {
      const provider = new ViduVideoProvider();
      const created = await provider.createStartEndVideoJob({
        transitionId: input.step.id,
        projectId: input.projectId,
        startImageUrl: plate,
        endImageUrl: plate,
        prompt: input.step.id.includes("basket")
          ? "Gentle push in on the same character holding a basket of ripe tomatoes, bell peppers and chillies. Keep his face visible. No text, vertical"
          : "Gentle push in on the same character in the garden. Keep his face and the plants recognizable. No text, vertical",
        durationSeconds: MOTION_SECONDS,
        aspectRatio: "9:16",
        stylePreset: "cinematic",
        providerModel: "viduq3-turbo",
        providerResolution: "720p",
        providerDurationSeconds: MOTION_SECONDS,
      });
      providerJobId = created.providerJobId;
      input.state.steps[input.step.id] = {
        status: "running",
        providerJobId,
        providerStarted: true,
        unitsCharged: 0,
        hc: existing?.hc ?? 0,
        startedAt: Date.now(),
      };
      await saveState(input.projectId, input.state);
    }
    const createdThisCall = !existing?.providerJobId;
    const provider = new ViduVideoProvider();
    const polled = await provider.getVideoJobStatus(providerJobId);
    if (polled.status === "failed") {
      return { ok: false, code: "MOTION_FAILED", providerStarted: true, providerCalls: createdThisCall ? 1 : 0 };
    }
    if (polled.status !== "completed" || !polled.outputVideoUrl) {
      input.state.steps[input.step.id] = {
        status: "running",
        providerJobId,
        providerStarted: true,
        unitsCharged: existing?.unitsCharged ?? 0,
        hc: existing?.hc ?? 0,
        startedAt: Date.now(),
      };
      await saveState(input.projectId, input.state);
      return { ok: false, code: "RUNNING", providerStarted: true, providerCalls: createdThisCall ? 1 : 0 };
    }
    const videoUrl =
      existing?.videoUrl ??
      (await mirrorVideo(input.user.id, input.projectId, polled.outputVideoUrl, input.step.id));
    const unitsCharged = existing?.unitsCharged ?? 0;
    if (unitsCharged >= 2 && videoUrl) {
      return {
        ok: true,
        chargedHc: 0,
        providerCalls: 0,
        record: {
          status: "done",
          videoUrl,
          durationSeconds: MOTION_SECONDS,
          providerJobId,
          unitsCharged: 2,
          hc: existing?.hc ?? MOTION_UNIT_HC * 2,
          providerStarted: true,
        },
      };
    }
    const measuredCredits = polled.providerCreditsUsed;
    const firstProviderCharge = unitsCharged === 0;
    const gated = await chargeStep({
      user: input.user,
      projectId: input.projectId,
      actionType: "motion_render",
      expectedHc: MOTION_UNIT_HC,
      relatedJobId: providerJobId,
      isFailure: () => false,
      execute: async () => ({ videoUrl }),
      buildCostEvent: () => {
        if (!firstProviderCharge) {
          return {
            provider: "vidu",
            costActionType: COST_ACTION.VIDU_RENDER,
            unitType: COST_UNIT.CREDITS,
            unitsUsed: 0,
            unitCostUsd: 0,
            userId: input.user.id,
            projectId: input.projectId,
            relatedJobId: providerJobId,
            isEstimated: false,
            estimateReason: "no_additional_provider_request",
            metadataJson: {
              studioActionType: "motion_render",
              costLayer: "catalog_repeat",
              providerJobId,
              note: "Second catalog unit of the same Vidu job. No second provider request.",
            },
          } satisfies ProviderCostSpec;
        }
        if (measuredCredits != null && measuredCredits > 0) {
          return {
            provider: "vidu",
            costActionType: COST_ACTION.VIDU_RENDER,
            unitType: COST_UNIT.CREDITS,
            unitsUsed: measuredCredits,
            unitCostUsd: UNIT_COST_USD.vidu_credit,
            userId: input.user.id,
            projectId: input.projectId,
            relatedJobId: providerJobId,
            isEstimated: true,
            estimateReason: "calculated_from_measured_vidu_credits",
            metadataJson: {
              studioActionType: "motion_render",
              costLayer: "calculated",
              measuredCredits,
              calculatedUsd: Math.round(measuredCredits * UNIT_COST_USD.vidu_credit * 10000) / 10000,
              invoicedUsd: null,
              invoicedReason: "Vidu returned credits, not a USD invoice",
            },
          } satisfies ProviderCostSpec;
        }
        return null;
      },
    });
    if (!gated.ok) {
      input.state.steps[input.step.id] = {
        status: "running",
        videoUrl,
        providerJobId,
        providerStarted: true,
        unitsCharged,
        hc: existing?.hc ?? 0,
      };
      await saveState(input.projectId, input.state);
      return { ok: false, code: gated.code, providerStarted: false };
    }
    const nextUnits = unitsCharged + 1;
    return {
      ok: true,
      chargedHc: gated.hc,
      providerCalls: unitsCharged === 0 ? 1 : 0,
      providerUsd: nextUnits === 1 ? input.line?.providerUsd ?? undefined : 0,
      record: {
        status: nextUnits >= 2 ? "done" : "running",
        videoUrl,
        durationSeconds: MOTION_SECONDS,
        providerJobId,
        unitsCharged: nextUnits,
        hc: (existing?.hc ?? 0) + gated.hc,
        providerStarted: true,
        startedAt: Date.now(),
      },
    };
  }

  return { ok: false, code: "STEP_UNSUPPORTED", providerStarted: false };
}

async function runMontage(
  userId: string,
  projectId: string
): Promise<
  | { ok: true; exportUrl: string; playbackHref: string; editorHref: string; version: number }
  | { ok: false; code: string }
> {
  if (isVideoRenderWorkerMode()) {
    const result = await requestWorkerComedyMontage({ userId, projectId });
    if (
      (result.code === "RUNNING" || result.status === "running") &&
      typeof result.exportUrl !== "string"
    ) {
      return { ok: false, code: "RUNNING" };
    }
    if (result.ok !== true || typeof result.exportUrl !== "string") {
      return { ok: false, code: typeof result.code === "string" ? result.code : "MONTAGE_FAILED" };
    }
    return {
      ok: true,
      exportUrl: result.exportUrl,
      playbackHref: String(result.playbackHref ?? `/videos/${projectId}`),
      editorHref: String(result.editorHref ?? `/videos/${projectId}/edit-version`),
      version: typeof result.version === "number" ? result.version : 1,
    };
  }
  try {
    const saved = await finishComedyMontage({ userId, projectId });
    return { ok: true, ...saved };
  } catch (error) {
    return { ok: false, code: error instanceof Error ? error.message : "MONTAGE_FAILED" };
  }
}

export async function runComedyMontageFollowUp(input: {
  user: Customer;
  projectId: string;
  prompt: string;
}): Promise<ComedyStepResponse> {
  const project = await prisma.animationProject.findFirst({
    where: { id: input.projectId, ownerId: input.user.id },
    select: { studioHandoffJson: true },
  });
  const state = project ? readComedyRunState(project.studioHandoffJson) : null;
  if (!state?.exportUrl) {
    return {
      ok: false,
      code: "NOT_READY",
      providerCalls: 0,
      creditsConsumed: 0,
      spentHc: state?.spentHc ?? 0,
      maxHc: state?.maxHc ?? 990,
      quoteId: state?.quoteId ?? APPROVED_COMEDY_QUOTE_ID,
      customerSummary: "Er is nog geen export om lokaal aan te passen.",
    };
  }
  const change = readReuseMediaAdjustment(input.prompt, {
    musicVolume: state.musicVolume,
    endCardSeconds: state.endCardSeconds,
  });
  state.musicVolume = change.musicVolume ?? state.musicVolume;
  state.endCardSeconds = change.endCardSeconds ?? state.endCardSeconds;
  state.montageStartedAt = new Date().toISOString();
  state.montageBaselineVersion = state.version ?? 1;
  delete state.montageDiagnostic;
  await saveState(input.projectId, state);
  const finished = await runMontage(input.user.id, input.projectId);
  if (!finished.ok) {
    return {
      ok: false,
      code: finished.code,
      providerCalls: 0,
      creditsConsumed: 0,
      spentHc: state.spentHc,
      maxHc: state.maxHc,
      quoteId: state.quoteId,
      projectId: input.projectId,
      customerSummary: summary(state, finished.code),
    };
  }
  state.exportUrl = finished.exportUrl;
  state.playbackHref = finished.playbackHref;
  state.editorHref = finished.editorHref;
  state.version = finished.version;
  await saveState(input.projectId, state);
  return {
    ok: true,
    code: "EXPORT_READY",
    providerCalls: 0,
    creditsConsumed: 0,
    spentHc: state.spentHc,
    maxHc: state.maxHc,
    quoteId: state.quoteId,
    projectId: input.projectId,
    customerSummary: summary(state, `Montage v${finished.version} · eerdere export blijft bewaard`),
    exportUrl: finished.exportUrl,
    playbackHref: finished.playbackHref,
    editorHref: finished.editorHref,
    version: finished.version,
  };
}
