/**
 * Follow-up commands follow the current project status.
 * Incomplete or rejected productions are never remounted as a finished film.
 */

export type LiveFollowUpStatus =
  | "draft"
  | "planning"
  | "generating"
  | "animating"
  | "awaiting_first_approval"
  | "awaiting_final_approval"
  | "needs_review"
  | "failed"
  | "completed"
  | "partial";

export function liveFollowUpDecision(input: {
  status?: string | null;
  error?: string | null;
  masterUrl?: string | null;
  instruction: string;
}): {
  allowed: boolean;
  remount: boolean;
  startPaidGeneration: false;
  reason: string;
} {
  const status = (input.status ?? "draft") as LiveFollowUpStatus;
  const incomplete = !input.masterUrl || status === "needs_review" || status === "failed" || status === "generating" || status === "animating" || status === "awaiting_first_approval";
  const musicOrStyle = /muziek|ondertitel|logo|volume|geluid|voetstap|footstep|sfx/i.test(input.instruction);
  if (incomplete && musicOrStyle) {
    return {
      allowed: false,
      remount: false,
      startPaidGeneration: false,
      reason: "Deze productie is nog niet compleet. Een muziek- of montagewijziging start geen nieuwe betaalde generatie en maakt geen eindfilm van onvolledige media.",
    };
  }
  if (status === "needs_review" || status === "failed") {
    return {
      allowed: true,
      remount: false,
      startPaidGeneration: false,
      reason: "De productie is gestopt. Studio kan de oorzaak bespreken en een nieuw voorstel maken. Er start geen automatische betaalde hergeneratie.",
    };
  }
  if ((status === "completed" || status === "awaiting_final_approval") && input.masterUrl) {
    return {
      allowed: true,
      remount: musicOrStyle,
      startPaidGeneration: false,
      reason: "Goedgekeurde media blijven beschikbaar voor een vervolgopdracht.",
    };
  }
  return {
    allowed: true,
    remount: false,
    startPaidGeneration: false,
    reason: "De vervolgopdracht blijft bij het bestaande project en start geen betaalde productie zonder bevestiging.",
  };
}

export function incompleteProductionHasNoFinalVideo(input: {
  status?: string | null;
  masterUrl?: string | null;
  fullUrl?: string | null;
}): boolean {
  if (input.status === "completed" && (input.masterUrl || input.fullUrl)) return false;
  return true;
}
