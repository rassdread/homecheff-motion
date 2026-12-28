/**
 * Existing AI director discovers and plans only registered Studio capabilities.
 * A chat message never starts paid generation.
 */

import {
  capabilityHc,
  discoverDirectorCapabilities,
  getStudioCapability,
  matchStudioCapabilities,
  missingCapabilityInputs,
  type StudioCapabilityContract,
} from "@/lib/studio-universal-capability-registry";
import { planSemanticVideoAnalysis, requestsSemanticVideoAnalysis } from "@/lib/studio-semantic-video-analysis";

export type UniversalDirectorPlan = {
  capability: StudioCapabilityContract | null;
  discovered: Array<{ id: string; descriptionNl: string; hc: number | null; chatConnection: string }>;
  missing: string[];
  hc: number | null;
  requiresApproval: boolean;
  paidGenerationAllowed: false;
  replyNl: string;
};

export function discoverUniversalDirector(): UniversalDirectorPlan["discovered"] {
  return discoverDirectorCapabilities().map((item) => ({
    id: item.id,
    descriptionNl: item.descriptionNl,
    hc: capabilityHc(item),
    chatConnection: item.chatConnection,
  }));
}

export function planUniversalDirectorTurn(input: {
  message: string;
  present?: Record<string, unknown>;
  confirmed?: boolean;
}): UniversalDirectorPlan {
  const discovered = discoverUniversalDirector();
  if (requestsSemanticVideoAnalysis(input.message)) {
    const semantic = planSemanticVideoAnalysis({
      hasOwnedVideo: Boolean(input.present?.video),
      confirmed: input.confirmed,
    });
    return {
      capability: getStudioCapability("semantic_video_analysis"),
      discovered,
      missing: semantic.missing,
      hc: semantic.hc,
      requiresApproval: true,
      paidGenerationAllowed: false,
      replyNl: semantic.replyNl,
    };
  }
  const matched = matchStudioCapabilities(input.message)[0] ?? null;
  if (!matched) {
    return {
      capability: null,
      discovered,
      missing: [],
      hc: null,
      requiresApproval: false,
      paidGenerationAllowed: false,
      replyNl: "Ik gebruik alleen geregistreerde Studio-functies. Zeg wat je wilt maken of aanpassen.",
    };
  }
  const missing = missingCapabilityInputs(matched, input.present ?? {});
  const hc = capabilityHc(matched);
  const cost = matched.chatBudgetClass === "zero_hc" || matched.chatBudgetClass === "chat_budget" || hc === 0
    ? "Dit blijft 0 HC."
    : hc == null
      ? "De centrale prijs ontbreekt, dus deze functie start niet."
      : `Verwachte kosten: ${hc} HC.`;
  const approval = matched.requiresApproval
    ? "Ik start pas na jouw expliciete goedkeuring."
    : "Er start geen betaalde generatie vanuit dit chatbericht.";
  const ask = missing.length ? ` Ik heb nog nodig: ${missing.join(", ")}.` : "";
  return {
    capability: matched,
    discovered,
    missing,
    hc,
    requiresApproval: matched.requiresApproval,
    paidGenerationAllowed: false,
    replyNl: `${matched.descriptionNl} ${cost} ${approval}${ask}`,
  };
}

export function assertRegisteredExecutableCapability(id: string): StudioCapabilityContract {
  const capability = getStudioCapability(id);
  if (!capability) throw new Error("CAPABILITY_NOT_REGISTERED");
  if (capability.availability !== "available") throw new Error("CAPABILITY_UNAVAILABLE");
  if (capability.chatConnection === "unavailable") throw new Error("CAPABILITY_UNAVAILABLE");
  return capability;
}
