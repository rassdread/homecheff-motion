/**
 * Compact chat price insight. Never reserves or spends HC.
 */

import type { CustomerProposal } from "@/lib/studio-2-customer-proposal";

export type ChatPriceInsight = {
  summary: string;
  sceneCount: number;
  seconds: number | null;
  resolution: string | null;
  style: string[];
  imagesNeeded: number;
  voicesNeeded: number;
  lipsyncNeeded: number;
  reused: string[];
  totalHc: number | null;
  totalKnown: boolean;
  availableHc: number | null;
  remainingHc: number | null;
  insufficientBalance: boolean;
  approvalRequired: true;
  chatMessageSpendsHc: false;
  reservedHc: 0;
  consumedHc: 0;
};

export function buildChatPriceInsight(input: {
  proposal: CustomerProposal;
  availableHc?: number | null;
}): ChatPriceInsight {
  const proposal = input.proposal;
  const availableHc = typeof input.availableHc === "number" ? input.availableHc : null;
  const totalKnown = proposal.totalKnown;
  const totalHc = totalKnown ? proposal.totalHc : null;
  const remainingHc =
    availableHc != null && totalHc != null ? availableHc - totalHc : null;
  return {
    summary: proposal.summary,
    sceneCount: Math.max(proposal.scenes.length, proposal.shots.length),
    seconds: proposal.seconds,
    resolution: proposal.dryRun?.motion.resolution ?? (proposal.workflow === "new_video" ? "1080p" : null),
    style: proposal.style,
    imagesNeeded: proposal.singleScene && proposal.costs.some((line) => line.action === "motion_render_5s_1080p_turbo")
      ? 0
      : proposal.shots.length || proposal.costs.filter((line) => line.action === "image_generation" || line.action === "image_edit").length,
    voicesNeeded: proposal.shots.filter((shot) => Boolean(shot.speech)).length || proposal.costs.filter((line) => line.action === "voice_generation" || line.action === "voice_reuse").length,
    lipsyncNeeded: proposal.shots.filter((shot) => shot.lipsync === "one-face").length || proposal.costs.filter((line) => line.action.includes("lipsync")).length,
    reused: proposal.costs.filter((line) => line.status === "reuse" || line.status === "local").map((line) => line.action),
    totalHc,
    totalKnown,
    availableHc,
    remainingHc,
    insufficientBalance: remainingHc != null && remainingHc < 0,
    approvalRequired: true,
    chatMessageSpendsHc: false,
    reservedHc: 0,
    consumedHc: 0,
  };
}
