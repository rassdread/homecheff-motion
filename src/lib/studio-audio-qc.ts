/**
 * Final audio QC for Studio exports.
 * A successful render or a present file is never enough for PASS.
 */

export type AudioQcVerdict = "PASS" | "FAIL" | "NEEDS_REVIEW";

export type AudioQcFinding = {
  id: string;
  verdict: AudioQcVerdict;
  note: string;
};

export type LoudnessSample = { time: number; db: number };

export type MusicWindow = {
  start: number;
  end: number;
  directedStop?: boolean;
};

export type CommercialSentenceCheck = {
  role: "product" | "marketplace" | "studio" | "delivery";
  expected: string;
  heard?: string | null;
  voiceId?: string | null;
  expectedVoiceId?: string | null;
};

function finding(id: string, verdict: AudioQcVerdict, note: string): AudioQcFinding {
  return { id, verdict, note };
}

function normalize(value: string): string {
  return value.toLocaleLowerCase("nl").replace(/[^a-z0-9à-ÿ]+/gi, " ").trim();
}

function sentenceComplete(expected: string, heard: string): boolean {
  const want = normalize(expected).split(" ").filter(Boolean);
  const got = normalize(heard);
  if (!want.length || !got) return false;
  const first = want[0]!;
  const last = want[want.length - 1]!;
  if (!got.includes(first) || !got.endsWith(last) && !got.includes(last)) return false;
  const hits = want.filter((word) => word.length > 2 && got.includes(word)).length;
  return hits >= Math.max(2, Math.ceil(want.filter((word) => word.length > 2).length * 0.8));
}

export function musicContinuityQc(input: {
  samples?: LoudnessSample[] | null;
  expectedMusicWindows?: MusicWindow[] | null;
  dialogueWindows?: MusicWindow[] | null;
  dropoutDropDb?: number;
}): AudioQcFinding {
  if (!input.samples?.length || !input.expectedMusicWindows?.length) {
    return finding("MUSIC_CONTINUITY", "NEEDS_REVIEW", "De muziektijdlijn is niet tegen de export gemeten.");
  }
  const drop = input.dropoutDropDb ?? 16;
  let dropouts = 0;
  for (const window of input.expectedMusicWindows) {
    if (window.directedStop) continue;
    const inside = input.samples.filter((sample) => sample.time >= window.start && sample.time <= window.end);
    if (inside.length < 2) {
      return finding("MUSIC_CONTINUITY", "NEEDS_REVIEW", "Een muziekvenster heeft te weinig meetpunten.");
    }
    const ordered = [...inside].sort((a, b) => a.time - b.time);
    for (let index = 1; index < ordered.length; index += 1) {
      const previous = ordered[index - 1]!;
      const current = ordered[index]!;
      if (previous.db - current.db >= drop && current.db < -42) dropouts += 1;
    }
  }
  if (dropouts > 0) {
    return finding("MUSIC_CONTINUITY", "FAIL", `${dropouts} onbedoelde muziekdalingen gemeten.`);
  }
  return finding("MUSIC_CONTINUITY", "PASS", "De gemeten muziek blijft doorlopen buiten bewuste stops.");
}

export function commercialSentenceQc(input: {
  sentences?: CommercialSentenceCheck[] | null;
}): AudioQcFinding[] {
  if (!input.sentences?.length) {
    return [finding("COMMERCIAL_SENTENCE_COMPLETE", "NEEDS_REVIEW", "De commerciële zinnen zijn niet per zin beluisterd.")];
  }
  const findings: AudioQcFinding[] = [];
  const heardStudio = input.sentences.some((sentence) => sentence.role === "studio" && sentence.heard);
  const missingProduct = input.sentences.some((sentence) => sentence.role !== "studio" && !sentence.heard);
  if (heardStudio && missingProduct) {
    findings.push(finding("STUDIO_SENTENCE_NOT_ENOUGH", "FAIL", "Een herkenbare Studiozin keurt een ontbrekende productzin niet goed."));
  }
  for (const sentence of input.sentences) {
    const id = `COMMERCIAL_${sentence.role.toUpperCase()}`;
    if (!sentence.heard) {
      findings.push(finding(id, "FAIL", `De zin ontbreekt: ${sentence.expected}`));
      continue;
    }
    if (sentence.expectedVoiceId && sentence.voiceId && sentence.voiceId !== sentence.expectedVoiceId) {
      findings.push(finding(id, "FAIL", "De commerciële zin gebruikt niet de vastgelegde stem."));
      continue;
    }
    if (!sentence.voiceId) {
      findings.push(finding(id, "NEEDS_REVIEW", "De stembron van deze zin is niet vastgelegd."));
      continue;
    }
    if (!sentenceComplete(sentence.expected, sentence.heard)) {
      findings.push(finding(id, "FAIL", `De zin is onvolledig: ${sentence.expected}`));
      continue;
    }
    findings.push(finding(id, "PASS", "De zin is volledig en aan de juiste stem gekoppeld."));
  }
  return findings;
}

export function finalMp4AudioQc(input: {
  measuredExport?: boolean;
  music?: AudioQcFinding | null;
  sentences?: AudioQcFinding[] | null;
  clickCount?: number | null;
  unintendedSilenceCount?: number | null;
  voiceOverlapCount?: number | null;
}): AudioQcFinding {
  if (!input.measuredExport) {
    return finding("FINAL_MP4_AUDIO_QC", "NEEDS_REVIEW", "De geëxporteerde MP4 is niet zelf gemeten.");
  }
  const parts = [input.music, ...(input.sentences ?? [])].filter((item): item is AudioQcFinding => Boolean(item));
  if (!parts.length || input.clickCount == null || input.unintendedSilenceCount == null || input.voiceOverlapCount == null) {
    return finding("FINAL_MP4_AUDIO_QC", "NEEDS_REVIEW", "Niet elke eindcontrole is op de MP4 uitgevoerd.");
  }
  if (parts.some((item) => item.verdict === "FAIL") || input.clickCount > 0 || input.unintendedSilenceCount > 0 || input.voiceOverlapCount > 0) {
    return finding("FINAL_MP4_AUDIO_QC", "FAIL", "De eindmeting vond een audiofout.");
  }
  if (parts.some((item) => item.verdict !== "PASS")) {
    return finding("FINAL_MP4_AUDIO_QC", "NEEDS_REVIEW", "De eindmeting is niet volledig zeker.");
  }
  return finding("FINAL_MP4_AUDIO_QC", "PASS", "De gemeten export doorstond de audio-eindcontrole.");
}

export function audioQcBlocksAutomaticPass(findings: AudioQcFinding[]): boolean {
  return findings.some((item) => item.verdict !== "PASS");
}
