/**
 * Production rules the customer planner can select.
 * Rejected techniques stay in the catalog and are not chosen again
 * for the situation that failed.
 */

import type { CustomerIntent } from "@/lib/studio-2-customer-intent";

export type TechniqueStatus =
  | "proven"
  | "disconnected"
  | "experimental"
  | "unproven"
  | "commercially_blocked"
  | "rejected_for_situation";

export type ProductionTechnique = {
  id: string;
  status: TechniqueStatus;
  applies: (intent: CustomerIntent) => boolean;
};

export const PRODUCTION_TECHNIQUES: ProductionTechnique[] = [
  { id: "photoreal-portrait", status: "proven", applies: (intent) => intent.parts.includes("professional") || intent.workflow === "new_image" },
  { id: "stylized-3d", status: "proven", applies: (intent) => intent.parts.includes("cartoon") },
  { id: "product-photography", status: "proven", applies: (intent) => intent.parts.includes("product") || intent.workflow === "new_image" },
  { id: "commercial-lighting", status: "disconnected", applies: (intent) => intent.parts.includes("ad") || intent.parts.includes("luxury") },
  { id: "identity-lock", status: "proven", applies: (intent) => intent.parts.includes("characters") || intent.workflow === "new_character" },
  { id: "multi-reference-edit", status: "commercially_blocked", applies: (intent) => intent.workflow === "new_character" || intent.parts.includes("image_then_speak") || intent.parts.includes("characters") },
  { id: "mouth-visible-for-speech", status: "proven", applies: (intent) => intent.parts.includes("speak") || intent.parts.includes("dialogue") || intent.parts.includes("image_then_speak") },
  { id: "closed-mouth-not-universal", status: "proven", applies: (intent) => intent.parts.includes("speak") },
  { id: "separate-accessories", status: "proven", applies: (intent) => intent.parts.includes("characters") && (intent.parts.includes("dialogue") || intent.parts.includes("walk")) },
  { id: "natural-body", status: "proven", applies: (intent) => intent.workflow === "new_video" || intent.parts.includes("characters") || intent.parts.includes("episode_reuse") },
  { id: "blink-and-gaze", status: "proven", applies: (intent) => intent.parts.includes("speak") || intent.parts.includes("dialogue") },
  { id: "walk-needs-two-frames", status: "proven", applies: (intent) => intent.parts.includes("walk") },
  { id: "dance", status: "proven", applies: (intent) => intent.parts.includes("dance") },
  { id: "one-face-lipsync", status: "proven", applies: (intent) => intent.parts.includes("speak") || intent.parts.includes("dialogue") || intent.parts.includes("reveal") },
  { id: "multi-face-lipsync", status: "unproven", applies: () => false },
  { id: "sync3-still-stylized", status: "rejected_for_situation", applies: () => false },
  { id: "sonic-instead-of-motion", status: "rejected_for_situation", applies: () => false },
  { id: "vidu-q3-1080-after-review", status: "proven", applies: (intent) => intent.parts.includes("speak") || intent.parts.includes("walk") || intent.workflow === "new_video" },
  { id: "vidu-q2-720-customer-body", status: "disconnected", applies: () => false },
  { id: "reference2video", status: "experimental", applies: () => false },
  { id: "close-up", status: "proven", applies: (intent) => intent.parts.includes("dialogue") || intent.parts.includes("speak") || intent.parts.includes("reveal") },
  { id: "reaction-shot", status: "proven", applies: (intent) => intent.parts.includes("dialogue") || intent.parts.includes("episode_reuse") },
  { id: "over-shoulder", status: "unproven", applies: (intent) => intent.parts.includes("reveal") },
  { id: "j-cut", status: "proven", applies: (intent) => intent.parts.includes("dialogue") || intent.parts.includes("reveal") || intent.parts.includes("speak") },
  { id: "l-cut", status: "proven", applies: (intent) => intent.parts.includes("dialogue") || intent.parts.includes("episode_reuse") || intent.parts.includes("speak") },
  { id: "shared-silent-plate", status: "proven", applies: (intent) => intent.parts.includes("dialogue") || (intent.parts.includes("characters") && intent.workflow === "new_video") },
  { id: "group-ending", status: "proven", applies: (intent) => intent.parts.includes("dialogue") || intent.parts.includes("group_end") || intent.parts.includes("episode_reuse") },
  { id: "safe-text-zone", status: "proven", applies: (intent) => intent.parts.includes("subtitles") || intent.parts.includes("onscreen_text") || intent.parts.includes("logo") },
  { id: "timeline-text", status: "proven", applies: (intent) => intent.parts.includes("subtitles") || intent.parts.includes("logo") || intent.parts.includes("onscreen_text") },
  { id: "end-card", status: "proven", applies: (intent) => intent.parts.includes("ad") || intent.parts.includes("episode_reuse") || intent.parts.includes("logo") || intent.parts.includes("website") || intent.parts.includes("group_end") },
  { id: "voice-reuse", status: "proven", applies: (intent) => intent.parts.includes("voice") || intent.parts.includes("voice_over") || intent.parts.includes("episode_reuse") },
  { id: "voice-clone-catalog", status: "disconnected", applies: (intent) => /\b(kloon|clone)\b/i.test(intent.requestText) },
  { id: "music-duck", status: "proven", applies: (intent) => intent.parts.includes("music") || intent.parts.includes("music_level") || intent.parts.includes("speak") || intent.parts.includes("episode_reuse") },
  { id: "episode-reuse", status: "proven", applies: (intent) => intent.parts.includes("episode_reuse") },
  { id: "replace-one-scene", status: "disconnected", applies: (intent) => intent.parts.includes("replace_scene") },
  { id: "local-assembly", status: "proven", applies: (intent) => intent.workflow === "combine_media" || intent.workflow === "language_version" || intent.workflow === "edit_video" },
  { id: "platform-aspect", status: "proven", applies: (intent) => intent.aspect != null },
];

export function techniqueIsBlocked(technique: ProductionTechnique): boolean {
  return technique.id in BLOCKED_TECHNIQUE_REASONS
    || technique.status === "commercially_blocked"
    || technique.status === "unproven"
    || technique.status === "rejected_for_situation"
    || technique.status === "experimental";
}

export function selectProductionTechniques(intent: CustomerIntent): ProductionTechnique[] {
  return PRODUCTION_TECHNIQUES.filter((technique) => technique.applies(intent) && !techniqueIsBlocked(technique));
}

/** Rules that stay out of the customer route on purpose. Dance is connected because the approved film used it. */
export const BLOCKED_TECHNIQUE_REASONS: Record<string, string> = {
  "multi-reference-edit": "Commercieel geblokkeerd tot meerdere referenties in de klantroute bewezen zijn.",
  "multi-face-lipsync": "Eén zichtbaar sprekend gezicht per lipsync.",
  "sync3-still-stylized": "Afgekeurd voor deze stijl.",
  "sonic-instead-of-motion": "Afgekeurd: een stille mond is geen beweging.",
  "reference2video": "Experimenteel en niet commercieel.",
  "over-shoulder": "Nog niet bewezen.",
  "vidu-q2-720-customer-body": "Lagere kwaliteit, geen terugval.",
};

export function productionKnowledgeCounts(): { found: number; connected: number; blocked: number } {
  const connected = PRODUCTION_TECHNIQUES.filter((technique) => technique.status === "proven" || technique.status === "disconnected").length;
  const blocked = PRODUCTION_TECHNIQUES.filter((technique) => techniqueIsBlocked(technique)).length;
  return { found: PRODUCTION_TECHNIQUES.length, connected, blocked };
}

/**
 * What a customer request actually reaches.
 * A listed technique is not a provider prompt, and a dry-run is not an execution.
 */
const PROVIDER_PROMPT_RULES = new Set([
  "vidu-q3-1080-after-review",
  "one-face-lipsync",
  "close-up",
  "reaction-shot",
  "j-cut",
  "l-cut",
  "dance",
  "walk-needs-two-frames",
  "identity-lock",
  "natural-body",
  "shared-silent-plate",
  "group-ending",
  "mouth-visible-for-speech",
  "blink-and-gaze",
  "commercial-lighting",
  "replace-one-scene",
  "photoreal-portrait",
  "stylized-3d",
  "product-photography",
  "closed-mouth-not-universal",
  "separate-accessories",
  "safe-text-zone",
  "timeline-text",
  "end-card",
  "voice-reuse",
  "music-duck",
  "episode-reuse",
  "local-assembly",
  "platform-aspect",
]);

const QUALITY_RULES = new Set([
  "identity-lock",
  "natural-body",
  "separate-accessories",
  "one-face-lipsync",
  "mouth-visible-for-speech",
  "closed-mouth-not-universal",
  "safe-text-zone",
  "end-card",
  "group-ending",
  "reaction-shot",
  "music-duck",
]);

export type ProductionRuleAudit = {
  id: string;
  status: TechniqueStatus;
  chat: boolean;
  plan: boolean;
  prompt: boolean;
  execution: boolean;
  qualityCheck: boolean;
};

export function auditProductionRules(intent: CustomerIntent, executed?: ReadonlySet<string>): ProductionRuleAudit[] {
  return PRODUCTION_TECHNIQUES.map((technique) => {
    const selected = technique.applies(intent) && !techniqueIsBlocked(technique);
    const promptReady = selected && (technique.id === "one-face-lipsync" || technique.id === "mouth-visible-for-speech") && !techniqueIsBlocked(technique);
    return {
      id: technique.id,
      status: technique.status,
      chat: selected,
      plan: selected,
      prompt: promptReady,
      execution: Boolean(executed?.has(technique.id)) && selected && !techniqueIsBlocked(technique),
      qualityCheck: Boolean(executed?.has(technique.id)) && selected && QUALITY_RULES.has(technique.id),
    };
  });
}
