import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  buildComedyProductionQuote,
  prepareGenerativeScenePlan,
  quoteIdFor,
} from "@/lib/studio-generative-chat";
import {
  GENERATIVE_PROVIDER_EXECUTION_OPEN,
  buildGenerativeExecutionSteps,
  dispatchApprovedProduction,
} from "@/lib/studio-generative-execution";
import { COMEDY_PICTURE_ORDER } from "@/lib/studio-generative-montage";
import {
  isComedyPreparationPrompt,
  requestsGenerativeProduction,
} from "@/lib/studio-generative-request";
import { isReuseFollowUp } from "@/lib/studio-reuse-media-request";
import { interpretCustomerProductionRequest } from "@/lib/studio-motion-route";
import { isVideoRenderWorkerMode } from "@/lib/video-render-mode";
import { requestWorkerContinuityEdit } from "@/lib/video-worker-client";
import { executeExistingContinuityEdit } from "@/server/studio/existing-continuity-edit";
import { requireActiveUser } from "@/server/auth/permissions";
import { getCentralHcWallet, isHcCentralAdapterReady } from "@/server/studio-account/hc-central-adapter";
import { readComedyRunState } from "@/server/studio/generative-montage-production";
import {
  runComedyMontageFollowUp,
  runCustomerComedyStep,
  type ComedyPlateAssignment,
} from "@/server/studio/generative-production-run";
import { directedDialoguePreview } from "@/lib/studio-directed-comedy";
import {
  advanceDialogueLipsync,
  advanceDialogueMotion,
  directedMediaUrl,
  generateDialogueSfx,
  readDirectedDialogue,
  startDialogueLipsync,
  startDialogueMotion,
  startDialoguePlate,
  startRestoredDialoguePlate,
  recordDialogueRepairCharge,
  startProofMotion,
  advanceProofMotion,
  startProofLipsync,
  advanceProofLipsync,
  storeDialoguePlayback,
  storeProofPlayback,
  storeDialogueSlice,
  storeProofSlice,
  startIsolatedCheffLipsync,
  advanceIsolatedCheffLipsync,
  chargeCheffMouth,
  startSync3Proof,
  advanceSync3Proof,
  startSync3BoxProof,
  advanceSync3BoxProof,
  correctCheffSpeakerFace,
  reviewSync3BoxProof,
} from "@/server/studio/directed-dialogue-job";
import {
  requestWorkerDialogueFaceFrames,
  requestWorkerProofCompact,
} from "@/lib/video-worker-client";
import { createPronunciationTake } from "@/server/studio/comedy-performance-trial";
import { customerFacingExportUrl } from "@/lib/studio-customer-facing-media";
import { streamStoredCustomerMedia } from "@/server/studio/customer-asset-media";

export const maxDuration = 300;

/**
 * Read the stored comedy job. A timed-out browser request is not a failed render.
 * This does not start a provider call, a montage, or an HC charge.
 */
export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const url = new URL(request.url);
  const directed = url.searchParams.get("directed")?.trim() ?? "";
  const projectId = url.searchParams.get("projectId")?.trim() ?? "";
  if (directed === "play" || directed === "proof-play" || directed === "proof-compact" || directed === "proof-cheff-isolate" || directed === "proof-cheff-lipsync" || directed === "proof-cheff-restore" || directed === "proof-cheff-mouth" || directed === "proof-cheff-compare" || directed === "proof-slice-cheff" || directed === "proof-sync3" || directed === "proof-sync3-source" || directed === "proof-sync3-frame" || directed === "proof-sync3-boxes" || directed === "proof-sync3-box" || directed === "proof-sync3-mouth" || directed === "proof-vidu-cheff" || directed === "proof-motion" || directed === "restored-plate" || directed === "pronunciation" || directed === "ref-rasta" || directed === "ref-cheff" || directed.startsWith("plate") || directed.startsWith("motion") || directed.startsWith("slice-") || directed.startsWith("lipsync-") || directed.startsWith("sfx-")) {
    const mediaUrl = await directedMediaUrl({ userId: user.id, projectId, kind: directed });
    if (!mediaUrl) {
      return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
    }
    const filename = directed === "play" || directed === "proof-play" ? "dialogue-proof.mp4" : directed === "proof-compact" ? "dialogue-proof-compact.mp4" : directed === "proof-cheff-restore" ? "dialogue-cheff-restore.mp4" : directed === "proof-cheff-mouth" ? "dialogue-cheff-mouth.mp4" : directed === "proof-cheff-compare" ? "dialogue-cheff-compare.mp4" : directed === "proof-sync3" ? "dialogue-sync3.mp4" : directed === "proof-sync3-source" ? "dialogue-sync3-source.mp4" : directed === "proof-sync3-frame" ? "dialogue-sync3-frame.png" : directed === "proof-vidu-cheff" ? "dialogue-vidu-cheff.mp4" : directed === "pronunciation" ? "punchline-pronunciation.mp3" : directed === "restored-plate" ? "dialogue-plate-restored.png" : directed.startsWith("ref-") ? `${directed}.png` : directed.includes("sfx") ? `${directed}.mp3` : directed === "plate" ? "dialogue-plate.png" : `${directed}.mp4`;
    const download = url.searchParams.get("download") === "1";
    const inline = directed === "play" || directed === "proof-play" || directed === "proof-compact" || directed === "proof-cheff-isolate" || directed === "proof-cheff-lipsync" || directed === "proof-cheff-restore" || directed === "proof-cheff-mouth" || directed === "proof-cheff-compare" || directed === "proof-slice-cheff" || directed === "proof-sync3" || directed === "proof-sync3-source" || directed === "proof-sync3-frame" || directed === "proof-sync3-boxes" || directed === "proof-sync3-box" || directed === "proof-sync3-mouth" || directed === "proof-vidu-cheff" || directed === "proof-motion" || directed === "restored-plate" || directed === "pronunciation" || directed.startsWith("ref-");
    return streamStoredCustomerMedia({
      stored: mediaUrl,
      range: request.headers.get("range"),
      download: download || !inline,
      filename,
    });
  }
  if (directed === "status") {
    const job = await readDirectedDialogue({ userId: user.id, projectId });
    if (!job) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
    return NextResponse.json({ ok: true, ...job, providerCalls: 0, creditsConsumed: 0 });
  }
  if (!projectId) {
    return NextResponse.json({ ok: false, code: "PROJECT_REQUIRED", providerCalls: 0, creditsConsumed: 0 }, { status: 400 });
  }
  const project = await prisma.animationProject.findFirst({
    where: { id: projectId, ownerId: user.id },
    select: { status: true, studioHandoffJson: true },
  });
  if (!project) {
    return NextResponse.json({ ok: false, code: "NOT_FOUND", providerCalls: 0, creditsConsumed: 0 }, { status: 404 });
  }
  const state = readComedyRunState(project.studioHandoffJson);
  if (!state) {
    return NextResponse.json({ ok: true, code: "IDLE", projectId, providerCalls: 0, creditsConsumed: 0 });
  }
  const base = {
    ok: true,
    projectId,
    providerCalls: 0,
    creditsConsumed: 0,
    spentHc: state.spentHc,
    stillHc: state.stillHc ?? 0,
    maxHc: state.maxHc,
    quoteId: state.quoteId,
    version: state.version ?? 1,
  };
  const previousExport =
    state.exportUrl && state.playbackHref && state.editorHref
      ? {
          exportUrl: customerFacingExportUrl(projectId, state.exportUrl) ?? state.exportUrl,
          playbackHref: state.playbackHref,
          editorHref: state.editorHref,
        }
      : null;
  if (state.montageDiagnostic) {
    return NextResponse.json({
      ...base,
      code: "MONTAGE_HELD",
      ...previousExport,
      customerSummary: "De montage is mislukt. De vorige versie blijft staan.",
    });
  }
  const startedAt = Date.parse(state.montageStartedAt ?? "");
  const baseline = state.montageBaselineVersion;
  const stillThisAttempt =
    !Number.isFinite(baseline) || (state.version ?? 1) <= (baseline as number);
  if (Number.isFinite(startedAt) && stillThisAttempt) {
    const ageMs = Date.now() - startedAt;
    if (ageMs < 20 * 60 * 1000) {
      return NextResponse.json({
        ...base,
        code: "RUNNING",
        ...previousExport,
        customerSummary: "De montage loopt nog",
      });
    }
    return NextResponse.json({
      ...base,
      code: "MONTAGE_HELD",
      ...previousExport,
      customerSummary: "De montage is mislukt. De vorige versie blijft staan.",
    });
  }
  if (previousExport) {
    return NextResponse.json({
      ...base,
      code: "EXPORT_READY",
      ...previousExport,
      customerSummary: `Export v${state.version ?? 1}`,
    });
  }
  if (project.status === "rendering" || Object.values(state.steps).some((step) => step.status === "running")) {
    return NextResponse.json({
      ...base,
      code: "RUNNING",
      customerSummary: "De montage loopt nog",
    });
  }
  return NextResponse.json({ ...base, code: "IDLE" });
}

type Body = {
  prompt?: string;
  language?: "nl" | "en";
  quoteId?: string;
  projectId?: string;
  assignPlates?: ComedyPlateAssignment;
  confirmStill?: { slot?: "garden" | "basket" | "cheff"; hc?: number; replace?: boolean };
  directedDialogue?: "preview" | "plate" | "restore-plate" | "record-repair" | "proof-motion" | "advance-proof" | "proof-lipsync" | "advance-proof-lipsync" | "proof-face" | "proof-compact" | "proof-cheff-isolate" | "advance-cheff-isolate" | "charge-cheff-mouth" | "proof-sync3" | "advance-proof-sync3" | "proof-sync3-boxes" | "advance-proof-sync3-boxes" | "correct-speaker-face" | "review-sync3-mouth" | "pronunciation" | "motion" | "advance" | "lipsync" | "advance-lipsync" | "sfx";
  point?: [number, number];
};

/**
 * Quote and hold for a generative customer-chat request.
 * Does not call voice, motion, or lipsync providers and does not debit HC.
 */
export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;

  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const projectId = String(form.get("projectId") ?? "").trim();
    const kind = String(form.get("kind") ?? "slice").trim();
    const speaker = String(form.get("speaker") ?? "").trim();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, code: "SLICE_REQUIRED", providerCalls: 0, creditsConsumed: 0 }, { status: 400 });
    }
    const bodyBuffer = Buffer.from(await file.arrayBuffer());
    const stored = kind === "playback"
      ? await storeDialoguePlayback({ user, projectId, body: bodyBuffer })
      : kind === "proof-playback"
        ? await storeProofPlayback({ user, projectId, body: bodyBuffer })
        : kind === "proof-slice"
          ? await storeProofSlice({ user, projectId, speaker, body: bodyBuffer })
          : await storeDialogueSlice({
              user,
              projectId,
              speaker,
              body: bodyBuffer,
            });
    return NextResponse.json(stored, { status: stored.ok ? 200 : stored.status });
  }

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ ok: false, code: "INVALID_JSON" }, { status: 400 });
  }

  if (body.directedDialogue) {
    const projectId = body.projectId?.trim() ?? "";
    if (!projectId && body.directedDialogue !== "preview") {
      return NextResponse.json({ ok: false, code: "PROJECT_REQUIRED", providerCalls: 0, creditsConsumed: 0 }, { status: 400 });
    }
    if (body.directedDialogue === "preview") {
      return NextResponse.json({
        ok: true,
        code: "DIRECTED_PREVIEW",
        providerCalls: 0,
        creditsConsumed: 0,
        preview: directedDialoguePreview(),
        customerSummary: "Eerst het gezamenlijke tuinbeeld. Daarna beweging. Lipsync stuurt één gezicht per keer aan op die video. Sonic wordt niet gebruikt.",
      });
    }
    if (body.directedDialogue === "charge-cheff-mouth") {
      const result = await chargeCheffMouth({ user, projectId });
      return NextResponse.json(
        { ...result, providerCalls: 0, creditsConsumed: 0, viduCalled: false },
        { status: result.ok ? 200 : "status" in result ? result.status : 500 },
      );
    }
    if (body.directedDialogue === "proof-cheff-isolate" || body.directedDialogue === "advance-cheff-isolate") {
      const result = body.directedDialogue === "proof-cheff-isolate"
        ? await startIsolatedCheffLipsync({ user, projectId })
        : await advanceIsolatedCheffLipsync({ user, projectId });
      const providerCalls = body.directedDialogue === "proof-cheff-isolate" && result.ok && !("already" in result && result.already) ? 1 : 0;
      return NextResponse.json(
        { ...result, providerCalls, creditsConsumed: 0, viduCalled: providerCalls === 1 },
        { status: result.ok ? 200 : "status" in result ? result.status : 500 },
      );
    }
    if (body.directedDialogue === "proof-sync3" || body.directedDialogue === "advance-proof-sync3") {
      const result = body.directedDialogue === "proof-sync3"
        ? await startSync3Proof({ user, projectId })
        : await advanceSync3Proof({ user, projectId });
      const providerCalls = body.directedDialogue === "proof-sync3" && result.ok && !("already" in result && result.already) ? 1 : 0;
      return NextResponse.json(
        { ...result, providerCalls, creditsConsumed: 0, viduCalled: false },
        { status: result.ok ? 200 : "status" in result ? result.status : 500 },
      );
    }
    if (body.directedDialogue === "correct-speaker-face") {
      const point = body.point;
      if (!point || point.length !== 2 || !Number.isInteger(point[0]) || !Number.isInteger(point[1])) {
        return NextResponse.json({ ok: false, code: "SPEAKER_FACE_OUTSIDE", providerCalls: 0, creditsConsumed: 0, viduCalled: false }, { status: 400 });
      }
      const result = await correctCheffSpeakerFace({ user, projectId, point: [point[0], point[1]] });
      return NextResponse.json(
        { ...result, providerCalls: 0, creditsConsumed: 0, viduCalled: false },
        { status: result.ok ? 200 : "status" in result ? result.status : 500 },
      );
    }
    if (body.directedDialogue === "review-sync3-mouth") {
      const result = await reviewSync3BoxProof({ user, projectId });
      return NextResponse.json(
        { ...result, providerCalls: 0, creditsConsumed: 0, viduCalled: false },
        { status: result.ok ? 200 : "status" in result ? result.status : 500 },
      );
    }
    if (body.directedDialogue === "proof-sync3-boxes" || body.directedDialogue === "advance-proof-sync3-boxes") {
      const result = body.directedDialogue === "proof-sync3-boxes"
        ? await startSync3BoxProof({ user, projectId })
        : await advanceSync3BoxProof({ user, projectId });
      const providerCalls = body.directedDialogue === "proof-sync3-boxes" && result.ok && !("already" in result && result.already) && !("code" in result) ? 1 : 0;
      return NextResponse.json(
        { ...result, providerCalls, creditsConsumed: 0, viduCalled: false },
        { status: result.ok ? 200 : "status" in result ? result.status : 500 },
      );
    }
    if (body.directedDialogue === "proof-face" || body.directedDialogue === "proof-compact") {
      const result = body.directedDialogue === "proof-face"
        ? await requestWorkerDialogueFaceFrames({ userId: user.id, projectId, slot: "handoff" })
        : await requestWorkerProofCompact({ userId: user.id, projectId });
      return NextResponse.json(
        {
          ok: result.ok === true,
          code: typeof result.code === "string" ? result.code : "WORKER_FAILED",
          already: result.already === true,
          viduCalled: false,
          providerCalls: 0,
          creditsConsumed: 0,
          faces: result.faces ?? null,
          pauseSeconds: result.pauseSeconds ?? null,
          durationSeconds: result.durationSeconds ?? null,
        },
        { status: result.ok === true ? 200 : 409 },
      );
    }
    const result = body.directedDialogue === "plate"
      ? await startDialoguePlate({ user, projectId })
      : body.directedDialogue === "restore-plate"
        ? await startRestoredDialoguePlate({ user, projectId })
      : body.directedDialogue === "record-repair"
        ? await recordDialogueRepairCharge({ user, projectId })
      : body.directedDialogue === "proof-motion"
        ? await startProofMotion({ user, projectId })
      : body.directedDialogue === "advance-proof"
        ? await advanceProofMotion({ user, projectId })
      : body.directedDialogue === "proof-lipsync"
        ? await startProofLipsync({ user, projectId })
      : body.directedDialogue === "advance-proof-lipsync"
        ? await advanceProofLipsync({ user, projectId })
      : body.directedDialogue === "pronunciation"
        ? await createPronunciationTake({ user, projectId })
      : body.directedDialogue === "motion"
        ? await startDialogueMotion({ user, projectId })
        : body.directedDialogue === "lipsync"
          ? await startDialogueLipsync({ user, projectId })
          : body.directedDialogue === "advance-lipsync"
            ? await advanceDialogueLipsync({ user, projectId })
            : body.directedDialogue === "sfx"
              ? await generateDialogueSfx({ user, projectId })
              : await advanceDialogueMotion({ user, projectId });
    const providerCalls = body.directedDialogue === "record-repair"
      ? 0
      : result.ok && "already" in result && result.already ? 0 : result.ok ? 1 : 0;
    return NextResponse.json(
      { ...result, providerCalls, creditsConsumed: 0 },
      { status: result.ok ? 200 : "status" in result ? result.status : 500 },
    );
  }

  const prompt = body.prompt?.trim() ?? "";
  const continuity = prompt ? interpretCustomerProductionRequest(prompt) : null;
  if (body.projectId && continuity) {
    if (!continuity.execute) {
      return NextResponse.json({
        ok: true,
        code: "QUOTE_ONLY",
        providerCalls: 0,
        creditsConsumed: 0,
        estimatedHc: continuity.estimatedHc,
        missing: continuity.missing,
        customerSummary: continuity.summary,
        projectId: body.projectId,
      });
    }
    if (isVideoRenderWorkerMode()) {
      const worker = await requestWorkerContinuityEdit({
        userId: user.id,
        projectId: body.projectId,
        prompt,
      });
      const status = worker.ok === true ? 200 : worker.code === "PROJECT_NOT_FOUND" ? 403 : 409;
      return NextResponse.json(worker, { status });
    }
    const edited = await executeExistingContinuityEdit({
      userId: user.id,
      projectId: body.projectId,
      prompt,
    });
    return NextResponse.json(edited, { status: edited.ok ? 200 : edited.code === "PROJECT_NOT_FOUND" ? 403 : 409 });
  }
  if (body.projectId && prompt && isReuseFollowUp(prompt)) {
    const followUp = await runComedyMontageFollowUp({
      user,
      projectId: body.projectId,
      prompt,
    });
    return NextResponse.json(followUp, { status: followUp.ok ? 200 : 409 });
  }
  if (!prompt || !requestsGenerativeProduction(prompt)) {
    return NextResponse.json(
      {
        ok: false,
        code: "NOT_GENERATIVE",
        slideshow: false,
        providerCalls: 0,
        creditsConsumed: 0,
      },
      { status: 422 }
    );
  }

  if (!isComedyPreparationPrompt(prompt)) {
    const scenePlan = prepareGenerativeScenePlan(prompt);
    return NextResponse.json({
      ok: scenePlan.code === "SCENE_PLAN_READY",
      code: scenePlan.code,
      slideshow: false,
      providerCalls: 0,
      creditsConsumed: 0,
      scenePlan,
    });
  }

  const quote = buildComedyProductionQuote("nl");
  const englishExtension = buildComedyProductionQuote("en");
  const quoteId = quoteIdFor(quote.lines);
  const linked = await prisma.user.findUnique({
    where: { id: user.id },
    select: { centralUserId: true },
  });
  let availableHc: number | null = null;
  if (linked?.centralUserId && isHcCentralAdapterReady()) {
    try {
      const wallet = await getCentralHcWallet(linked.centralUserId);
      availableHc = wallet.availableHc;
    } catch {
      availableHc = null;
    }
  }
  const walletCovers =
    availableHc != null && quote.totalHc != null && availableHc >= quote.totalHc;

  if (body.quoteId && body.quoteId !== quoteId) {
    return NextResponse.json(
      { ok: false, code: "QUOTE_MISMATCH", providerCalls: 0, creditsConsumed: 0 },
      { status: 409 }
    );
  }

  if (body.quoteId) {
    const confirmStill =
      body.confirmStill?.slot === "garden" ||
      body.confirmStill?.slot === "basket" ||
      body.confirmStill?.slot === "cheff"
        ? {
            slot: body.confirmStill.slot,
            hc: Number(body.confirmStill.hc),
            replace: body.confirmStill.replace === true,
          }
        : null;
    const step = await runCustomerComedyStep({
      user,
      prompt,
      quoteId: body.quoteId,
      projectId: body.projectId,
      assignPlates: body.assignPlates ?? null,
      confirmStill,
    });
    return NextResponse.json(step, { status: step.ok ? 200 : 409 });
  }

  const steps = buildGenerativeExecutionSteps(quote.lines);
  const spoken = quote.lines
    .filter((line) => line.action === "voice_generation" && line.spokenText)
    .map((line) => line.spokenText);
  const execution = await dispatchApprovedProduction({
    quoteId,
    approvalId: body.quoteId ?? null,
    execute: GENERATIVE_PROVIDER_EXECUTION_OPEN,
    steps,
    lines: quote.lines,
    runners: {
      voice: async () => {
        throw new Error("PAID_EXECUTION_DISABLED");
      },
      music: async () => {
        throw new Error("PAID_EXECUTION_DISABLED");
      },
      motion: async () => {
        throw new Error("PAID_EXECUTION_DISABLED");
      },
      lipsync: async () => {
        throw new Error("PAID_EXECUTION_DISABLED");
      },
      montage: async () => {
        throw new Error("PAID_EXECUTION_DISABLED");
      },
    },
  });

  return NextResponse.json({
    ok: true,
    code: body.quoteId ? execution.status : "QUOTE",
    slideshow: false,
    providerCalls: 0,
    creditsConsumed: 0,
    quoteId,
    quote,
    englishExtension,
    maxHc: quote.maxHc,
    customerSummary: `Offerte ${quoteId} · ${quote.totalHc ?? "—"} HC maximum · ${spoken.join(" · ")} · Bevestigen start geen providerverzoek.`,
    montage: {
      picture: COMEDY_PICTURE_ORDER,
      note: "Motion garden opens, six lipsync close-ups carry the lines, the basket motion closes. Voice files are the lipsync input and the one dialogue track. The music bed stops through the punchline.",
    },
    execution: {
      status: execution.status,
      started: execution.started,
      services: {
        voice: "generateStoryboardVoice",
        motion: "createViduMotionAdapter",
        lipsync: "executeLipSync",
        picture: "assembleComedyMontage",
        montage: "applySharedTimelineToMergedVideo",
      },
      order: execution.order,
    },
    availableHc,
    walletCovers,
    projectBound: false,
  });
}

export async function HEAD(request: Request) {
  const headers = new Headers(request.headers);
  headers.set("range", "bytes=0-0");
  const response = await GET(new Request(request.url, { method: "GET", headers }));
  return new NextResponse(null, { status: response.status, headers: response.headers });
}
