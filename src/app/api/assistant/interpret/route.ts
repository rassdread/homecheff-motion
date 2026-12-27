import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import {
  hasAssistantInterpretationApiKey,
  isAssistantAiInterpretationEnabled,
} from "@/lib/assistant-interpretation-flag";
import { interpretAssistantRequest } from "@/lib/assistant-interpretation-engine";
import { customerLlmAllowedFor } from "@/lib/studio-2-customer-ai";
import { requireActiveUser } from "@/server/auth/permissions";
import {
  ASSISTANT_INTERPRET_WORST_USD,
  interpretAssistantRequestWithLlmUsage,
} from "@/server/assistant/assistant-interpretation-llm";
import { enrichConversationalInterpretation, interpretConversationally } from "@/lib/assistant-conversational-interpretation";
import {
  reserveCustomerLlmBudget,
  settleCustomerLlmBudget,
} from "@/server/studio/customer-llm-ledger";

export const runtime = "nodejs";

type InterpretBody = {
  message?: string;
  locale?: "nl" | "en";
};

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) {
    return user;
  }

  let body: InterpretBody;
  try {
    body = (await request.json()) as InterpretBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const message = body.message?.trim() ?? "";
  if (!message) {
    return NextResponse.json({ error: "message is required" }, { status: 400 });
  }

  const locale = body.locale === "nl" ? "nl" : "en";
  const rules = interpretConversationally(message, { locale }) ?? interpretAssistantRequest(message, { locale });
  const llmRequested =
    isAssistantAiInterpretationEnabled() &&
    hasAssistantInterpretationApiKey() &&
    customerLlmAllowedFor(user.email);

  let interpretation = rules;
  let usedLlm = false;
  let chatBudgetUsed = false;

  if (llmRequested) {
    const requestKey = `assistant-interpret:${user.id}:${createHash("sha256").update(`${user.id}:${message}`).digest("hex").slice(0, 16)}`;
    const reserved = await reserveCustomerLlmBudget({
      userId: user.id,
      requestKey,
      worstUsd: ASSISTANT_INTERPRET_WORST_USD,
      email: user.email,
      purpose: "assistant-interpret",
    });
    if (reserved.ok) {
      chatBudgetUsed = true;
      try {
        const llm = await interpretAssistantRequestWithLlmUsage({ message, locale });
        const picked = llm.interpretation ?? rules;
        interpretation = picked
          ? enrichConversationalInterpretation(picked, message, { locale })
          : rules;
        usedLlm = Boolean(llm.interpretation);
        await settleCustomerLlmBudget({
          eventId: reserved.eventId,
          actualUsd: usedLlm ? ASSISTANT_INTERPRET_WORST_USD : 0,
          failed: !usedLlm,
          usage: llm.usage ?? undefined,
        });
      } catch {
        await settleCustomerLlmBudget({
          eventId: reserved.eventId,
          actualUsd: 0,
          failed: true,
        });
        interpretation = rules;
        usedLlm = false;
      }
    }
  }

  return NextResponse.json({
    interpretation,
    source: usedLlm ? "llm" : interpretation?.source ?? "none",
    usedLlm,
    fallbackAvailable: Boolean(interpretAssistantRequest(message, { locale })),
    chatBudgetUsed,
    hcReserved: 0,
    hcConsumed: 0,
    estimatedCredits: 0,
  });
}
