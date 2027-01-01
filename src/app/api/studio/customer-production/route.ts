import { assertProductBudget, quoteProducts } from "@/server/studio/product-commercial-handoff";
import type { ProposalReference } from "@/lib/studio-2-customer-proposal";
import { productCommercialRequest } from "@/lib/studio-product-commercial";
import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { assertLocalTestDatabase } from "@/server/studio/customer-local-revision";
import { advanceLiveProduction, applyLiveMusicVolumeEdit, applyLiveSoundEdit, applyLiveStyleEdit, readLiveProduction } from "@/server/studio/customer-live-production";
import { isMusicVolumeInstruction } from "@/lib/studio-music-intent";
import { enqueueLiveProduction } from "@/server/studio/live-production-queue";
import { liveQuoteHash } from "@/server/studio/customer-live-production";
import { isEventSoundInstruction } from "@/lib/studio-event-sfx";
import { isStyleInstruction } from "@/lib/studio-live-style-edit";
import { parseLiveCaptionEdit } from "@/lib/studio-live-caption-revision";
import { parseLiveTimelineEdit } from "@/lib/studio-live-timeline-edit";
import { reviseCustomerSimulation, runCustomerSimulation } from "@/server/studio/customer-production-run";
import { isHomeCheffOwnerEmail } from "@/lib/studio-homecheff-brand-voice";
import { resolveRegenFreedom } from "@/lib/studio-regen-freedom";
import { prisma } from "@/lib/prisma";
import { fase573fPaidTestAllowed, fase573fShieldedQuote } from "@/lib/studio-fase573f-paid-test";
import { fase575PaidTestAllowed, fase575ShieldedQuote, fase575TransformationOnly } from "@/lib/studio-fase575-test-access";
import { customerSafeLiveError } from "@/lib/studio-live-customer-error";
import { planLiveShots } from "@/lib/studio-live-shot-plan";
import { isolatedCertificationPaidAllowed } from "@/lib/studio-fase576d-isolated-certification";
import { ensureIsolatedCertificationWallet } from "@/server/studio/isolated-cert-wallet";
import { readLocalMontageJob, retryLocalMontageJob } from "@/server/studio/local-montage-queue";
import { legacyChatExecution } from "@/lib/studio-chat-execution";
import { assertLiveReleaseCompatible } from "@/server/studio/live-release-gate";
import { chatPhotoReference, quoteChatPhotoMotion } from "@/server/studio/chat-photo-motion-quote";
import { enqueueChatPhotoMotion, readChatPhotoMotion } from "@/server/studio/chat-photo-motion-job";
import { isHcCentralAdapterReady } from "@/server/studio-account/hc-central-adapter";
import { customerOwnsLibraryReference } from "@/server/studio-library/library-selection-guard";
import { matchOwnedEpisodeLibrary } from "@/server/studio/customer-library-match";
import type { ChatExecutionReference } from "@/lib/studio-chat-execution";

export const maxDuration = 300;

function failure(error: unknown): NextResponse {
  const code = error instanceof Error ? error.message : "PRODUCTION_FAILED";
  const status = code === "PROJECT_NOT_FOUND" ? 404 : 409;
  return NextResponse.json({ ok: false, code, providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status });
}

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const url = new URL(request.url);
  if (url.searchParams.get("montageStatus") === "1") {
    const projectId = url.searchParams.get("projectId")?.trim() || undefined;
    const jobId = url.searchParams.get("jobId")?.trim() || undefined;
    if (!projectId && !jobId) return NextResponse.json({ ok: false, code: "PROJECT_REQUIRED" }, { status: 400 });
    const job = await readLocalMontageJob(user.id, projectId, jobId);
    return NextResponse.json({ ok: true, job }, { headers: { "Cache-Control": "private, no-store" } });
  }
  if (url.searchParams.get("quote") === "1") {
    const messages = (url.searchParams.get("messages") ?? "").split("\n").map((item) => item.trim()).filter(Boolean);
    const characters = await prisma.studioCharacter.findMany({
      where: { ownerId: user.id },
      select: { id: true, name: true },
      take: 48,
    });
    const plan = planLiveShots({
      messages: messages.length ? messages : ["Maak een video."],
      title: url.searchParams.get("title"),
      characters,
    });
    if (fase575PaidTestAllowed(user.email) && fase575TransformationOnly(messages)) {
      const original = characters.find((item) => /cheff/i.test(item.name) && !/realist/i.test(item.name));
      const realistic = characters.find((item) => /cheff/i.test(item.name) && /realist/i.test(item.name));
      if (original && realistic) {
        const { fase575CheffOpeningShot } = await import("@/lib/studio-fase575-test-access");
        plan.shots = [fase575CheffOpeningShot({ originalName: original.name, realisticName: realistic.name })];
      }
    }
    const shielded = fase575PaidTestAllowed(user.email)
      ? fase575ShieldedQuote(plan.shots)
      : fase573fPaidTestAllowed(user.email)
        ? fase573fShieldedQuote(plan.shots)
        : null;
    return NextResponse.json({
      ok: true,
      publicCatalogPriced: plan.catalogPriced,
      shieldedQuote: shielded,
      chargeHc: shielded ? false : plan.catalogPriced,
      providerCalls: 0,
      hcReserved: 0,
      hcConsumed: 0,
    });
  }
  const projectId = url.searchParams.get("projectId")?.trim() ?? "";
  if (!projectId) return NextResponse.json({ ok: false, code: "PROJECT_REQUIRED" }, { status: 400 });
  const photoMotion = await readChatPhotoMotion(user.id, projectId);
  if (photoMotion) return NextResponse.json(photoMotion, { headers: { "Cache-Control": "private, no-store" } });
  const live = await readLiveProduction(user.id, projectId);
  if (!live) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
  const complete = live.status === "completed" && Boolean(live.masterUrl || live.fullUrl);
  const humanApproved = Boolean(live.finalApproval?.approvedAt && live.finalApproval.version === live.previewVersion
    && live.finalApproval.quoteHash === live.quoteHash);
  const clipShot = live.shots.find((shot) => shot.motionUrl);
  const ready = complete || live.status === "needs_review" || live.status === "awaiting_first_approval" || live.status === "awaiting_final_approval";
  return NextResponse.json({
    ok: ready || live.status === "generating" || live.status === "animating",
    projectId,
    status: live.status === "completed" && live.qcNeedsReview && !humanApproved ? "needs_review" : live.status,
    code: customerSafeLiveError(live.error),
    videoUrl: complete
      ? `/api/studio/owned-media?projectId=${encodeURIComponent(projectId)}&kind=live-preview&id=${encodeURIComponent(projectId)}`
      : clipShot
        ? `/api/studio/owned-media?projectId=${encodeURIComponent(projectId)}&kind=live-motion&id=${encodeURIComponent(clipShot.id)}`
        : null,
    live: { ...live, error: customerSafeLiveError(live.error) },
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
  });
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = (await request.json().catch(() => null)) as {
    stage?: string;
    messages?: unknown;
    instruction?: unknown;
    projectId?: unknown;
    quoteHash?: unknown;
    confirmed?: unknown;
    live?: unknown;
    approvedMaxHc?: unknown;
    title?: unknown;
    regenMode?: unknown;
    retryMontageJobId?: unknown;
    chatOrder?: unknown;
    photoMotion?: unknown;
    presetId?: unknown;
    references?: unknown;
    locale?: unknown;
  } | null;
  if (typeof body?.retryMontageJobId === "string" && body.retryMontageJobId.trim()) {
    try {
      const job = await retryLocalMontageJob(user.id, body.retryMontageJobId.trim());
      return NextResponse.json({ ok: true, job, providerCalls: 0, hcReserved: 0, hcConsumed: 0 },
        { status: job.status === "queued" || job.status === "processing" ? 202 : 200 });
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      return NextResponse.json({ ok: false, code: code === "JOB_NOT_FOUND" || code === "STALE_REVIEW_VERSION" ? code : "MONTAGE_RETRY_UNAVAILABLE",
        providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status: code === "JOB_NOT_FOUND" ? 404 : code === "STALE_REVIEW_VERSION" ? 409 : 503 });
    }
  }
  if (typeof body?.instruction === "string" && (parseLiveCaptionEdit(body.instruction) || parseLiveTimelineEdit(body.instruction))) {
    return NextResponse.json({ ok: false, code: "USE_CAPABILITY_PROPOSAL",
      summary: "Bevestig het montagevoorstel in de chat. Er is niets aangepast.", providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status: 409 });
  }
  if (typeof body?.instruction === "string" && typeof body.projectId === "string" && isEventSoundInstruction(body.instruction)) {
    const edited = await applyLiveSoundEdit({ userId: user.id, projectId: body.projectId, instruction: body.instruction });
    return NextResponse.json({ ...edited, providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status: edited.ok ? 200 : 409 });
  }
  if (typeof body?.instruction === "string" && typeof body.projectId === "string" && isMusicVolumeInstruction(body.instruction)) {
    const edited = await applyLiveMusicVolumeEdit({ userId: user.id, projectId: body.projectId, instruction: body.instruction });
    return NextResponse.json({ ...edited, providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status: edited.ok ? 200 : 409 });
  }
  if (typeof body?.instruction === "string" && typeof body.projectId === "string" && isStyleInstruction(body.instruction)) {
    const edited = await applyLiveStyleEdit({ userId: user.id, projectId: body.projectId, instruction: body.instruction });
    return NextResponse.json({ ...edited, providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status: edited.ok ? 200 : 409 });
  }
  if (body?.live === true) {
    const approvedMaxHc = body.approvedMaxHc;
    if (approvedMaxHc !== undefined && (typeof approvedMaxHc !== "number" || !Number.isSafeInteger(approvedMaxHc) || approvedMaxHc < 0)) {
      return failure(new Error("PRICE_REQUIRED"));
    }
    const messages = Array.isArray(body.messages) ? body.messages.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
    let productOrder: Awaited<ReturnType<typeof quoteProducts>> | undefined;
    let selectedCharacterIds: string[] = [];
    const refs = Array.isArray(body.references) ? body.references : [];
    if ((typeof body.quoteHash === "string" && body.quoteHash.startsWith("products-")) ||
        (!body.presetId && productCommercialRequest(messages, refs))) {
      if (body.confirmed !== true) return failure(new Error("CONFIRMATION_REQUIRED"));
      if (body.chatOrder !== true || body.projectId || body.presetId || body.photoMotion || refs.length !== 4 ||
          !isHcCentralAdapterReady() || typeof body.quoteHash !== "string" || !body.quoteHash.startsWith("products-")) {
        return failure(new Error("SOURCE_HANDOFF_UNAVAILABLE"));
      }
      try {
        const products: ProposalReference[] = [];
        for (const raw of refs) {
          const r = raw as Partial<ProposalReference>;
          if (r?.kind !== "image" || typeof r.id !== "string" || r.role !== "product" || !Number.isInteger(r.segment) ||
              !(await customerOwnsLibraryReference(user.id, { kind: "image", id: r.id }))) throw new Error("SOURCE_HANDOFF_UNAVAILABLE");
          products.push({ kind: "image", id: r.id, name: typeof r.name === "string" ? r.name : undefined, role: r.role, segment: r.segment });
        }
        assertProductBudget();
        await assertLiveReleaseCompatible({ customerPaidQueue: true, productScenes: true });
        productOrder = await quoteProducts(user.id, messages, products, body.locale === "en");
        if (body.quoteHash !== productOrder.hash || approvedMaxHc !== productOrder.quote.totalHc) return failure(new Error("QUOTE_CHANGED"));
      } catch {
        return failure(new Error("SOURCE_HANDOFF_UNAVAILABLE"));
      }
    } else if (body.chatOrder === true) {
      if (body.confirmed !== true) return failure(new Error("CONFIRMATION_REQUIRED"));
      if (typeof approvedMaxHc !== "number" || !messages.length) return failure(new Error("PRICE_REQUIRED"));
      if (body.photoMotion != null) {
        try {
          const order = body.photoMotion as { reference?: unknown; locale?: unknown; consent?: unknown };
          const reference = chatPhotoReference(order.reference);
          if (!reference || order.consent !== true || !isHcCentralAdapterReady()) return failure(new Error("MOTION_CONFIRMATION_REQUIRED"));
          await assertLiveReleaseCompatible({ chatPhotoMotionQueue: true });
          const quote = await quoteChatPhotoMotion({
            ownerId: user.id, messages, reference, locale: order.locale === "en" ? "en" : "nl",
            presetId: typeof body.presetId === "string" ? body.presetId : null,
            references: Array.isArray(body.references) ? body.references.flatMap((item) => {
              if (!item || typeof item !== "object") return [];
              const row = item as { kind?: unknown; id?: unknown; role?: unknown };
              if ((row.kind === "image" || row.kind === "character") && typeof row.id === "string") {
                return [{ kind: row.kind, id: row.id, role: typeof row.role === "string" ? row.role as "outfit" | "product" | "reference" | "start" : undefined }];
              }
              return [];
            }) : [reference],
          });
          if (quote.hash !== body.quoteHash || quote.priceHc !== approvedMaxHc) return failure(new Error("QUOTE_CHANGED"));
          return NextResponse.json(await enqueueChatPhotoMotion(user.id, quote), { status: 202 });
        } catch (error) {
          const code = error instanceof Error ? error.message : "";
          return failure(new Error(["PAID_VIDEO_UNAVAILABLE", "PRICE_REQUIRED", "EXACT_OUTPUT_UNAVAILABLE", "MOTION_PHOTO_REQUIRED", "SOURCE_HANDOFF_UNAVAILABLE", "PRESET_SOUNDTRACK_UNAVAILABLE"].includes(code)
            ? code : "MOTION_ORDER_UNAVAILABLE"));
        }
      }
      const rawReferences = Array.isArray(body.references) ? body.references : [];
      const accepted: ChatExecutionReference[] = [];
      for (const item of rawReferences) {
        if (!item || typeof item !== "object") continue;
        const row = item as { kind?: unknown; id?: unknown; name?: unknown };
        if (typeof row.kind !== "string" || typeof row.id !== "string") continue;
        if (!(await customerOwnsLibraryReference(user.id, { kind: row.kind as never, id: row.id }))) {
          return failure(new Error("SOURCE_HANDOFF_UNAVAILABLE"));
        }
        accepted.push({ kind: row.kind, id: row.id, name: typeof row.name === "string" ? row.name : undefined });
      }
      const matched = await matchOwnedEpisodeLibrary(user.id, messages.join("\n"));
      const libraryCharacters = await prisma.studioCharacter.findMany({
        where: { ownerId: user.id },
        select: { id: true, name: true },
        take: 48,
      });
      const selectedCharacters = [...accepted, ...matched]
        .filter((item) => item.kind === "character")
        .map((item) => libraryCharacters.find((row) => row.id === item.id) ?? (item.name ? { id: item.id, name: item.name } : null))
        .filter((item): item is { id: string; name: string } => Boolean(item));
      if (!isHcCentralAdapterReady()) return failure(new Error("PRICE_REQUIRED"));
      const execution = legacyChatExecution(messages, [...accepted, ...matched], null, selectedCharacters);
      if (execution.blocked) return failure(new Error(execution.blocked));
      if (execution.quote.totalHc !== approvedMaxHc) return failure(new Error("QUOTE_CHANGED"));
      try {
        await assertLiveReleaseCompatible({ customerPaidQueue: true });
      } catch (error) {
        return failure(error);
      }
      selectedCharacterIds = selectedCharacters.map((item) => item.id);
    }
    if (isolatedCertificationPaidAllowed(user.email)) {
      await ensureIsolatedCertificationWallet({ userId: user.id, email: user.email });
    }
    const started = await advanceLiveProduction({
      userId: user.id,
      email: user.email,
      role: user.role,
      messages,
      quoteHash: typeof body.quoteHash === "string" ? body.quoteHash : "live",
      confirmed: body.confirmed === true,
      approvedMaxHc,
      requireExactPrice: body.chatOrder === true,
      projectId: typeof body.projectId === "string" ? body.projectId : null,
      title: body.chatOrder === true ? null : typeof body.title === "string" ? body.title : null,
      selectedCharacterIds,
      productOrder,
      stopBeforeMotion: true,
      regenFreedom: resolveRegenFreedom({
        mode: body.regenMode === "smart_repair" || body.regenMode === "auto_repair" || body.regenMode === "extended_qc" || body.regenMode === "review_myself"
          ? body.regenMode
          : "review_myself",
      }),
    });
    if (started.ok && started.projectId && (started.status === "generating" || started.status === "animating")) {
      await enqueueLiveProduction({
        ownerId: user.id,
        email: user.email,
        role: user.role,
        projectId: started.projectId,
        quoteHash: productOrder?.hash ?? (started.live && "quoteHash" in started.live && typeof started.live.quoteHash === "string" ? started.live.quoteHash : liveQuoteHash(messages, body.chatOrder !== true && typeof body.title === "string" ? body.title : null)),
        phase: started.status === "animating" ? "animation" : "preproduction",
        messages,
        title: body.chatOrder === true ? null : typeof body.title === "string" ? body.title : null,
        selectedCharacterIds,
      });
    }
    return NextResponse.json({ ...started, queued: true, browserPollingRequired: false }, { status: started.ok ? 200 : started.status });
  }
  try {
    assertLocalTestDatabase();
  } catch {
    return NextResponse.json({ ok: false, code: "LOCAL_DATABASE_REQUIRED", providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status: 409 });
  }
  if (user.role === "admin" && !isHomeCheffOwnerEmail(user.email)) {
    return NextResponse.json({ ok: false, code: "CUSTOMER_ROLE_REQUIRED", providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status: 403 });
  }
  const quoteHash = typeof body?.quoteHash === "string" ? body.quoteHash : "";
  const confirmed = body?.confirmed === true;
  try {
    if (body?.stage === "revise") {
      const result = await reviseCustomerSimulation({
        userId: user.id,
        projectId: typeof body.projectId === "string" ? body.projectId : "",
        instruction: typeof body.instruction === "string" ? body.instruction : "",
        quoteHash,
        confirmed,
      });
      return NextResponse.json({ ok: true, ...result, providerCalls: 0, hcReserved: 0, hcConsumed: 0 });
    }
    const messages = Array.isArray(body?.messages) ? body.messages.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
    const result = await runCustomerSimulation({ userId: user.id, messages, quoteHash, confirmed });
    return NextResponse.json({ ok: true, ...result, providerCalls: 0, hcReserved: 0, hcConsumed: 0 });
  } catch (error) {
    return failure(error);
  }
}
