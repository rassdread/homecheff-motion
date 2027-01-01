import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { chatRepliesForTurns, draftFromConversation, type ChatProductionDraft, type CreativeModelProposal } from "@/lib/studio-chat-production-draft";
import { buildCustomerProposal } from "@/lib/studio-2-customer-proposal";
import { prisma } from "@/lib/prisma";
import { creativeUserPrompt, liveCreativeChatAllowed } from "@/lib/studio-chat-creative";
import { quoteMotion1080p, quoteViduLipsync } from "@/lib/studio-2-customer-prices";
import { activeActionHc } from "@/lib/studio-production-price-catalog";
import { ensureCustomerChatProject, readCustomerChatDraft, readLatestCustomerChatDraft, saveCustomerChatDraft } from "@/server/studio/customer-chat-draft-store";
import { interpretCreativeProduction } from "@/server/studio/customer-interpretation";
import { characterPortraitConverted, characterVariantKind, findOwnedRealisticVariant, officialCanonicalCharacterName, ownedRealisticVariantReady } from "@/lib/studio-character-production-lock";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const params = new URL(request.url).searchParams;
  const projectId = params.get("projectId")?.trim() ?? "";
  const resumeLatest = params.get("resume") === "latest";
  const draft = projectId
    ? await readCustomerChatDraft(user.id, projectId)
    : resumeLatest
      ? await readLatestCustomerChatDraft(user.id)
      : null;
  if (!draft) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ ok: true, draft, projectId: draft.projectId, providerCalls: 0, hcReserved: 0, hcConsumed: 0 });
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = await request.json().catch(() => null) as {
    projectId?: string;
    messages?: string[];
    draft?: ChatProductionDraft;
    live?: boolean;
    title?: string;
    proposalOnly?: boolean;
    sessionId?: string;
    locale?: "nl" | "en";
  } | null;
  const messages = Array.isArray(body?.messages) ? body.messages.filter((item) => typeof item === "string") : [];
  const requestedProjectId = body?.projectId?.trim() || body?.draft?.projectId?.trim() || "";
  const projectId = requestedProjectId || await ensureCustomerChatProject(user.id, body?.title?.trim().slice(0, 100) || "Studio-chatconcept", undefined,
    body?.proposalOnly && typeof body.sessionId === "string" ? body.sessionId : undefined);
  const previous = body?.draft ?? await readCustomerChatDraft(user.id, projectId);
  if (body?.proposalOnly && requestedProjectId && !previous) {
    const owned = await prisma.animationProject.findFirst({ where: { id: projectId, ownerId: user.id }, select: { id: true } });
    if (!owned) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
  }
  if (body?.proposalOnly && previous?.repliesByTurn && previous.conversation.length >= messages.length
    && messages.every((message, index) => previous.conversation[index] === message)) {
    return NextResponse.json({ ok: true, draft: previous, projectId, providerCalls: 0, hcReserved: 0, hcConsumed: 0 });
  }
  let proposal: CreativeModelProposal | null = null;
  let providerCalls = 0;
  let followUpQuestion: string | null = null;
  const { planStudioChatTurn } = await import("@/lib/studio-chat-turn");
  const chatTurn = planStudioChatTurn({ messages, locale: body?.locale === "en" ? "en" : "nl" });
  if (body?.live === true && liveCreativeChatAllowed(user.email) && messages.length && chatTurn.readyForProposal) {
    const { createHash } = await import("node:crypto");
    const library = await prisma.studioCharacter.findMany({
      where: { ownerId: user.id },
      select: { id: true, name: true, description: true, visualKeywords: true },
      take: 80,
    });
    const names = library.map((item) => item.name);
    const realisticReady = (canonical: string) => {
      const original = library.find((item) => officialCanonicalCharacterName(item.name) === canonical && characterVariantKind(item.name) !== "realistic")
        ?? { id: "", name: canonical };
      const variant = findOwnedRealisticVariant(library, original);
      return ownedRealisticVariantReady(variant ? { ...variant, portraitConverted: characterPortraitConverted(variant.description) } : null);
    };
    const missingRealistic = ["RASTA", "DESIGNER", "CHEFF"].filter((canonical) => !realisticReady(canonical === "RASTA" ? "Rasta" : canonical));
    const libraryNote = [
      `Beschikbare personages: ${names.join(", ") || "geen"}.`,
      realisticReady("CHEFF") ? "CHEFF Realistisch is beschikbaar." : "CHEFF Realistisch ontbreekt.",
      missingRealistic.length ? `Ontbrekende realistische varianten: ${missingRealistic.join(", ")}. Zoek eerst bestaande goedgekeurde varianten. Genereer die niet opnieuw.` : "Bestaande realistische varianten worden hergebruikt.",
      `Bekende catalogus: beeldgeneratie ${activeActionHc("image_generation") ?? "ongeprijsd"} HC, stem ${activeActionHc("voice_generation") ?? "ongeprijsd"} HC, geluidseffect ${activeActionHc("sfx_generation") ?? "ongeprijsd"} HC.`,
      `1080p-beweging catalogHc=${String(quoteMotion1080p(5).catalogHc)}; een ontbrekende prijs is geen nul en geen technische schatting.`,
      `Lipsync catalogHc=${String(quoteViduLipsync(5).catalogHc)}; een ontbrekende prijs is geen nul.`,
      "Toon de volledige HC-kosten vóór productie. Start geen productie zonder expliciete goedkeuring.",
      "Vraag de klant niet om een tariefkaart.",
    ].filter(Boolean).join(" ");
    const interpreted = await interpretCreativeProduction({
      message: creativeUserPrompt(messages, previous),
      earlier: messages.slice(0, -1),
      userId: user.id,
      email: user.email,
      projectId,
      libraryNote,
      requestKey: `creative:${user.id}:${createHash("sha256").update(`${user.id}:${messages.join("\n")}:${Math.floor(Date.now() / 600000)}`).digest("hex").slice(0, 16)}`,
    });
    providerCalls = interpreted.live ? 1 : 0;
    proposal = interpreted.proposal;
    followUpQuestion = interpreted.proposal?.followUpQuestion ?? null;
  }
  const draft = body?.draft && !messages.length
    ? { ...body.draft, projectId, paidStarted: false as const }
    : draftFromConversation(messages, previous ?? body?.draft ?? null, proposal);
  const lastMessage = messages[messages.length - 1] ?? "";
  const { brandRepairChatReply, confirmFilmDurationReply } = await import("@/lib/studio-cheff-brand");
  const { montageCostNote, requestsLocalMontage } = await import("@/lib/studio-chat-media");
  const { planUniversalDirectorTurn } = await import("@/lib/studio-universal-director");
  const { presentForDirectorPlan } = await import("@/server/studio/director-plan-present");
  const { requestsSemanticVideoAnalysis } = await import("@/lib/studio-semantic-video-analysis");
  let deterministic = "";
  if (body?.proposalOnly) {
    if (!chatTurn.readyForProposal) {
      deterministic = chatTurn.reply;
      draft.summary = deterministic;
    } else if (!proposal?.summary) {
      deterministic = chatTurn.reply || buildCustomerProposal({ messages, locale: body.locale === "en" ? "en" : "nl" }).summary;
      draft.summary = deterministic;
    }
  } else if (/schort|apron/i.test(lastMessage) && /chef|cheff|plaat|qc|kwaliteit/i.test(lastMessage)) {
    deterministic = brandRepairChatReply({
      plateText: "HomeCheff CHEF",
      authorizedReferenceText: "HomeCheff CHEF",
      localRepairPossible: true,
      paidRegenHc: 12,
    });
  } else if (/45\s*seconden/i.test(lastMessage) && /bevestig|filmduur|volledige productie/i.test(lastMessage)) {
    deterministic = confirmFilmDurationReply();
  } else if (requestsLocalMontage(lastMessage)) {
    deterministic = montageCostNote();
  } else if (requestsSemanticVideoAnalysis(lastMessage)) {
    deterministic = planUniversalDirectorTurn({ message: lastMessage, present: {} }).replyNl;
  } else {
    const planned = planUniversalDirectorTurn({
      message: lastMessage,
      present: await presentForDirectorPlan(user.id, lastMessage, { prompt: lastMessage, message: lastMessage }),
    });
    if (planned.capability) {
      deterministic = planned.replyNl;
    }
  }
  const studioReply = [...new Set([proposal?.summary, followUpQuestion, deterministic].filter(Boolean))].join(" ");
  if (body?.proposalOnly && messages.length) {
    const replies = previous ? [...chatRepliesForTurns(previous)] : [];
    while (replies.length < messages.length) replies.push("");
    replies[messages.length - 1] = studioReply;
    draft.studioReplies = replies;
    draft.repliesByTurn = true;
  } else if (studioReply) {
    const replies = [...(draft.studioReplies ?? [])];
    if (replies[replies.length - 1] !== studioReply) replies.push(studioReply);
    draft.studioReplies = replies;
  }
  const saved = await saveCustomerChatDraft(user.id, projectId, draft);
  return NextResponse.json({
    ok: true,
    projectId,
    draft: saved,
    live: body?.live === true && liveCreativeChatAllowed(user.email),
    followUpQuestion,
    providerCalls,
    hcReserved: 0,
    hcConsumed: 0,
  });
}
