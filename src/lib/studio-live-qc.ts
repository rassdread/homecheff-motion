/**
 * Internal production QC. A finished file is not a pass.
 * Human review stays required when a check cannot judge the picture.
 */

import { conversationCoverageQc } from "@/lib/studio-live-conversation-director";
import { evaluateLipsyncTiming, evaluateVisemeReview } from "@/lib/studio-live-lipsync-timing";
import { inferLockedObjects, objectContinuityQc, shotNeedsLockedObject } from "@/lib/studio-live-object-continuity";
import { brandContinuityQc, inferExpectedBrandMarks } from "@/lib/studio-live-brand-continuity";
import { cardReadTimeQc, type TimedWindow } from "@/lib/studio-live-commercial-sequence";
import {
  abruptVolumeJumpQc,
  brandContinuityAcrossScenesQc,
  overlappingWindowQc,
  shortFaceMotionQc,
} from "@/lib/studio-live-finish-qc";
import { commercialQc, type CommercialQcInput } from "@/lib/studio-commercial-qc";
import {
  commercialSentenceQc,
  finalMp4AudioQc,
  mixSeamQc,
  musicContinuityQc,
  musicDiscontinuityQc,
  musicRestartQc,
  suddenVolumeChangeQc,
  type CommercialSentenceCheck,
  type LoudnessSample,
  type MusicFingerprintSample,
  type MusicWindow,
} from "@/lib/studio-audio-qc";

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
  const coverage = conversationCoverageQc(input.shots.map((shot) => ({
    id: shot.id,
    speaker: shot.speaker,
    speech: shot.speech,
    characters: shot.characters,
    offScreen: false,
  })));
  const locked = inferLockedObjects(
    input.shots.map((shot) => `${shot.id} ${shot.prompt} ${shot.characters.join(" ")}`).join("\n"),
    input.shots.some((shot) => shot.id.startsWith("ep3-")),
  );
  const objects = objectContinuityQc(input.shots, locked);
  const brands = brandContinuityQc({
    marks: inferExpectedBrandMarks(
      input.shots.map((shot) => `${shot.id} ${shot.prompt} ${shot.characters.join(" ")}`).join("\n"),
      input.shots.some((shot) => shot.id.startsWith("ep3-")),
    ),
    ocrRan: false,
    stage: "pre_production",
  });
  return [
    { id: "storyboard", stage: "pre_production", verdict: input.shots.length > 0 ? "pass" : "fail", note: "Een goedgekeurd storyboard is verplicht." },
    { id: "references", stage: "pre_production", verdict: input.missingReferences.length ? "fail" : "pass", note: input.missingReferences.join(", ") || "Verplichte referenties zijn aanwezig." },
    { id: "price", stage: "pre_production", verdict: input.ownerProduction || input.catalogPriced ? "pass" : "fail", note: "Een klantproductie start niet zonder catalogusprijs." },
    ...coverage.map((finding) => ({
      id: finding.id,
      stage: "pre_production" as const,
      verdict: finding.verdict === "pass" ? "needs_human" as const : finding.verdict,
      note: finding.note,
    })),
    ...objects.map((finding) => ({
      id: finding.id,
      stage: finding.stage === "pre_animation" ? "pre_production" as const : finding.stage,
      verdict: finding.verdict,
      note: finding.note,
    })),
    ...brands.map((finding) => ({
      id: finding.id,
      stage: "pre_production" as const,
      verdict: finding.verdict === "pass" ? "needs_human" as const : finding.verdict,
      note: finding.note,
    })),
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
  if (shot.lipsync && shot.speech) {
    findings.push({
      id: `${shot.id}-closed-mouth-source`,
      stage: "pre_animation",
      verdict: /mouths closed|monden dicht|Source motion keeps every mouth closed/i.test(shot.prompt) ? "needs_human" : "fail",
      note: "Beweging voor lipsync start met gesloten monden. Open praatmonden in de bron maken luisteraars en visemen onnatuurlijk.",
    });
  }
  const locked = inferLockedObjects(`${shot.id} ${shot.prompt} ${shot.characters.join(" ")}`, shot.id.startsWith("ep3-"));
  for (const object of locked) {
    if (!shotNeedsLockedObject(shot, object)) continue;
    findings.push({
      id: `${shot.id}-${object.id}-lock`,
      stage: "pre_animation",
      verdict: shot.prompt.includes(`Locked object ${object.id}`) ? "needs_human" : "fail",
      note: shot.prompt.includes(`Locked object ${object.id}`)
        ? `${object.label} staat vast in de prompt. Kleur, materiaal, formaat, vulling, aantal en houder blijven een kijkcontrole.`
        : `Vaste objectreferentie ${object.label} ontbreekt in dit shot.`,
    });
  }
  const brands = inferExpectedBrandMarks(`${shot.id} ${shot.prompt} ${shot.characters.join(" ")}`, shot.id.startsWith("ep3-"));
  if (brands.length && /praxis|sweet|salt|oliebollen|gevel|facade|kraam|stall|pack/i.test(`${shot.id} ${shot.prompt}`)) {
    findings.push(...brandContinuityQc({ marks: brands, ocrRan: false, stage: "pre_animation" }).map((finding) => ({
      id: `${shot.id}-${finding.id}`,
      stage: "pre_animation" as const,
      verdict: finding.verdict === "pass" ? "needs_human" as const : finding.verdict,
      note: finding.note,
    })));
  }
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
  const findings: QcFinding[] = [
    { id: `${shot.id}-motion`, stage: "post_animation", verdict: shot.motionUrl ? "needs_human" : "fail", note: "Beweging vraagt controle op identiteit, schaal, handen en ongewenste spraakbeweging." },
    { id: `${shot.id}-silent-mouth`, stage: "post_animation", verdict: !shot.speech && shot.lipsync ? "fail" : "needs_human", note: "Een zwijgend personage mag geen spraakmond krijgen." },
  ];
  const brands = inferExpectedBrandMarks(`${shot.id} ${shot.prompt} ${shot.characters.join(" ")}`, shot.id.startsWith("ep3-"));
  if (brands.length && /praxis|sweet|salt|oliebollen|gevel|facade|kraam|stall|pack|flashback/i.test(`${shot.id} ${shot.prompt}`)) {
    findings.push(...brandContinuityQc({ marks: brands, ocrRan: false, stage: "post_animation" }).map((finding) => ({
      id: `${shot.id}-${finding.id}`,
      stage: "post_animation" as const,
      verdict: finding.verdict === "pass" ? "needs_human" as const : finding.verdict,
      note: `${finding.note} Controleer letters over de hele beweging, ook tussenliggende frames.`,
    })));
  }
  return findings;
}

export function postLipsyncQc(shot: LiveQcShot, options?: { requireUrl?: boolean; audioOffsetMs?: number | null; mouthMeasured?: boolean; mouthOffsetMs?: number | null; plannedStartSeconds?: number; measuredSpeechStartSeconds?: number | null; mouthOnsetSeconds?: number | null; speechOnsetSeconds?: number | null; visemeMatchReviewed?: boolean; visemeMatchOk?: boolean | null; exaggeratedMouth?: boolean | null; mouthClosedAfterSpeech?: boolean | null; listenerMouthMoved?: boolean | null; extraSpeechAfterLine?: boolean | null }): QcFinding[] {
  if (!shot.speech && shot.lipsync) {
    return [{ id: `${shot.id}-silent-lipsync`, stage: "post_lipsync", verdict: "fail", note: "Een zwijgend personage krijgt geen lipsync." }];
  }
  if (shot.speech && shot.speaker && !shot.characters.includes(shot.speaker) && shot.lipsync) {
    return [{ id: `${shot.id}-offscreen-lipsync`, stage: "post_lipsync", verdict: "fail", note: "Voice-over krijgt geen lipsync." }];
  }
  if ((options?.requireUrl ?? true) && shot.lipsync && !shot.lipsyncUrl) {
    return [{ id: `${shot.id}-lipsync-missing`, stage: "post_lipsync", verdict: "fail", note: "Lipsync ontbreekt voor de zichtbare spreker." }];
  }
  if (!shot.lipsync) {
    return [{ id: `${shot.id}-lipsync`, stage: "post_lipsync", verdict: "pass", note: "Dit shot vraagt geen lipsync." }];
  }
  if (options?.audioOffsetMs != null && Math.abs(options.audioOffsetMs) > (2 / 24) * 1000 + 0.5) {
    return [{ id: `${shot.id}-lipsync`, stage: "post_lipsync", verdict: "fail", note: `Audio-offset ${options.audioOffsetMs.toFixed(1)} ms is groter dan twee frames.` }];
  }
  const timing = evaluateLipsyncTiming({
    shotId: shot.id,
    speaker: shot.speaker,
    plannedStartSeconds: options?.plannedStartSeconds ?? 0,
    measuredSpeechStartSeconds: options?.measuredSpeechStartSeconds ?? (options?.audioOffsetMs != null ? (options.audioOffsetMs / 1000) : null),
    mouthOnsetSeconds: options?.mouthOnsetSeconds ?? null,
    speechOnsetSeconds: options?.speechOnsetSeconds ?? null,
  });
  if (timing.some((finding) => finding.verdict === "fail") || (options?.mouthOffsetMs != null && Math.abs(options.mouthOffsetMs) > (2 / 24) * 1000 + 0.5)) {
    return timing.some((finding) => finding.verdict === "fail")
      ? timing
      : [{ id: `${shot.id}-mouth-offset`, stage: "post_lipsync", verdict: "fail", note: `Mond-offset ${options!.mouthOffsetMs!.toFixed(1)} ms is groter dan twee frames.` }];
  }
  const viseme = evaluateVisemeReview({
    shotId: shot.id,
    speaker: shot.speaker,
    audioOffsetMs: options?.audioOffsetMs ?? null,
    visemeMatchReviewed: options?.visemeMatchReviewed,
    visemeMatchOk: options?.visemeMatchOk,
    exaggeratedMouth: options?.exaggeratedMouth,
    mouthClosedAfterSpeech: options?.mouthClosedAfterSpeech,
    listenerMouthMoved: options?.listenerMouthMoved,
    extraSpeechAfterLine: options?.extraSpeechAfterLine,
  });
  if (viseme.some((finding) => finding.verdict === "fail")) return viseme;
  return [{
    id: `${shot.id}-lipsync`,
    stage: "post_lipsync",
    verdict: "needs_human",
    note: options?.mouthMeasured || options?.mouthOnsetSeconds != null
      ? "Audio-offset valt binnen twee frames. Mondstanden per klank, stiltes en het sluiten van de mond blijven een kijkcontrole. Audio-offset alleen is geen goedkeuring."
      : "Aanwezigheid van een lipsync-bestand of mondbeweging is geen goedkeuring. Mondtiming blijft UNVERIFIED tot een meting. Audio-offset alleen is geen goedkeuring.",
  }, ...timing.filter((finding) => finding.id.endsWith("-mouth-offset")), ...viseme];
}

export function finalExportQc(input: {
  hasDialogue: boolean;
  dialogueRequired?: boolean;
  hasMusic: boolean;
  hasSubtitles: boolean;
  hasBranding: boolean;
  hasEndCard: boolean;
  hasFinalPose?: boolean;
  finalPoseRequired?: boolean;
  musicOverDialogue: boolean;
  textOverlapCount?: number;
  voiceOverlapCount?: number;
  commercialCards?: TimedWindow[];
  volumeSamples?: Array<{ time: number; db: number }>;
  brandLetterHeights?: number[];
  faceMotionSeconds?: number | null;
  commercial?: CommercialQcInput;
  measuredExportAudio?: boolean;
  musicSamples?: LoudnessSample[] | null;
  expectedMusicWindows?: MusicWindow[] | null;
  spliceTimes?: number[] | null;
  musicFingerprints?: MusicFingerprintSample[] | null;
  mixSeams?: Array<{ time: number; beforeDb: number; afterDb: number; gapMs: number }> | null;
  commercialSentences?: CommercialSentenceCheck[] | null;
  clickCount?: number | null;
  unintendedSilenceCount?: number | null;
}): QcFinding[] {
  const finish: QcFinding[] = [];
  if (input.textOverlapCount != null) {
    const finding = overlappingWindowQc("text", input.textOverlapCount);
    finish.push({ id: finding.id, stage: "final_export", verdict: finding.verdict, note: finding.note });
  }
  if (input.voiceOverlapCount != null) {
    const finding = overlappingWindowQc("voice", input.voiceOverlapCount);
    finish.push({ id: finding.id, stage: "final_export", verdict: finding.verdict, note: finding.note });
  }
  if (input.commercialCards?.length) {
    finish.push(...cardReadTimeQc(input.commercialCards).map((finding) => ({
      id: finding.id,
      stage: "final_export" as const,
      verdict: finding.verdict,
      note: finding.note,
    })));
  }
  if (input.volumeSamples) {
    const finding = abruptVolumeJumpQc(input.volumeSamples);
    finish.push({
      id: finding.id,
      stage: "final_export",
      verdict: finding.verdict === "needs_human" ? "needs_human" : finding.verdict,
      note: finding.note,
    });
  }
  if (input.brandLetterHeights) {
    const finding = brandContinuityAcrossScenesQc(input.brandLetterHeights);
    finish.push({
      id: finding.id,
      stage: "final_export",
      verdict: finding.verdict === "fail" ? "fail" : "needs_human",
      note: finding.note,
    });
  }
  if (input.faceMotionSeconds !== undefined) {
    const finding = shortFaceMotionQc({ durationSeconds: input.faceMotionSeconds });
    finish.push({
      id: finding.id,
      stage: "final_export",
      verdict: finding.verdict === "fail" ? "fail" : finding.verdict === "not_run" ? "not_run" : "needs_human",
      note: finding.note,
    });
  }
  const musicFinding = musicContinuityQc({
    samples: input.musicSamples,
    expectedMusicWindows: input.expectedMusicWindows,
  });
  finish.push({
    id: musicFinding.id,
    stage: "final_export",
    verdict: musicFinding.verdict === "PASS" ? "needs_human" : musicFinding.verdict === "FAIL" ? "fail" : "needs_human",
    note: musicFinding.note,
  });
  const extraAudio = [
    musicDiscontinuityQc({ samples: input.musicSamples, spliceTimes: input.spliceTimes }),
    suddenVolumeChangeQc({ samples: input.musicSamples }),
    musicRestartQc({ fingerprints: input.musicFingerprints }),
    mixSeamQc({ samples: input.musicSamples, seamTimes: input.spliceTimes }),
  ];
  for (const finding of extraAudio) {
    finish.push({
      id: finding.id,
      stage: "final_export",
      verdict: finding.verdict === "PASS" ? "needs_human" : finding.verdict === "FAIL" ? "fail" : "needs_human",
      note: finding.note,
    });
  }
  const sentenceFindings = commercialSentenceQc({ sentences: input.commercialSentences });
  for (const finding of sentenceFindings) {
    finish.push({
      id: finding.id,
      stage: "final_export",
      verdict: finding.verdict === "PASS" ? "needs_human" : finding.verdict === "FAIL" ? "fail" : "needs_human",
      note: finding.note,
    });
  }
  const exportAudio = finalMp4AudioQc({
    measuredExport: input.measuredExportAudio === true,
    music: musicFinding,
    sentences: sentenceFindings,
    extra: extraAudio,
    clickCount: input.clickCount,
    unintendedSilenceCount: input.unintendedSilenceCount,
    voiceOverlapCount: input.voiceOverlapCount,
  });
  finish.push({
    id: exportAudio.id,
    stage: "final_export",
    verdict: exportAudio.verdict === "PASS" ? "needs_human" : exportAudio.verdict === "FAIL" ? "fail" : "needs_human",
    note: exportAudio.note,
  });
  if (input.commercial) {
    for (const finding of commercialQc(input.commercial)) {
      finish.push({
        id: finding.id,
        stage: "final_export",
        verdict: finding.verdict === "PASS" ? "needs_human" : finding.verdict === "FAIL" ? "fail" : "needs_human",
        note: finding.verdict === "PASS" ? `${finding.note} Beeld en stem blijven een kijk- en luistercontrole.` : finding.note,
      });
    }
  }
  return [
    { id: "dialogue", stage: "final_export", verdict: input.hasDialogue || input.dialogueRequired === false ? "pass" : "fail", note: input.dialogueRequired === false ? "Deze productie vraagt geen gesproken tekst." : "Gesproken tekst moet in de eindmix zitten." },
    { id: "music", stage: "final_export", verdict: input.hasMusic ? "needs_human" : "fail", note: "Aanwezige muziekbestanden zijn geen bewijs dat de muziek in de export doorloopt." },
    { id: "music-balance", stage: "final_export", verdict: input.musicOverDialogue ? "fail" : "uncertain", note: "Verstaanbaarheid blijft een luistertest." },
    { id: "subtitles", stage: "final_export", verdict: input.hasSubtitles ? "pass" : "fail", note: "Gevraagde ondertiteling moet zichtbaar zijn." },
    { id: "branding", stage: "final_export", verdict: input.hasBranding ? "pass" : "fail", note: "Geselecteerde branding moet zichtbaar zijn." },
    { id: "endcard", stage: "final_export", verdict: input.hasFinalPose || input.hasEndCard ? "needs_human" : "fail", note: "De merkafsluiting hoort over de eindpose, niet als vervangend zwart scherm." },
    { id: "final-pose", stage: "final_export", verdict: input.finalPoseRequired === false ? "pass" : input.hasFinalPose ? "needs_human" : "fail", note: "De gezamenlijke eindpose moet aanwezig zijn voordat de video definitief klaar is." },
    ...finish,
    ...brandContinuityQc({
      marks: inferExpectedBrandMarks("Praxis Sweet & Salt Oliebollen", true),
      ocrRan: false,
      stage: "final_export",
    }).map((finding) => ({
      id: finding.id,
      stage: "final_export" as const,
      verdict: finding.verdict === "pass" ? "needs_human" as const : finding.verdict,
      note: finding.note,
    })),
  ];
}

export function customerDeliveryAllowed(findings: QcFinding[]): boolean {
  return findings.every((finding) => finding.verdict !== "fail");
}
