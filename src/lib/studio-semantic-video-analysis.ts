/**
 * Semantic video analysis planning.
 * Metadata or a few unrepresentative frames are not a content analysis.
 */

import { capabilityHc, getStudioCapability } from "@/lib/studio-universal-capability-registry";

export type SemanticVideoEvidence = {
  durationSeconds: number | null;
  sampledTimestamps: number[];
  framesAnalyzed: number;
  transcriptPresent: boolean;
  story: string | null;
  characters: string[];
  objects: string[];
  scenes: string[];
  camera: string | null;
  style: string | null;
  actions: string[];
  speech: string | null;
  audio: string | null;
  subtitles: string | null;
  brand: string | null;
  continuity: string | null;
};

export function representativeSampleTimestamps(durationSeconds: number | null, shotStarts: number[] = []): number[] {
  const duration = durationSeconds != null && durationSeconds > 0 ? durationSeconds : 0;
  const stamps = new Set<number>();
  if (duration > 0) {
    stamps.add(0);
    stamps.add(Math.max(0, duration / 2));
    stamps.add(Math.max(0, duration - 0.12));
    const steps = Math.min(8, Math.max(3, Math.ceil(duration / 5)));
    for (let i = 1; i < steps; i += 1) stamps.add((duration * i) / steps);
  }
  for (const start of shotStarts) {
    if (Number.isFinite(start) && start >= 0) stamps.add(start);
  }
  return [...stamps].sort((a, b) => a - b).slice(0, 12);
}

export function semanticAnalysisIsProven(evidence: SemanticVideoEvidence | null | undefined): boolean {
  if (!evidence) return false;
  if (evidence.framesAnalyzed < 3) return false;
  if (evidence.sampledTimestamps.length < 3) return false;
  return Boolean(evidence.story || evidence.characters.length || evidence.scenes.length || evidence.speech);
}

export function planSemanticVideoAnalysis(input: {
  hasOwnedVideo: boolean;
  confirmed?: boolean;
}): {
  capabilityId: "semantic_video_analysis";
  hc: number | null;
  requiresApproval: true;
  paidStarted: false;
  missing: string[];
  replyNl: string;
} {
  const capability = getStudioCapability("semantic_video_analysis");
  const hc = capability ? capabilityHc(capability) : null;
  const missing = input.hasOwnedVideo ? [] : ["video"];
  if (missing.length) {
    return {
      capabilityId: "semantic_video_analysis",
      hc,
      requiresApproval: true,
      paidStarted: false,
      missing,
      replyNl: "Upload eerst de video die je bezit of waarvoor je toestemming hebt. Daarna toon ik de kosten van de inhoudelijke analyse.",
    };
  }
  const cost = hc == null ? "De prijs is nog niet beschikbaar, dus er start niets." : `De inhoudelijke analyse kost ${hc} HC.`;
  return {
    capabilityId: "semantic_video_analysis",
    hc,
    requiresApproval: true,
    paidStarted: false,
    missing,
    replyNl: input.confirmed
      ? `${cost} Goedkeuring is ontvangen. De analyse gebruikt representatieve frames over de hele video, geen losse metadata.`
      : `${cost} Lokale technische analyse blijft 0 HC. Inhoudelijke AI-analyse start pas na jouw akkoord. Er is nog niets afgeschreven.`,
  };
}

export function semanticVideoAnalysisReply(evidence: SemanticVideoEvidence): string {
  if (!semanticAnalysisIsProven(evidence)) {
    return "Er is nog geen inhoudelijke videoanalyse. Metadata of enkele frames zijn daarvoor niet genoeg. Er is niets als verhaalanalyse gepresenteerd.";
  }
  const parts = [
    evidence.story ? `Verhaal: ${evidence.story}` : null,
    evidence.characters.length ? `Personages: ${evidence.characters.join(", ")}` : null,
    evidence.objects.length ? `Objecten: ${evidence.objects.join(", ")}` : null,
    evidence.scenes.length ? `Scènes: ${evidence.scenes.join(" · ")}` : null,
    evidence.camera ? `Camera: ${evidence.camera}` : null,
    evidence.style ? `Stijl: ${evidence.style}` : null,
    evidence.actions.length ? `Handelingen: ${evidence.actions.join(", ")}` : null,
    evidence.speech ? `Spraak: ${evidence.speech}` : evidence.transcriptPresent ? "Er is spraak gemeten." : "Geen spraaktranscript beschikbaar.",
    evidence.audio ? `Audio: ${evidence.audio}` : null,
    evidence.subtitles ? `Ondertiteling: ${evidence.subtitles}` : null,
    evidence.brand ? `Merk: ${evidence.brand}` : null,
    evidence.continuity ? `Continuïteit: ${evidence.continuity}` : null,
    `Geanalyseerde momenten: ${evidence.sampledTimestamps.map((stamp) => stamp.toFixed(1)).join("s, ")}s.`,
  ].filter(Boolean);
  return parts.join(" ");
}

export { requestsSemanticVideoAnalysis } from "@/lib/studio-chat-media";
