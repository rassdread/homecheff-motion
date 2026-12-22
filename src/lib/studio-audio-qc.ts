/**
 * Final audio QC for Studio exports.
 * A successful render or a present file is never enough for PASS.
 * Loudness-only continuity checks are not enough: musical splices can stay loud.
 */

export type AudioQcVerdict = "PASS" | "FAIL" | "NEEDS_REVIEW" | "NEEDS_HUMAN_REVIEW";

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
  onScreenText?: string | null;
};

export type MusicFingerprintSample = {
  time: number;
  rmsDb: number;
  flux: number;
  playheadSeconds?: number | null;
  expectedPlayheadSeconds?: number | null;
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

export function musicDiscontinuityQc(input: {
  samples?: LoudnessSample[] | null;
  spliceTimes?: number[] | null;
  holeDb?: number;
  holeMs?: number;
}): AudioQcFinding {
  if (!input.samples?.length) {
    return finding("MUSIC_DISCONTINUITY", "NEEDS_REVIEW", "De export is niet op muzikale discontinuïteit gemeten.");
  }
  const holeDb = input.holeDb ?? -45;
  const holes = input.samples.filter((sample) => sample.db <= holeDb);
  const spliceHits = (input.spliceTimes ?? []).filter((time) =>
    input.samples!.some((sample) => Math.abs(sample.time - time) <= 0.04 && sample.db <= holeDb),
  );
  if (holes.length || spliceHits.length) {
    return finding(
      "MUSIC_DISCONTINUITY",
      "FAIL",
      `Muzikale onderbreking gemeten (${holes.length} stille frames, ${spliceHits.length} lassen).`,
    );
  }
  return finding("MUSIC_DISCONTINUITY", "PASS", "Geen korte muzikale gaten of las-stiltes gemeten.");
}

export function suddenVolumeChangeQc(input: {
  samples?: LoudnessSample[] | null;
  jumpDb?: number;
}): AudioQcFinding {
  if (!input.samples?.length) {
    return finding("SUDDEN_VOLUME_CHANGE", "NEEDS_REVIEW", "Volumesprongen zijn niet gemeten.");
  }
  const jump = input.jumpDb ?? 10;
  const ordered = [...input.samples].sort((a, b) => a.time - b.time);
  let hits = 0;
  for (let index = 1; index < ordered.length; index += 1) {
    const delta = Math.abs(ordered[index]!.db - ordered[index - 1]!.db);
    if (delta >= jump && ordered[index]!.time - ordered[index - 1]!.time <= 0.12) hits += 1;
  }
  if (hits > 0) {
    return finding("SUDDEN_VOLUME_CHANGE", "FAIL", `${hits} plotselinge volumewisselingen gemeten.`);
  }
  return finding("SUDDEN_VOLUME_CHANGE", "PASS", "Geen plotselinge volumewisselingen gemeten.");
}

export function musicRestartQc(input: {
  fingerprints?: MusicFingerprintSample[] | null;
  restartFlux?: number;
}): AudioQcFinding {
  if (!input.fingerprints?.length) {
    return finding("MUSIC_RESTART", "NEEDS_REVIEW", "Muzikale herstarts zijn niet gemeten.");
  }
  const threshold = input.restartFlux ?? 0.42;
  const ordered = [...input.fingerprints].sort((a, b) => a.time - b.time);
  let hits = 0;
  for (let index = 1; index < ordered.length; index += 1) {
    const previous = ordered[index - 1]!;
    const current = ordered[index]!;
    if (current.flux - previous.flux >= threshold && current.rmsDb > -38 && previous.rmsDb > -38) hits += 1;
  }
  if (hits > 0) {
    return finding("MUSIC_RESTART", "FAIL", `${hits} mogelijke muzikale herstarts gemeten.`);
  }
  return finding("MUSIC_RESTART", "PASS", "Geen muzikale herstart gemeten.");
}

export function musicPlayheadQc(input: {
  fingerprints?: MusicFingerprintSample[] | null;
  toleranceSeconds?: number;
}): AudioQcFinding {
  if (!input.fingerprints?.length) {
    return finding("MUSIC_PLAYHEAD", "NEEDS_REVIEW", "De muzikale afspeelpositie is niet gemeten.");
  }
  const measured = input.fingerprints.filter(
    (sample) => sample.playheadSeconds != null && sample.expectedPlayheadSeconds != null,
  );
  if (!measured.length) {
    return finding("MUSIC_PLAYHEAD", "NEEDS_HUMAN_REVIEW", "De afspeelpositie kon niet betrouwbaar worden vastgelegd.");
  }
  const tolerance = input.toleranceSeconds ?? 0.12;
  const misses = measured.filter(
    (sample) => Math.abs((sample.playheadSeconds ?? 0) - (sample.expectedPlayheadSeconds ?? 0)) > tolerance,
  );
  if (misses.length) {
    return finding("MUSIC_PLAYHEAD", "FAIL", `${misses.length} verkeerde muzikale afspeelposities gemeten.`);
  }
  return finding("MUSIC_PLAYHEAD", "PASS", "De muzikale afspeelpositie blijft op de tijdlijn.");
}

export function doubleMusicQc(input: {
  musicBandDb?: number | null;
  expectedMusicBandDb?: number | null;
  extraDb?: number;
}): AudioQcFinding {
  if (input.musicBandDb == null || input.expectedMusicBandDb == null) {
    return finding("DOUBLE_MUSIC", "NEEDS_REVIEW", "Dubbele muziek is niet gemeten.");
  }
  const extra = input.extraDb ?? 5.5;
  if (input.musicBandDb - input.expectedMusicBandDb >= extra) {
    return finding("DOUBLE_MUSIC", "FAIL", "De muziekband is luider dan de enkele bedoelde muzieklaag.");
  }
  return finding("DOUBLE_MUSIC", "PASS", "Er is geen tweede muzieklaag boven de bedoelde mix gemeten.");
}

export function mixSeamQc(input: {
  samples?: LoudnessSample[] | null;
  seamTimes?: number[] | null;
}): AudioQcFinding {
  if (!input.samples?.length || !input.seamTimes?.length) {
    return finding("MIX_SEAM", "NEEDS_REVIEW", "Audiolasnaden zijn niet gemeten.");
  }
  const hits: number[] = [];
  for (const seam of input.seamTimes) {
    const around = input.samples.filter((sample) => Math.abs(sample.time - seam) <= 0.05);
    if (around.some((sample) => sample.db <= -45)) hits.push(seam);
    const before = input.samples.filter((sample) => sample.time >= seam - 0.12 && sample.time < seam - 0.02);
    const after = input.samples.filter((sample) => sample.time > seam + 0.02 && sample.time <= seam + 0.12);
    if (before.length && after.length) {
      const pre = before.reduce((sum, sample) => sum + sample.db, 0) / before.length;
      const post = after.reduce((sum, sample) => sum + sample.db, 0) / after.length;
      if (Math.abs(post - pre) >= 9) hits.push(seam);
    }
  }
  if (hits.length) {
    return finding("MIX_SEAM", "FAIL", `Abrupte overgang tussen audiomixen op ${hits.map((time) => time.toFixed(3)).join(", ")} s.`);
  }
  return finding("MIX_SEAM", "PASS", "Geen abrupte overgang tussen audiomixen gemeten.");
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
  const marketplace = input.sentences.find((sentence) => sentence.role === "marketplace");
  if (marketplace && marketplace.expected && !marketplace.heard) {
    findings.push(finding("MARKETPLACE_COMMERCIAL_MISSING", "FAIL", "De algemene HomeCheff-commercial ontbreekt."));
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
    if (sentence.onScreenText && !sentenceComplete(sentence.expected, sentence.onScreenText) && !normalize(sentence.onScreenText).includes(normalize(sentence.expected).split(" ")[0] ?? "")) {
      findings.push(finding(`${id}_TEXT`, "FAIL", "Beeldtekst en gesproken commercial komen niet overeen."));
      continue;
    }
    findings.push(finding(id, "PASS", "De zin is volledig en aan de juiste stem gekoppeld."));
  }
  return findings;
}

export function commercialTextSpeechQc(input: {
  spoken?: string | null;
  onScreen?: string | null;
  expected: string;
}): AudioQcFinding {
  if (!input.spoken || !input.onScreen) {
    return finding("COMMERCIAL_TEXT_SPEECH", "NEEDS_HUMAN_REVIEW", "Beeldtekst of spraak ontbreekt voor vergelijking.");
  }
  if (!sentenceComplete(input.expected, input.spoken)) {
    return finding("COMMERCIAL_TEXT_SPEECH", "FAIL", "De gesproken commercial is onvolledig.");
  }
  const screen = normalize(input.onScreen);
  const want = normalize(input.expected).split(" ").filter((word) => word.length > 3);
  const hits = want.filter((word) => screen.includes(word)).length;
  if (hits < Math.max(2, Math.ceil(want.length * 0.6))) {
    return finding("COMMERCIAL_TEXT_SPEECH", "FAIL", "De beeldtekst volgt de gesproken commercial niet.");
  }
  return finding("COMMERCIAL_TEXT_SPEECH", "PASS", "Beeldtekst en spraak horen bij dezelfde commercial.");
}

export function finalMp4AudioQc(input: {
  measuredExport?: boolean;
  music?: AudioQcFinding | null;
  sentences?: AudioQcFinding[] | null;
  extra?: AudioQcFinding[] | null;
  clickCount?: number | null;
  unintendedSilenceCount?: number | null;
  voiceOverlapCount?: number | null;
}): AudioQcFinding {
  if (!input.measuredExport) {
    return finding("FINAL_MP4_AUDIO_QC", "NEEDS_REVIEW", "De geëxporteerde MP4 is niet zelf gemeten.");
  }
  const parts = [input.music, ...(input.sentences ?? []), ...(input.extra ?? [])].filter((item): item is AudioQcFinding => Boolean(item));
  if (!parts.length || input.clickCount == null || input.unintendedSilenceCount == null || input.voiceOverlapCount == null) {
    return finding("FINAL_MP4_AUDIO_QC", "NEEDS_REVIEW", "Niet elke eindcontrole is op de MP4 uitgevoerd.");
  }
  if (parts.some((item) => item.verdict === "FAIL") || input.clickCount > 0 || input.unintendedSilenceCount > 0 || input.voiceOverlapCount > 0) {
    return finding("FINAL_MP4_AUDIO_QC", "FAIL", "De eindmeting vond een audiofout.");
  }
  if (parts.some((item) => item.verdict !== "PASS")) {
    return finding("FINAL_MP4_AUDIO_QC", "NEEDS_HUMAN_REVIEW", "De eindmeting is niet volledig zeker.");
  }
  return finding("FINAL_MP4_AUDIO_QC", "PASS", "De gemeten export doorstond de audio-eindcontrole.");
}

export function mixedSourceAsMusicQc(input: {
  sourceKind?: string | null;
  fromMixedVideo?: boolean | null;
  speechDetected?: boolean | null;
}): AudioQcFinding {
  if (!input.sourceKind) {
    return finding("MIXED_SOURCE_AS_MUSIC", "NEEDS_REVIEW", "De muziekbron is niet op soort gecontroleerd.");
  }
  if (input.fromMixedVideo || input.sourceKind === "MIXED_AUDIO" || input.sourceKind === "UNKNOWN") {
    return finding("MIXED_SOURCE_AS_MUSIC", "FAIL", "Een gemengde of onbekende bron mag niet als instrumentale muziek dienen.");
  }
  if (input.sourceKind !== "MUSIC_INSTRUMENTAL" || input.speechDetected) {
    return finding("MIXED_SOURCE_AS_MUSIC", "FAIL", "De muziekbron is niet vrij van spraak of andere lagen.");
  }
  return finding("MIXED_SOURCE_AS_MUSIC", "PASS", "De muziekbron is als instrumentaal gecontroleerd.");
}

export function commercialOverlapQc(input: {
  overlapCount?: number | null;
  repeatedDialogueCount?: number | null;
  commercialRecognized?: boolean | null;
}): AudioQcFinding {
  if (input.overlapCount == null || input.repeatedDialogueCount == null) {
    return finding("COMMERCIAL_VOICE_OVERLAP", "NEEDS_REVIEW", "Overlap en herhaalde dialoog zijn niet per tijdvak gemeten.");
  }
  if (input.overlapCount > 0 || input.repeatedDialogueCount > 0) {
    return finding(
      "COMMERCIAL_VOICE_OVERLAP",
      "FAIL",
      `Tijdens Emma zijn ${input.overlapCount} overlapmomenten en ${input.repeatedDialogueCount} herhaalde dialogen gemeten.`,
    );
  }
  if (input.commercialRecognized === false) {
    return finding("COMMERCIAL_VOICE_OVERLAP", "FAIL", "De commercial is niet herkend.");
  }
  return finding("COMMERCIAL_VOICE_OVERLAP", "PASS", "Tijdens Emma is geen andere personagedialoog gemeten.");
}

export function audioQcBlocksAutomaticPass(findings: AudioQcFinding[]): boolean {
  return findings.some((item) => item.verdict !== "PASS");
}
