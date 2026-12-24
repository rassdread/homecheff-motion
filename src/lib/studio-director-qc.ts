/**
 * Chat-facing quality signals.
 * Measured faults stay separate from AI suspicions. No automatic regeneration loop.
 */

import { QUALITY_CHECKS, type CheckReliability } from "@/lib/studio-2-quality-review";
import { activeActionHc } from "@/lib/studio-production-price-catalog";
import type { CustomerProposal } from "@/lib/studio-2-customer-proposal";

export type DirectorQcKind = "measured" | "suspicion" | "manual";

export type DirectorQcSignal = {
  id: string;
  subject: string;
  kind: DirectorQcKind;
  note: string;
  repair: string;
  hc: number | null;
  local: boolean;
};

function kindFor(reliability: CheckReliability): DirectorQcKind {
  if (reliability === "measured") return "measured";
  if (reliability === "probable") return "suspicion";
  return "manual";
}

function repairFor(subject: string): { repair: string; action: string | null; local: boolean } {
  if (subject === "audio") return { repair: "Pas volume of mix lokaal aan.", action: null, local: true };
  if (subject === "montage") return { repair: "Zet tekst of logo binnen beeld.", action: null, local: true };
  if (subject === "lipsync") return { repair: "Bereid een gerichte lipsync-herstelactie voor.", action: "lipsync_talking_avatar", local: false };
  if (subject === "personage" || subject === "kleding") return { repair: "Herstel alleen het afwijkende personagebeeld.", action: "image_generation", local: false };
  return { repair: "Laat de scène gericht herstellen na jouw keuze.", action: "image_generation", local: false };
}

export function buildDirectorQcSignals(proposal: CustomerProposal): DirectorQcSignal[] {
  const text = proposal.requestText.toLocaleLowerCase("nl");
  const wanted = QUALITY_CHECKS.filter((check) => {
    if (check.subject === "personage") return proposal.referencesReceived.some((item) => item.kind === "character") || /personage|cheff|designer|rasta/.test(text);
    if (check.subject === "lipsync") return proposal.costs.some((line) => line.action.includes("lipsync"));
    if (check.subject === "audio") return /muziek|stem|audio|voice/.test(text) || proposal.workflow === "edit_video";
    if (check.subject === "montage") return /ondertitel|logo|tekst/.test(text);
    if (check.subject === "scène") return proposal.scenes.length > 0;
    return false;
  }).slice(0, 6);

  const fromChecks = proposal.checks.slice(0, 4).map((check) => ({
    id: check.id,
    subject: "opdracht",
    kind: (check.automatic ? "measured" : "suspicion") as DirectorQcKind,
    note: check.note,
    repair: check.passed === false ? "Pas alleen het afwijkende onderdeel aan." : "Controleer dit na de productie.",
    hc: check.passed === false ? 0 : null,
    local: true,
  }));

  const fromCatalog = wanted.map((check) => {
    const repair = repairFor(check.subject);
    const hc = repair.local ? 0 : activeActionHc(repair.action ?? "");
    return {
      id: check.id,
      subject: check.subject,
      kind: kindFor(check.reliability),
      note: check.method,
      repair: repair.repair,
      hc: repair.local ? 0 : hc,
      local: repair.local,
    };
  });

  return [...fromChecks, ...fromCatalog];
}
