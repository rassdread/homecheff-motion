/**
 * Classify Studio audio sources before mixing.
 * A mixed video soundtrack is never treated as instrumental music.
 * RMS alone cannot prove that a file contains only music.
 */

export const AUDIO_SOURCE_KINDS = [
  "MUSIC_INSTRUMENTAL",
  "MUSIC_WITH_VOCALS",
  "DIALOGUE",
  "COMMERCIAL_VOICEOVER",
  "SOUND_EFFECT",
  "AMBIENCE",
  "MIXED_AUDIO",
  "UNKNOWN",
] as const;

export type AudioSourceKind = (typeof AUDIO_SOURCE_KINDS)[number];

export type AudioSourceVerdict = "PASS" | "FAIL" | "NEEDS_REVIEW" | "NEEDS_HUMAN_REVIEW";

export type AudioSourceEvidence = {
  path?: string | null;
  declaredKind?: AudioSourceKind | null;
  productionRole?: string | null;
  transcript?: string | null;
  speechDetected?: boolean | null;
  comparedDialogueHits?: number | null;
  repeatedSpeechHits?: number | null;
  rmsDb?: number | null;
  metadataInstrumental?: boolean | null;
  fromMixedVideo?: boolean | null;
};

export type AudioSourceClassification = {
  kind: AudioSourceKind;
  verdict: AudioSourceVerdict;
  reasons: string[];
};

export type RepeatedDialogueHit = {
  phrase: string;
  time: number;
  confidence: number;
};

export type CommercialOverlapWindow = {
  start: number;
  end: number;
  emmaSpeaking: boolean;
  otherDialogueDetected: boolean;
  directedOverlap?: boolean;
};

const SPEECH_MARKERS = [
  "kom",
  "loop",
  "brother",
  "broer",
  "homecheff",
  "homechef",
  "gekookt",
  "gekweekt",
  "studio",
  "boomp",
  "strik",
  "tomaat",
  "rasta",
];

function normalize(value: string): string {
  return value.toLocaleLowerCase("nl").replace(/[^a-z0-9à-ÿ]+/gi, " ").trim();
}

function transcriptLooksLikeSpeech(transcript: string | null | undefined): boolean {
  if (!transcript) return false;
  const text = normalize(transcript);
  if (!text) return false;
  if (text === "muziek" || text === "music") return false;
  return SPEECH_MARKERS.some((marker) => text.includes(marker)) || text.split(" ").filter((word) => word.length > 2).length >= 3;
}

function transcriptLooksLikeMusicOnly(transcript: string | null | undefined): boolean {
  if (!transcript) return false;
  const text = normalize(transcript);
  return text === "muziek" || text === "music" || text.includes("muziek") && !transcriptLooksLikeSpeech(transcript);
}

export function rmsAloneCannotClassifyInstrumental(evidence: AudioSourceEvidence): boolean {
  const hasRms = evidence.rmsDb != null;
  const hasContentCheck = Boolean(
    evidence.transcript
    || evidence.speechDetected != null
    || evidence.comparedDialogueHits != null
    || evidence.productionRole
    || evidence.declaredKind
    || evidence.metadataInstrumental != null,
  );
  return hasRms && !hasContentCheck;
}

export function classifyAudioSource(evidence: AudioSourceEvidence): AudioSourceClassification {
  const reasons: string[] = [];
  if (rmsAloneCannotClassifyInstrumental(evidence)) {
    return {
      kind: "UNKNOWN",
      verdict: "NEEDS_REVIEW",
      reasons: ["Een RMS-meting alleen bewijst niet dat een bron uitsluitend muziek is."],
    };
  }

  if (evidence.fromMixedVideo) {
    reasons.push("De bron komt uit een gemengde videomix.");
    return { kind: "MIXED_AUDIO", verdict: "FAIL", reasons };
  }

  const speech = evidence.speechDetected === true || transcriptLooksLikeSpeech(evidence.transcript);
  const dialogueHits = evidence.comparedDialogueHits ?? 0;
  const repeats = evidence.repeatedSpeechHits ?? 0;
  if (dialogueHits > 0) reasons.push(`Er zijn ${dialogueHits} overeenkomsten met bestaande dialoogbestanden.`);
  if (repeats > 0) reasons.push(`Er zijn ${repeats} herhaalde gesproken fragmenten.`);

  if (evidence.declaredKind === "COMMERCIAL_VOICEOVER" || evidence.productionRole === "commercial") {
    if (speech && dialogueHits > 0) {
      return { kind: "MIXED_AUDIO", verdict: "FAIL", reasons: [...reasons, "De commercialbron bevat andere stemmen."] };
    }
    return { kind: "COMMERCIAL_VOICEOVER", verdict: speech || evidence.transcript ? "PASS" : "NEEDS_REVIEW", reasons };
  }

  if (evidence.declaredKind === "DIALOGUE" || evidence.productionRole === "dialogue") {
    return { kind: "DIALOGUE", verdict: speech || evidence.transcript ? "PASS" : "NEEDS_REVIEW", reasons };
  }

  if (evidence.declaredKind === "AMBIENCE" || evidence.productionRole === "ambience") {
    if (speech || dialogueHits > 0) {
      return { kind: "MIXED_AUDIO", verdict: "FAIL", reasons: [...reasons, "De ambiencebron bevat spraak."] };
    }
    return { kind: "AMBIENCE", verdict: "PASS", reasons };
  }

  if (evidence.declaredKind === "SOUND_EFFECT" || evidence.productionRole === "sfx") {
    return { kind: "SOUND_EFFECT", verdict: speech ? "NEEDS_REVIEW" : "PASS", reasons };
  }

  const wantsMusic = evidence.declaredKind === "MUSIC_INSTRUMENTAL"
    || evidence.declaredKind === "MUSIC_WITH_VOCALS"
    || evidence.productionRole === "music"
    || evidence.metadataInstrumental === true;

  if (wantsMusic) {
    if (speech || dialogueHits > 0 || repeats > 0) {
      reasons.push("De vermeende muziekbron bevat gesproken tekst of personagestemmen.");
      return { kind: dialogueHits > 0 || repeats > 0 ? "MIXED_AUDIO" : "MUSIC_WITH_VOCALS", verdict: "FAIL", reasons };
    }
    if (evidence.speechDetected == null && !evidence.transcript && evidence.metadataInstrumental !== true) {
      return {
        kind: "UNKNOWN",
        verdict: "NEEDS_REVIEW",
        reasons: ["De muziekbron is niet op spraak of herkomst gecontroleerd."],
      };
    }
    if (evidence.metadataInstrumental === true || transcriptLooksLikeMusicOnly(evidence.transcript) || evidence.speechDetected === false) {
      return { kind: "MUSIC_INSTRUMENTAL", verdict: "PASS", reasons: reasons.length ? reasons : ["De bron is als instrumentale muziek gecontroleerd."] };
    }
    return { kind: "UNKNOWN", verdict: "NEEDS_HUMAN_REVIEW", reasons: ["De muziekbron is niet eenduidig instrumentaal."] };
  }

  if (speech && dialogueHits > 0) {
    return { kind: "MIXED_AUDIO", verdict: "FAIL", reasons };
  }
  if (speech) {
    return { kind: "DIALOGUE", verdict: "NEEDS_REVIEW", reasons: ["Er is spraak gehoord, maar de productierol ontbreekt."] };
  }
  return { kind: "UNKNOWN", verdict: "NEEDS_REVIEW", reasons: ["De bronsoort kon niet betrouwbaar worden vastgesteld."] };
}

export function canUseAsInstrumentalBed(classification: AudioSourceClassification): boolean {
  return classification.kind === "MUSIC_INSTRUMENTAL" && classification.verdict === "PASS";
}

export function mixedVideoCannotBeInstrumentalBed(evidence: AudioSourceEvidence): AudioSourceClassification {
  const classification = classifyAudioSource({ ...evidence, fromMixedVideo: true, productionRole: evidence.productionRole ?? "music" });
  if (canUseAsInstrumentalBed(classification)) {
    return { kind: "MIXED_AUDIO", verdict: "FAIL", reasons: ["Een gemengde videomix mag niet als instrumentale muziekbron dienen."] };
  }
  return classification;
}

export function detectRepeatedDialogue(hits: RepeatedDialogueHit[] | null | undefined): {
  verdict: AudioSourceVerdict;
  count: number;
  hits: RepeatedDialogueHit[];
} {
  if (!hits) {
    return { verdict: "NEEDS_REVIEW", count: 0, hits: [] };
  }
  const confident = hits.filter((hit) => hit.confidence >= 0.55);
  if (confident.length) {
    return { verdict: "FAIL", count: confident.length, hits: confident };
  }
  const uncertain = hits.filter((hit) => hit.confidence >= 0.35);
  if (uncertain.length) {
    return { verdict: "NEEDS_HUMAN_REVIEW", count: uncertain.length, hits: uncertain };
  }
  return { verdict: "PASS", count: 0, hits: [] };
}

export function detectUnwantedCommercialOverlap(windows: CommercialOverlapWindow[] | null | undefined): {
  verdict: AudioSourceVerdict;
  count: number;
} {
  if (!windows?.length) {
    return { verdict: "NEEDS_REVIEW", count: 0 };
  }
  const hits = windows.filter((window) => window.emmaSpeaking && window.otherDialogueDetected && !window.directedOverlap);
  if (hits.length) {
    return { verdict: "FAIL", count: hits.length };
  }
  return { verdict: "PASS", count: 0 };
}

export function recognizedCommercialDoesNotClearOverlap(input: {
  commercialRecognized: boolean;
  overlapCount: number | null;
}): AudioSourceVerdict {
  if (input.overlapCount == null) return "NEEDS_REVIEW";
  if (input.overlapCount > 0) return "FAIL";
  if (!input.commercialRecognized) return "FAIL";
  return "PASS";
}
