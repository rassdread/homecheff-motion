import { NextResponse } from "next/server";
import { customerLlmLiveAllowed, interpretationRoute, planCustomerTurn } from "@/lib/studio-2-customer-ai";
import type { CustomerMemory } from "@/lib/studio-2-customer-memory";
import { requireActiveUser } from "@/server/auth/permissions";
import { interpretCustomerWithModel } from "@/server/studio/customer-interpretation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const { isHomeCheffOwnerEmail } = await import("@/lib/studio-homecheff-brand-voice");
  if (user.role === "admin" && !isHomeCheffOwnerEmail(user.email)) {
    return NextResponse.json({ ok: false, code: "CUSTOMER_REQUIRED" }, { status: 403 });
  }
  const body = await request.json().catch(() => null) as {
    message?: string;
    earlier?: string[];
    live?: boolean;
    task?: "simple" | "creative";
    draft?: { musicVolume?: number; subtitle?: string; spoken?: string; versionNumber?: number | null; pinned?: string[] };
    memory?: CustomerMemory;
  } | null;
  const message = body?.message?.trim() ?? "";
  if (!message) return NextResponse.json({ ok: false, code: "MESSAGE_REQUIRED" }, { status: 400 });
  if (body?.live === true && !customerLlmLiveAllowed()) {
    return NextResponse.json({ ok: false, code: "LIVE_LLM_NOT_PERMITTED", providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status: 409 });
  }
  const preview = planCustomerTurn({ message, earlier: body?.earlier, memory: body?.memory, pinned: body?.draft?.pinned });
  if (body?.live === true && interpretationRoute(message, preview) === "local") {
    return NextResponse.json({ ok: true, route: "local", turn: preview, usage: null, providerCalls: 0, hcReserved: 0, hcConsumed: 0 });
  }
  if (body?.live === true) {
    const result = await interpretCustomerWithModel({
      message,
      earlier: body.earlier,
      task: body.task === "creative" ? "creative" : "simple",
      draft: body.draft,
      memory: body.memory,
    });
    if (result.turn.source === "deterministic" && (result.turn.patches.length > 0 || result.turn.questions.length > 0)) {
      return NextResponse.json({ ok: true, turn: result.turn, usage: null, providerCalls: 0, hcReserved: 0, hcConsumed: 0 });
    }
    if (!result.live || result.turn.source !== "llm") {
      return NextResponse.json({ ok: false, code: result.stopped ?? "LLM_FAILED", turn: result.turn, usage: result.usage, providerCalls: 0, hcReserved: 0, hcConsumed: 0 }, { status: 502 });
    }
    return NextResponse.json({ ok: true, turn: result.turn, usage: result.usage, providerCalls: 0, hcReserved: 0, hcConsumed: 0 });
  }
  const turn = planCustomerTurn({ message, earlier: body?.earlier, memory: body?.memory });
  return NextResponse.json({ ok: true, turn, providerCalls: 0, hcReserved: 0, hcConsumed: 0 });
}
