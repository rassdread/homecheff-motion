/**
 * A customer sentence becomes one provider payload.
 * A matching approval is required. The simulated adapter does not call a provider.
 * A live adapter that has not sent anything is a blocked order, not a success.
 */

import type { StoredLook } from "@/lib/studio-2-character";
import { matchProductionApproval, type ProductionApproval } from "@/lib/studio-2-production-approval";
import {
  buildImagePrompt,
  draftNeedsNewImage,
  productionContentHash,
  readCustomerImageDraft,
  type CharacterStyle,
} from "@/lib/studio-2-production-order";
import { MEASURED_PLATE_USD } from "@/lib/studio-2-lamp-orders";

export type DynamicOrderInput = {
  message: string;
  characterName: string;
  style: CharacterStyle;
  looks?: StoredLook[];
  approvals: ProductionApproval[];
  now: string;
  customerId: string;
  projectId: string;
  versionId: string;
  referenceIds: string[];
  ceilingUsd: number;
  localOwner: boolean;
  adapter: "simulated" | "live";
};

export function fulfillDynamicOrder(input: DynamicOrderInput): { status: number; body: Record<string, unknown> } {
  if (!input.localOwner) {
    return { status: 403, body: { ok: false, code: "UNPRICED_PROVIDER_BLOCKED", sent: false, providerCalls: 0, hcReserved: 0, hcConsumed: 0 } };
  }
  const draft = readCustomerImageDraft(input.message, input.characterName, input.style, input.looks ?? []);
  const needsImage = draftNeedsNewImage(draft);
  const costUsd = needsImage ? MEASURED_PLATE_USD : 0;
  const contentHash = productionContentHash({
    message: input.message,
    characterName: input.characterName,
    style: input.style,
    projectId: input.projectId,
    ceilingUsd: input.ceilingUsd,
  });
  const approval = matchProductionApproval({
    approvals: input.approvals,
    now: input.now,
    customerId: input.customerId,
    projectId: input.projectId,
    versionId: input.versionId,
    parts: [needsImage ? "image" : "reuse"],
    referenceIds: input.referenceIds,
    contentHash,
    costUsd,
  });
  if (!approval.ok) {
    return { status: 403, body: { ok: false, code: approval.code, sent: false, providerCalls: 0, hcReserved: 0, hcConsumed: 0 } };
  }
  const prompt = buildImagePrompt(draft);
  const payload = {
    provider: "openai",
    endpoint: "POST /v1/images/edits",
    model: "gpt-image-2.6-sunburst",
    prompt,
    sent: false as const,
  };
  if (input.adapter === "live") {
    return {
      status: 409,
      body: {
        ok: false,
        code: "NOT_SENT",
        orderStatus: "BLOCKED",
        sent: false,
        providerCalls: 0,
        hcReserved: 0,
        hcConsumed: 0,
        costUsd,
        payload,
      },
    };
  }
  return {
    status: 200,
    body: {
      ok: true,
      code: "SIMULATED",
      orderStatus: "SIMULATED",
      sent: false,
      providerCalls: 0,
      hcReserved: 0,
      hcConsumed: 0,
      costUsd,
      payload,
    },
  };
}
