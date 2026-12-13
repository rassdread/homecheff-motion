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
import { requireActiveUser } from "@/server/auth/permissions";
import { getCentralHcWallet, isHcCentralAdapterReady } from "@/server/studio-account/hc-central-adapter";
import { readComedyRunState } from "@/server/studio/generative-montage-production";
import {
  runComedyMontageFollowUp,
  runCustomerComedyStep,
  type ComedyPlateAssignment,
} from "@/server/studio/generative-production-run";

export const maxDuration = 300;

/**
 * Read the stored comedy job. A timed-out browser request is not a failed render.
 * This does not start a provider call, a montage, or an HC charge.
 */
export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const projectId = new URL(request.url).searchParams.get("projectId")?.trim() ?? "";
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
          exportUrl: state.exportUrl,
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
};

/**
 * Quote and hold for a generative customer-chat request.
 * Does not call voice, motion, or lipsync providers and does not debit HC.
 */
export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ ok: false, code: "INVALID_JSON" }, { status: 400 });
  }

  const prompt = body.prompt?.trim() ?? "";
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
