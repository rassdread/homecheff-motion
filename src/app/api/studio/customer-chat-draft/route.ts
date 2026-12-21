import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import { draftFromConversation, type ChatProductionDraft, type CreativeModelProposal } from "@/lib/studio-chat-production-draft";
import { creativeUserPrompt, liveCreativeChatAllowed } from "@/lib/studio-chat-creative";
import { ensureCustomerChatProject, readCustomerChatDraft, readLatestCustomerChatDraft, saveCustomerChatDraft } from "@/server/studio/customer-chat-draft-store";
import { interpretCreativeProduction } from "@/server/studio/customer-interpretation";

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
  } | null;
  const messages = Array.isArray(body?.messages) ? body.messages.filter((item) => typeof item === "string") : [];
  const projectId = body?.projectId?.trim() || await ensureCustomerChatProject(user.id, body?.title?.trim() || "Studio-chatconcept", body?.draft?.projectId ?? undefined);
  const previous = body?.draft ?? await readCustomerChatDraft(user.id, projectId);
  let proposal: CreativeModelProposal | null = null;
  let providerCalls = 0;
  let followUpQuestion: string | null = null;
  if (body?.live === true && liveCreativeChatAllowed() && messages.length) {
    const { createHash } = await import("node:crypto");
    const interpreted = await interpretCreativeProduction({
      message: creativeUserPrompt(messages, previous),
      earlier: messages.slice(0, -1),
      userId: user.id,
      requestKey: `creative:${user.id}:${createHash("sha256").update(`${user.id}:${messages.join("\n")}:${Math.floor(Date.now() / 600000)}`).digest("hex").slice(0, 16)}`,
    });
    providerCalls = interpreted.live ? 1 : 0;
    proposal = interpreted.proposal;
    followUpQuestion = interpreted.proposal?.followUpQuestion ?? null;
  }
  const draft = body?.draft && !messages.length
    ? { ...body.draft, projectId, paidStarted: false as const }
    : draftFromConversation(messages, previous ?? body?.draft ?? null, proposal);
  const saved = await saveCustomerChatDraft(user.id, projectId, draft);
  return NextResponse.json({
    ok: true,
    projectId,
    draft: saved,
    live: body?.live === true && liveCreativeChatAllowed(),
    followUpQuestion,
    providerCalls,
    hcReserved: 0,
    hcConsumed: 0,
  });
}
