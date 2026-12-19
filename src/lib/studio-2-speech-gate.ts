/**
 * A speech order is not complete until a provider reference comes back.
 * This module does not call ElevenLabs.
 */

import { SPEECH_CEILING_USD } from "@/lib/studio-2-audio-plan";

export const ORDER_STATUSES = [
  "DRAFT",
  "QUOTED",
  "AWAITING_APPROVAL",
  "APPROVED",
  "SUBMITTED",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
  "BLOCKED",
  "SIMULATED",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type SpeechSendResult = {
  sent: boolean;
  providerRef?: string | null;
  providerCalls?: number;
};

export function decideSpeechOrder(input: {
  localOwner: boolean;
  approved: boolean;
  execute: boolean;
  adapter: "simulated" | "live";
  costUsd: number;
  ceilingUsd: number;
  lineCount: number;
  scopeApproved?: boolean;
  send?: () => SpeechSendResult;
}): { status: number; body: Record<string, unknown> } {
  const base = {
    sent: false,
    providerCalls: 0,
    providerRef: null as string | null,
    hcReserved: 0,
    hcConsumed: 0,
    costUsd: input.costUsd,
    ceilingUsd: input.ceilingUsd,
    lines: input.lineCount,
  };
  if (input.scopeApproved === false && input.execute && input.adapter === "live") {
    return { status: 403, body: { ...base, ok: false, code: "APPROVAL_SCOPE", orderStatus: "BLOCKED" satisfies OrderStatus } };
  }
  if (!input.localOwner) {
    return { status: 403, body: { ...base, ok: false, code: "UNPRICED_PROVIDER_BLOCKED", orderStatus: "BLOCKED" satisfies OrderStatus } };
  }
  if (!(input.costUsd > 0) || input.costUsd > input.ceilingUsd || input.ceilingUsd > SPEECH_CEILING_USD) {
    return { status: 403, body: { ...base, ok: false, code: "BUDGET_EXCEEDED", orderStatus: "BLOCKED" satisfies OrderStatus } };
  }
  if (!input.approved) {
    return { status: 200, body: { ...base, ok: false, code: "AWAITING_APPROVAL", orderStatus: "AWAITING_APPROVAL" satisfies OrderStatus } };
  }
  if (!input.execute) {
    return { status: 200, body: { ...base, ok: false, code: "APPROVED", orderStatus: "APPROVED" satisfies OrderStatus } };
  }
  if (input.adapter === "simulated") {
    return { status: 200, body: { ...base, ok: true, code: "SIMULATED", orderStatus: "SIMULATED" satisfies OrderStatus } };
  }
  const sent = input.send?.() ?? { sent: false, providerRef: null, providerCalls: 0 };
  if (!sent.sent || !sent.providerRef) {
    return {
      status: 409,
      body: {
        ...base,
        ok: false,
        code: "NOT_SENT",
        orderStatus: "FAILED" satisfies OrderStatus,
        providerCalls: sent.providerCalls ?? 0,
        providerRef: sent.providerRef ?? null,
      },
    };
  }
  return {
    status: 200,
    body: {
      ...base,
      ok: true,
      code: "COMPLETED",
      orderStatus: "COMPLETED" satisfies OrderStatus,
      sent: true,
      providerCalls: sent.providerCalls ?? 1,
      providerRef: sent.providerRef,
    },
  };
}
