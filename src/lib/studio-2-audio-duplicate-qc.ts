/**
 * Pre-render and post-render checks for duplicate or contaminated audio.
 * Whisper is not used as the only proof. Directed overlap stays allowed.
 */

import {
  assetContainsSpeech,
  canUseAsEffectsStem,
  canUseAsMusicStem,
  registerMixSources,
  type AudioAssetRecord,
  type MixPlan,
} from "@/lib/studio-2-audio-registry";

export type QcVerdict = "PASS" | "FAIL" | "UNCERTAIN" | "REVIEW_REQUIRED";

export type PlannedLine = {
  id: string;
  speakerId: string;
  start: number;
  end: number;
  variantId: string;
};

export type DirectedOverlap = {
  lineIds: string[];
  reason: "choir" | "group-reaction" | "simultaneous-reply";
};

export type DuplicateQcResult = {
  verdict: QcVerdict;
  reasons: string[];
  duplicateLines: string[];
  unexpectedSpeech: string[];
};

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

export function preRenderDuplicateCheck(input: {
  plan: MixPlan;
  plannedLines: PlannedLine[];
  directedOverlaps?: DirectedOverlap[];
}): DuplicateQcResult {
  const reasons: string[] = [];
  const duplicateLines: string[] = [];
  const source = registerMixSources(input.plan);
  reasons.push(...source.reasons);

  const checksums = new Map<string, string[]>();
  const active = [...input.plan.dialogue, ...input.plan.music, ...input.plan.ambience, ...input.plan.effects, ...input.plan.masters];
  for (const asset of active) {
    const list = checksums.get(asset.checksum) ?? [];
    list.push(asset.audioId);
    checksums.set(asset.checksum, list);
  }
  for (const [checksum, ids] of checksums) {
    if (checksum && ids.length > 1) reasons.push(`duplicate-checksum:${ids.join(",")}`);
  }

  const lineOwners = new Map<string, string[]>();
  for (const asset of input.plan.dialogue) {
    for (const lineId of asset.spokenLineIds) {
      const owners = lineOwners.get(lineId) ?? [];
      owners.push(asset.audioId);
      lineOwners.set(lineId, owners);
    }
  }
  for (const asset of [...input.plan.effects, ...input.plan.music, ...input.plan.ambience, ...input.plan.masters]) {
    if (assetContainsSpeech(asset) && (asset.kind === "SOUND_EFFECTS" || asset.kind === "MUSIC" || asset.kind === "AMBIENCE")) {
      reasons.push(`speech-in-${asset.kind.toLowerCase()}:${asset.audioId}`);
    }
    for (const lineId of asset.spokenLineIds) {
      const owners = lineOwners.get(lineId) ?? [];
      owners.push(asset.audioId);
      lineOwners.set(lineId, owners);
    }
  }

  const allowed = new Set((input.directedOverlaps ?? []).flatMap((row) => row.lineIds));
  for (const [lineId, owners] of lineOwners) {
    if (owners.length > 1 && !allowed.has(lineId)) {
      duplicateLines.push(lineId);
      reasons.push(`duplicate-line:${lineId}`);
    }
  }

  const variants = new Map<string, Set<string>>();
  for (const line of input.plannedLines) {
    const set = variants.get(line.id) ?? new Set<string>();
    set.add(line.variantId);
    variants.set(line.id, set);
  }
  for (const asset of input.plan.dialogue) {
    for (const version of asset.sourceVersions) {
      const lineId = asset.spokenLineIds[0];
      if (!lineId) continue;
      const planned = input.plannedLines.find((line) => line.id === lineId);
      if (planned && version !== planned.variantId) {
        reasons.push(`old-and-new-variant:${lineId}`);
        duplicateLines.push(lineId);
      }
    }
  }

  if (input.plan.music.length > 1) reasons.push("duplicate-music");
  if (input.plan.effects.filter((asset) => asset.sourceFiles.some((file) => /water/i.test(file))).length > 1) {
    reasons.push("duplicate-water");
  }

  const timelines = unique(active.map((asset) => asset.timelineVersion).filter(Boolean));
  if (timelines.length > 1) reasons.push("mixed-timeline-versions");

  return {
    verdict: reasons.length === 0 ? "PASS" : "FAIL",
    reasons: unique(reasons),
    duplicateLines: unique(duplicateLines),
    unexpectedSpeech: [],
  };
}

export function postRenderDuplicateCheck(input: {
  plannedLines: PlannedLine[];
  detectedLineIds: string[];
  silenceWindows: Array<{ start: number; end: number }>;
  speechInSilence: boolean;
  delayedCopyDetected: boolean;
  extraSpeechDetected: boolean;
  directedOverlaps?: DirectedOverlap[];
  measurementReliable: boolean;
}): DuplicateQcResult {
  if (!input.measurementReliable) {
    return {
      verdict: "UNCERTAIN",
      reasons: ["measurement-unreliable"],
      duplicateLines: [],
      unexpectedSpeech: [],
    };
  }
  const reasons: string[] = [];
  const counts = new Map<string, number>();
  for (const id of input.detectedLineIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  const duplicateLines = [...counts.entries()].filter(([, count]) => count > 1).map(([id]) => id);
  if (duplicateLines.length) reasons.push("repeated-spoken-fragment");
  const planned = new Set(input.plannedLines.map((line) => line.id));
  const unexpectedSpeech = input.detectedLineIds.filter((id) => !planned.has(id));
  if (unexpectedSpeech.length) reasons.push("unexpected-dialogue");
  if (input.speechInSilence) reasons.push("speech-in-silence");
  if (input.delayedCopyDetected) reasons.push("delayed-voice-copy");
  if (input.extraSpeechDetected) reasons.push("extra-background-speech");
  const missing = input.plannedLines.filter((line) => !counts.has(line.id)).map((line) => line.id);
  if (missing.length) reasons.push(`missing-lines:${missing.join(",")}`);

  const allowed = new Set((input.directedOverlaps ?? []).flatMap((row) => row.lineIds));
  const unexplained = duplicateLines.filter((id) => !allowed.has(id));
  if (unexplained.length === 0 && duplicateLines.length > 0 && reasons.includes("repeated-spoken-fragment")) {
    return { verdict: "PASS", reasons: ["directed-overlap"], duplicateLines: [], unexpectedSpeech };
  }

  return {
    verdict: reasons.length === 0 ? "PASS" : "FAIL",
    reasons: unique(reasons),
    duplicateLines: unexplained,
    unexpectedSpeech,
  };
}

export function contaminatedTrackDetected(asset: AudioAssetRecord): boolean {
  if (asset.kind === "SOUND_EFFECTS") return !canUseAsEffectsStem(asset);
  if (asset.kind === "MUSIC") return !canUseAsMusicStem(asset);
  return false;
}
