/**
 * Commercial regression checks.
 * Uncertain results stay NEEDS_REVIEW. They never become an automatic pass.
 */

import { commercialDurationAllowed, commercialLineRole, voiceOverGetsLipsync } from "@/lib/studio-commercial-roles";
import { HOMECHEFF_BRAND_VOICE_ID } from "@/lib/studio-homecheff-brand-voice";
import { RASTA_CURRENT_VOICE_ID } from "@/lib/studio-character-voice-binding";

export type CommercialQcVerdict = "PASS" | "FAIL" | "NEEDS_REVIEW";

export type CommercialQcFinding = {
  id: string;
  verdict: CommercialQcVerdict;
  note: string;
};

export type CommercialQcInput = {
  commercialSpeaker?: string | null;
  commercialVoiceId?: string | null;
  expectedCommercialVoiceId?: string | null;
  commercialLipsync?: boolean;
  visibleCommercialSpeaker?: boolean;
  reusedCommercialText?: string | null;
  approvedCommercialText?: string | null;
  spokenCommercialText?: string | null;
  rastaVoiceId?: string | null;
  commercialSeconds?: number | null;
  maxCommercialSeconds?: number;
  commercialMessageCount?: number;
  textOverlapCount?: number | null;
  voiceOverlapCount?: number | null;
  expectedProduct?: string | null;
  promotedProduct?: string | null;
  endCardCount?: number;
  previousDuration?: number | null;
  nextDuration?: number | null;
  durationChangeReason?: string | null;
  audioVideoDriftSeconds?: number | null;
  speakerLipsyncMismatch?: boolean | null;
};

function finding(id: string, verdict: CommercialQcVerdict, note: string): CommercialQcFinding {
  return { id, verdict, note };
}

export function commercialQc(input: CommercialQcInput): CommercialQcFinding[] {
  const findings: CommercialQcFinding[] = [];
  const expectedVoice = input.expectedCommercialVoiceId ?? HOMECHEFF_BRAND_VOICE_ID;

  if (!input.commercialVoiceId) {
    findings.push(finding("COMMERCIAL_VOICE_MISMATCH", "NEEDS_REVIEW", "Commerciële stem is niet vastgelegd."));
  } else if (input.commercialVoiceId !== expectedVoice) {
    findings.push(finding("COMMERCIAL_VOICE_MISMATCH", "FAIL", "De commerciële stem wijkt af van de vastgelegde stem."));
  } else {
    findings.push(finding("COMMERCIAL_VOICE_MISMATCH", "PASS", "De commerciële stem komt overeen."));
  }

  const lipsync = input.commercialLipsync === true || input.visibleCommercialSpeaker === true;
  findings.push(lipsync
    ? finding("UNEXPECTED_COMMERCIAL_LIPSYNC", "FAIL", "Een commerciële voice-over heeft lipsync gekregen.")
    : finding("UNEXPECTED_COMMERCIAL_LIPSYNC", "PASS", "De commerciële voice-over heeft geen lipsync."));

  if (input.approvedCommercialText && input.reusedCommercialText && input.reusedCommercialText !== input.approvedCommercialText) {
    findings.push(finding("STALE_COMMERCIAL_REUSE", "FAIL", "Een eerdere commerciële tekst is opnieuw gebruikt."));
  } else if (!input.approvedCommercialText) {
    findings.push(finding("STALE_COMMERCIAL_REUSE", "NEEDS_REVIEW", "De goedgekeurde commercialtekst ontbreekt."));
  } else {
    findings.push(finding("STALE_COMMERCIAL_REUSE", "PASS", "De commercialtekst is niet stil vervangen."));
  }

  if (input.rastaVoiceId && input.rastaVoiceId !== RASTA_CURRENT_VOICE_ID) {
    findings.push(finding("STALE_VOICE_REUSE", "FAIL", "Rasta gebruikt niet de vastgelegde Denzel-stem."));
  } else if (!input.rastaVoiceId) {
    findings.push(finding("STALE_VOICE_REUSE", "NEEDS_REVIEW", "De Rasta-stem is niet vastgelegd."));
  } else {
    findings.push(finding("STALE_VOICE_REUSE", "PASS", "Rasta gebruikt de vastgelegde stem."));
  }

  if (input.commercialSeconds == null) {
    findings.push(finding("COMMERCIAL_DURATION_EXCEEDED", "NEEDS_REVIEW", "De commercialduur is niet gemeten."));
  } else if (!commercialDurationAllowed(input.commercialSeconds, input.maxCommercialSeconds ?? 10)) {
    findings.push(finding("COMMERCIAL_DURATION_EXCEEDED", "FAIL", "De commercial is langer dan het maximum."));
  } else {
    findings.push(finding("COMMERCIAL_DURATION_EXCEEDED", "PASS", "De commercialduur blijft binnen het maximum."));
  }

  if ((input.commercialMessageCount ?? 0) > 1 && input.textOverlapCount == null) {
    findings.push(finding("DUPLICATE_COMMERCIAL", "NEEDS_REVIEW", "Meerdere commercials zijn niet op overlap gecontroleerd."));
  } else if ((input.commercialMessageCount ?? 0) > 2 && ((input.textOverlapCount ?? 0) > 0 || (input.voiceOverlapCount ?? 0) > 0)) {
    findings.push(finding("DUPLICATE_COMMERCIAL", "FAIL", "Er staan te veel commerciële boodschappen tegelijk in de afsluiting."));
  } else if ((input.commercialMessageCount ?? 0) > 2) {
    findings.push(finding("DUPLICATE_COMMERCIAL", "NEEDS_REVIEW", "Er zijn meerdere commerciële boodschappen. Volgorde en overlap blijven een controle."));
  } else {
    findings.push(finding("DUPLICATE_COMMERCIAL", "PASS", "Er is geen dubbele commercial geteld."));
  }

  findings.push(overlapFinding("TEXT_OVERLAP", input.textOverlapCount, "tekst"));
  findings.push(overlapFinding("VOICEOVER_OVERLAP", input.voiceOverlapCount, "stem"));

  if (input.expectedProduct && input.promotedProduct && input.expectedProduct !== input.promotedProduct) {
    findings.push(finding("WRONG_PRODUCT_PROMOTION", "FAIL", "De commercial noemt een ander product."));
  } else if (input.expectedProduct && !input.promotedProduct) {
    findings.push(finding("WRONG_PRODUCT_PROMOTION", "NEEDS_REVIEW", "Het gepromote product is niet vastgelegd."));
  } else {
    findings.push(finding("WRONG_PRODUCT_PROMOTION", "PASS", "De productpromotie komt overeen of is niet vereist."));
  }

  if ((input.endCardCount ?? 0) > 1) {
    findings.push(finding("ENDCARD_DUPLICATION", "FAIL", "Er staat meer dan één eindkaart."));
  } else if (input.endCardCount == null) {
    findings.push(finding("ENDCARD_DUPLICATION", "NEEDS_REVIEW", "Het aantal eindkaarten is niet geteld."));
  } else {
    findings.push(finding("ENDCARD_DUPLICATION", "PASS", "Er is één eindafsluiting."));
  }

  if (input.previousDuration != null && input.nextDuration != null && Math.abs(input.nextDuration - input.previousDuration) > 0.15) {
    findings.push(input.durationChangeReason
      ? finding("UNEXPECTED_DURATION_CHANGE", "PASS", `Speelduur gewijzigd: ${input.durationChangeReason}`)
      : finding("UNEXPECTED_DURATION_CHANGE", "FAIL", "De speelduur is gewijzigd zonder reden."));
  } else {
    findings.push(finding("UNEXPECTED_DURATION_CHANGE", "PASS", "De speelduur is niet onverwacht gewijzigd."));
  }

  if (input.audioVideoDriftSeconds == null) {
    findings.push(finding("AUDIO_VIDEO_DRIFT", "NEEDS_REVIEW", "Beeld en geluid zijn niet op drift gemeten."));
  } else if (Math.abs(input.audioVideoDriftSeconds) > 0.12) {
    findings.push(finding("AUDIO_VIDEO_DRIFT", "FAIL", "Beeld en geluid lopen uiteen."));
  } else {
    findings.push(finding("AUDIO_VIDEO_DRIFT", "PASS", "Beeld en geluid blijven gelijk."));
  }

  if (input.speakerLipsyncMismatch == null) {
    findings.push(finding("WRONG_SPEAKER_LIPSYNC", "NEEDS_REVIEW", "Lipsync per spreker is niet gemeten."));
  } else if (input.speakerLipsyncMismatch) {
    findings.push(finding("WRONG_SPEAKER_LIPSYNC", "FAIL", "Een andere spreker beweegt de mond."));
  } else {
    findings.push(finding("WRONG_SPEAKER_LIPSYNC", "PASS", "Alleen de bedoelde spreker heeft lipsync."));
  }

  if (input.approvedCommercialText && input.spokenCommercialText && !spokenMatches(input.approvedCommercialText, input.spokenCommercialText)) {
    findings.push(finding("STALE_COMMERCIAL_REUSE", "FAIL", "De gesproken commercial komt niet overeen met de tekst."));
  }

  return findings;
}

function overlapFinding(id: "TEXT_OVERLAP" | "VOICEOVER_OVERLAP", count: number | null | undefined, label: string): CommercialQcFinding {
  if (count == null) return finding(id, "NEEDS_REVIEW", `Overlappende ${label} is niet gemeten.`);
  if (count > 0) return finding(id, "FAIL", `${count} overlappende ${label}.`);
  return finding(id, "PASS", `Geen overlappende ${label}.`);
}

function spokenMatches(expected: string, spoken: string): boolean {
  const normalize = (value: string) => value.toLocaleLowerCase("nl").replace(/[^a-z0-9à-ÿ]+/gi, " ").trim();
  const want = normalize(expected);
  const got = normalize(spoken);
  if (!want || !got) return false;
  const words = want.split(" ").filter((word) => word.length > 3);
  const hits = words.filter((word) => got.includes(word)).length;
  return hits >= Math.max(2, Math.ceil(words.length * 0.6));
}

export function commercialQcBlocksPublish(findings: CommercialQcFinding[]): boolean {
  return findings.some((item) => item.verdict !== "PASS");
}

export function commercialRoleAllowsLipsync(role: string | null | undefined, speaker: string | null | undefined, offScreen: boolean, visibleSpeaker: boolean): boolean {
  if (commercialLineRole(role)) return false;
  return voiceOverGetsLipsync({ role, speaker, offScreen, visibleSpeaker });
}
