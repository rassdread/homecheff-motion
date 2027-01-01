/**
 * Turns a customer proposal into a local production plan.
 * The plan is not an execution and it does not reserve HC.
 */

import { createHash } from "node:crypto";
import type { DirectionShot } from "@/lib/studio-2-customer-direction";
import type { CustomerProposal } from "@/lib/studio-2-customer-proposal";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import type { EpisodePreparation } from "@/lib/studio-2-episode-plan";
import { rulesReadyToExecute } from "@/lib/studio-2-production-inventory";

export type PlannedShot = {
  id: string;
  seconds: number;
  characters: string[];
  speaker: string | null;
  listener: string | null;
  speech: string | null;
  location: string;
  camera: string;
  sources: string[];
  motion: "reuse" | "new";
  lipsync: "none" | "one-face" | "offscreen";
  reuse: string[];
  generate: string[];
  providerActions: string[];
  providerCost: "unpriced" | "local" | "reuse";
  customerPrice: "catalog" | "missing" | "local" | "reuse";
  origin: "existing-still" | "new-generation" | "local-assembly";
};

export type SanitizedPayload = {
  provider: string;
  endpoint: string;
  model: string;
  resolution: string;
  seconds: number;
  audio: boolean;
  faces: number;
  shotId: string;
  action: string;
  sent: false;
  simulated: true;
};

export type CustomerRunPlan = {
  kind: "simulation" | "partial" | "proposal";
  summary: string;
  shots: PlannedShot[];
  payloads: SanitizedPayload[];
  reused: string[];
  generations: string[];
  questions: string[];
  commercialBlocked: boolean;
  blockReason: string;
  simulationReady: boolean;
  executable: false;
  providerCalls: 0;
  hcReserved: 0;
  hcConsumed: 0;
  estimatedProviderUsd: 0;
  missingCustomerPrice: boolean;
  quoteHash: string;
  willApply: string[];
  executed: false;
  musicVolume: number;
  partial: { speaker: string | null; prepare: string[]; local: string[]; keep: string[] } | null;
};

const CAST = ["CHEFF", "Rasta", "Sergio"];

function hashPlan(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
}

function musicVolumeFrom(text: string): number {
  const named = text.match(/muziekvolume:\s*([0-9]+(?:\.[0-9]+)?)/i);
  if (named) return Math.min(1, Math.max(0, Number(named[1])));
  if (/(zachter|softer|quieter)/i.test(text) && /(muziek|music)/i.test(text)) return 0.22;
  return 0.35;
}

function speakerOf(text: string): string | null {
  const named = text.match(/laatste zin van\s+([A-Za-z]+)/i) ?? text.match(/last line of\s+([A-Za-z]+)/i);
  return named?.[1] ?? null;
}

function shotDetail(shot: DirectionShot, episode: EpisodePreparation): PlannedShot {
  const speech = shot.speech;
  const speaker = speech ? episode.script.find((line) => line.text === speech)?.speaker ?? null : null;
  const speaking = shot.lipsync === "one-face";
  const listener = speaker === "CHEFF" ? "Rasta" : speaker === "Rasta" ? "CHEFF" : speaker === "Sergio" ? "CHEFF" : shot.id === "reaction-rasta" ? "CHEFF" : null;
  const characters = shot.id === "end-card" ? [] : shot.id.startsWith("close") || shot.id.startsWith("reaction")
    ? [speaker ?? (shot.id.includes("rasta") ? "Rasta" : shot.id.includes("cheff") ? "CHEFF" : "Sergio")]
    : CAST;
  const still = shot.id === "end-card" ? "end-card" : shot.id.includes("cheff") ? "cheff-portrait" : shot.id.includes("rasta") ? "rasta-portrait" : shot.id.includes("sergio") ? "sergio-portrait" : "garden-plate";
  return {
    id: shot.id,
    seconds: shot.seconds,
    characters,
    speaker,
    listener,
    speech,
    location: shot.id === "end-card" ? "eindkaart" : "tuin",
    camera: shot.camera,
    sources: [still, ...(speaking ? ["existing-voice-profile"] : []), "reggae"],
    motion: speaking ? "new" : "reuse",
    lipsync: shot.lipsync,
    reuse: speaking ? [still, "existing-voice-profile", "reggae", "clothes", "garden"] : [still, "reggae"],
    generate: speaking ? ["motion", "lipsync", "speech"] : [],
    providerActions: speaking ? ["vidu img2video", "vidu lip-sync", "elevenlabs existing voice"] : [],
    providerCost: speaking ? "unpriced" : "reuse",
    customerPrice: speaking ? "missing" : "reuse",
    origin: speaking ? "new-generation" : "existing-still",
  };
}

function episodeShots(episode: EpisodePreparation): PlannedShot[] {
  return episode.shots.map((shot) => shotDetail(shot, episode));
}

export function planCustomerRun(input: { proposal: CustomerProposal; messages: string[] }): CustomerRunPlan {
  const text = input.messages.join("\n");
  const intent = readCustomerIntent(text);
  const episode = input.proposal.episode;
  const musicVolume = intent.parts.includes("remove_music") ? 0 : musicVolumeFrom(text);
  const speaker = speakerOf(text);
  const basic = input.proposal.basicAction;
  const directMotion = input.proposal.singleScene && input.proposal.method === "img2video" &&
    input.proposal.costs.some(({ action }) => action === "motion_render_5s_1080p_turbo");
  const partial = intent.workflow === "edit_video" && (speaker != null || intent.parts.includes("music_level") || intent.parts.includes("replace_scene"));
  const shots = episode ? episodeShots(episode) : input.proposal.shots.map((shot, index) => ({
    id: shot.id || `scene-${index + 1}`,
    seconds: shot.seconds,
    characters: [],
    speaker: shot.speech ? "speaker" : null,
    listener: null,
    speech: shot.speech,
    location: intent.parts.includes("location") ? "requested-location" : "unspecified",
    camera: shot.camera,
    sources: shot.productImageId ? [shot.productImageId] : basic?.kind === "image_to_video" ? [basic.imageId] : [],
    motion: shot.reuse ? "reuse" as const : "new" as const,
    lipsync: shot.lipsync,
    reuse: shot.reuse ? ["existing-media"] : [],
    generate: shot.productImageId ? ["image_edit", "motion"] : directMotion ? ["motion"] : shot.id.startsWith("perfume-") ? ["picture", "motion"] : shot.lipsync === "one-face" ? ["motion", "lipsync"] : shot.reuse ? [] : ["picture"],
    providerActions: shot.lipsync === "one-face" ? ["vidu img2video", "vidu lip-sync"] : [],
    providerCost: shot.reuse ? "reuse" as const : "unpriced" as const,
    customerPrice: shot.reuse ? "reuse" as const : (shot.productImageId || directMotion || shot.id.startsWith("perfume-")) && input.proposal.totalKnown ? "catalog" as const : "missing" as const,
    origin: shot.reuse ? "existing-still" as const : "new-generation" as const,
  }));
  const payloads: SanitizedPayload[] = episode
    ? episode.payloads.map((item) => ({
        provider: item.provider,
        endpoint: item.endpoint,
        model: item.model,
        resolution: item.resolution,
        seconds: item.seconds,
        audio: item.audio,
        faces: item.faces,
        shotId: item.shotId ?? "",
        action: item.action ?? "motion",
        sent: false,
        simulated: true,
      }))
    : [];
  const missingPrice = shots.some((shot) => shot.customerPrice === "missing") || input.proposal.costs.some((cost) => cost.status === "unpriced");
  const questions = [...input.proposal.questions];
  const simulationReady = Boolean(episode) && questions.length === 0 && shots.length > 0 && shots.every((shot) => shot.motion === "reuse");
  const kept = partial && episode ? shots.filter((shot) => shot.speaker?.toLocaleLowerCase("nl") !== speaker?.toLocaleLowerCase("nl")).map((shot) => shot.id) : [];
  const storyboardRules = [
    ...(shots.some((shot) => shot.lipsync === "one-face") ? ["one-face-lipsync", "close-up", "mouth-visible-for-speech", "vidu-q3-1080-after-review"] : []),
    ...(shots.some((shot) => shot.id.startsWith("reaction")) ? ["reaction-shot"] : []),
    ...(shots.some((shot) => shot.id === "group-garden") ? ["group-ending", "shared-silent-plate"] : []),
    ...(shots.some((shot) => shot.id === "end-card") ? ["end-card", "timeline-text", "safe-text-zone"] : []),
    ...(episode ? ["episode-reuse", "voice-reuse", "music-duck"] : []),
  ];
  const willApply = [...new Set([...rulesReadyToExecute(intent), ...storyboardRules])].filter((id) => rulesReadyToExecute(intent).includes(id) || storyboardRules.includes(id));
  const body = {
    kind: partial ? "partial" : episode ? "simulation" : "proposal",
    workflow: input.proposal.workflow,
    shots: shots.map((shot) => shot.id),
    ...(input.proposal.shots.some(s => s.productImageId) ? { products: input.proposal.shots } : {}),
    speech: shots.map((shot) => shot.speech),
    musicVolume,
    speaker,
    ...(input.proposal.deliverable === "music" || input.proposal.singleScene ? { basic } : {}),
    costs: input.proposal.costs.map(({ action, hc }) => ({ action, hc })),
  };
  const audioGenerations = !episode && (intent.deliverable === "music" || intent.perfumeCommercial || intent.keepExistingPicture)
    ? input.proposal.costs.filter((cost) => cost.action === "voice_generation" || cost.action === "music_generation").map((cost) => cost.action)
    : [];
  return {
    kind: partial && episode ? "partial" : episode ? "simulation" : "proposal",
    summary: episode?.title ?? input.proposal.summary,
    shots,
    payloads,
    reused: episode?.reused ?? (intent.keepExistingPicture && intent.workflow === "edit_video" ? ["existing-picture"] : []),
    generations: [...shots.flatMap((shot) => shot.generate), ...audioGenerations],
    questions,
    commercialBlocked: missingPrice || !input.proposal.totalKnown || !input.proposal.confirmable,
    blockReason: !input.proposal.confirmable ? input.proposal.questions[0] ?? "" : missingPrice ? "Nieuwe beweging, lipsync of spraak heeft geen goedgekeurde klantprijs." : "",
    simulationReady,
    executable: false,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
    estimatedProviderUsd: 0,
    missingCustomerPrice: missingPrice,
    quoteHash: hashPlan(body),
    willApply,
    executed: false,
    musicVolume,
    partial: partial ? { speaker, prepare: speaker ? ["speech", "lipsync"] : [], local: intent.parts.includes("music_level") || musicVolume < 0.35 ? ["music"] : [], keep: kept } : null,
  };
}

export function sameQuote(left: string, right: string): boolean {
  return left.length > 0 && left === right;
}

/** A later instruction against an existing episode. Other shots stay. */
export function planPartialAgainst(episode: EpisodePreparation, instruction: string): CustomerRunPlan {
  const intent = readCustomerIntent(instruction);
  const speaker = speakerOf(instruction);
  const musicVolume = musicVolumeFrom(instruction);
  const shots = episodeShots(episode);
  const keep = shots.filter((shot) => shot.speaker?.toLocaleLowerCase("nl") !== speaker?.toLocaleLowerCase("nl")).map((shot) => shot.id);
  const prepare = shots.filter((shot) => speaker != null && shot.speaker?.toLocaleLowerCase("nl") === speaker.toLocaleLowerCase("nl"));
  return {
    kind: "partial",
    summary: instruction.trim(),
    shots,
    payloads: prepare.flatMap((shot) => [
      { provider: "elevenlabs", endpoint: "POST /v1/text-to-speech", model: "existing-voice", resolution: "audio", seconds: shot.seconds, audio: true, faces: 0, shotId: shot.id, action: "speech", sent: false as const, simulated: true as const },
      { provider: "vidu", endpoint: "POST /ent/v2/lip-sync", model: "lip-sync", resolution: "1080p", seconds: shot.seconds, audio: false, faces: 1, shotId: shot.id, action: "lipsync", sent: false as const, simulated: true as const },
    ]),
    reused: keep,
    generations: prepare.flatMap(() => ["speech", "lipsync"]),
    questions: speaker ? [] : ["Welke zin verandert?"],
    commercialBlocked: true,
    blockReason: "Nieuwe spraak en lipsync hebben geen goedgekeurde klantprijs.",
    simulationReady: false,
    executable: false,
    providerCalls: 0,
    hcReserved: 0,
    hcConsumed: 0,
    estimatedProviderUsd: 0,
    missingCustomerPrice: true,
    quoteHash: hashPlan({ kind: "partial", speaker, musicVolume, keep, speech: prepare.map((shot) => shot.speech) }),
    willApply: rulesReadyToExecute(intent),
    executed: false,
    musicVolume,
    partial: { speaker, prepare: prepare.flatMap(() => ["speech", "lipsync"]), local: ["music"], keep },
  };
}
