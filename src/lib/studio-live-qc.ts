/**
 * Internal production QC. A finished file is not a pass.
 * Human review stays required when a check cannot judge the picture.
 */

export type QcVerdict = "pass" | "fail" | "uncertain" | "needs_human" | "not_run";

export type QcFinding = {
  id: string;
  stage: "pre_production" | "pre_animation" | "post_animation" | "post_lipsync" | "final_export" | "customer_experience";
  verdict: QcVerdict;
  note: string;
};

export type LiveQcShot = {
  id: string;
  speaker: string | null;
  speech: string | null;
  lipsync: boolean;
  characters: string[];
  plateUrl?: string | null;
  motionUrl?: string | null;
  lipsyncUrl?: string | null;
  prompt: string;
};

export function preProductionQc(input: {
  shots: LiveQcShot[];
  missingReferences: string[];
  catalogPriced: boolean;
  ownerProduction: boolean;
}): QcFinding[] {
  return [
    { id: "storyboard", stage: "pre_production", verdict: input.shots.length > 0 ? "pass" : "fail", note: "Een goedgekeurd storyboard is verplicht." },
    { id: "references", stage: "pre_production", verdict: input.missingReferences.length ? "fail" : "pass", note: input.missingReferences.join(", ") || "Verplichte referenties zijn aanwezig." },
    { id: "price", stage: "pre_production", verdict: input.ownerProduction || input.catalogPriced ? "pass" : "fail", note: "Een klantproductie start niet zonder catalogusprijs." },
  ];
}

export function preAnimationQc(shot: LiveQcShot & { locationId?: string }): QcFinding[] {
  const findings: QcFinding[] = [];
  findings.push({ id: `${shot.id}-plate`, stage: "pre_animation", verdict: shot.plateUrl ? "pass" : "fail", note: "Zonder beeldplaat start geen beweging." });
  findings.push({
    id: `${shot.id}-scale-prompt`,
    stage: "pre_animation",
    verdict: /adult|scale|proportion|human scale|full-size/i.test(shot.prompt) ? "uncertain" : "fail",
    note: "Schaal en verhoudingen blijven een visuele controle. Ontbrekende schaalinstructie is een fout.",
  });
  findings.push({
    id: `${shot.id}-miniature`,
    stage: "pre_animation",
    verdict: /miniature stall in the living|kraam in de woonkamer|dollhouse/i.test(shot.prompt) ? "fail" : "needs_human",
    note: "Miniatuurindruk, te kleine personages en poppenhuisverhoudingen vragen beeldbeoordeling.",
  });
  if (shot.locationId && shot.locationId !== "living-room" && /woonkamer|living room|versierde plant/i.test(shot.prompt) && !/no living room|geen woonkamer/i.test(shot.prompt)) {
    findings.push({ id: `${shot.id}-location-leak`, stage: "pre_animation", verdict: "fail", note: "Een buitenlocatie mag geen woonkamerinstructie meekrijgen." });
  }
  findings.push({
    id: `${shot.id}-identity`,
    stage: "pre_animation",
    verdict: "needs_human",
    note: "Identiteit, kleding, aantallen en miniatuurindruk vragen beeldbeoordeling.",
  });
  return findings;
}

export function mayStartMotion(findings: QcFinding[], humanApproved = false): boolean {
  if (findings.some((finding) => finding.verdict === "fail")) return false;
  if (!humanApproved && findings.some((finding) => finding.verdict === "needs_human" || finding.verdict === "uncertain" || finding.verdict === "not_run")) {
    return false;
  }
  return true;
}

export function postAnimationQc(shot: LiveQcShot): QcFinding[] {
  return [
    { id: `${shot.id}-motion`, stage: "post_animation", verdict: shot.motionUrl ? "needs_human" : "fail", note: "Beweging vraagt controle op identiteit, schaal, handen en ongewenste spraakbeweging." },
    { id: `${shot.id}-silent-mouth`, stage: "post_animation", verdict: !shot.speech && shot.lipsync ? "fail" : "needs_human", note: "Een zwijgend personage mag geen spraakmond krijgen." },
  ];
}

export function postLipsyncQc(shot: LiveQcShot, options?: { requireUrl?: boolean }): QcFinding[] {
  if (!shot.speech && shot.lipsync) {
    return [{ id: `${shot.id}-silent-lipsync`, stage: "post_lipsync", verdict: "fail", note: "Een zwijgend personage krijgt geen lipsync." }];
  }
  if (shot.speech && shot.speaker && !shot.characters.includes(shot.speaker) && shot.lipsync) {
    return [{ id: `${shot.id}-offscreen-lipsync`, stage: "post_lipsync", verdict: "fail", note: "Voice-over krijgt geen lipsync." }];
  }
  if ((options?.requireUrl ?? true) && shot.lipsync && !shot.lipsyncUrl) {
    return [{ id: `${shot.id}-lipsync-missing`, stage: "post_lipsync", verdict: "fail", note: "Lipsync ontbreekt voor de zichtbare spreker." }];
  }
  return [{ id: `${shot.id}-lipsync`, stage: "post_lipsync", verdict: shot.lipsync ? "needs_human" : "pass", note: "Mondtiming blijft een kijkcontrole." }];
}

export function finalExportQc(input: {
  hasDialogue: boolean;
  hasMusic: boolean;
  hasSubtitles: boolean;
  hasBranding: boolean;
  hasEndCard: boolean;
  hasFinalPose?: boolean;
  finalPoseRequired?: boolean;
  musicOverDialogue: boolean;
}): QcFinding[] {
  return [
    { id: "dialogue", stage: "final_export", verdict: input.hasDialogue ? "pass" : "fail", note: "Gesproken tekst moet in de eindmix zitten." },
    { id: "music", stage: "final_export", verdict: input.hasMusic ? "pass" : "fail", note: "Achtergrondmuziek mag niet ontbreken." },
    { id: "music-balance", stage: "final_export", verdict: input.musicOverDialogue ? "fail" : "uncertain", note: "Verstaanbaarheid blijft een luistertest." },
    { id: "subtitles", stage: "final_export", verdict: input.hasSubtitles ? "pass" : "fail", note: "Gevraagde ondertiteling moet zichtbaar zijn." },
    { id: "branding", stage: "final_export", verdict: input.hasBranding ? "pass" : "fail", note: "Geselecteerde branding moet zichtbaar zijn." },
    { id: "endcard", stage: "final_export", verdict: input.hasFinalPose || input.hasEndCard ? "needs_human" : "fail", note: "De merkafsluiting hoort over de eindpose, niet als vervangend zwart scherm." },
    { id: "final-pose", stage: "final_export", verdict: input.finalPoseRequired === false ? "pass" : input.hasFinalPose ? "needs_human" : "fail", note: "De gezamenlijke eindpose moet aanwezig zijn voordat de video definitief klaar is." },
  ];
}

export function customerDeliveryAllowed(findings: QcFinding[]): boolean {
  return findings.every((finding) => finding.verdict !== "fail");
}
