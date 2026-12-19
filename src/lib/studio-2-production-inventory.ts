/**
 * One status per production rule.
 * A selected rule is not an execution. Execution is recorded only after a local run.
 */

import type { CustomerIntent } from "@/lib/studio-2-customer-intent";
import {
  PRODUCTION_TECHNIQUES,
  selectProductionTechniques,
  BLOCKED_TECHNIQUE_REASONS,
  techniqueIsBlocked,
  type ProductionTechnique,
} from "@/lib/studio-2-production-knowledge";

export type RuleClass = "A" | "B" | "C" | "D" | "E";

const CLASS_BY_ID: Record<string, RuleClass> = {
  "photoreal-portrait": "A",
  "stylized-3d": "A",
  "product-photography": "A",
  "commercial-lighting": "B",
  "identity-lock": "A",
  "multi-reference-edit": "E",
  "mouth-visible-for-speech": "A",
  "closed-mouth-not-universal": "A",
  "separate-accessories": "A",
  "natural-body": "A",
  "blink-and-gaze": "A",
  "walk-needs-two-frames": "A",
  dance: "A",
  "one-face-lipsync": "A",
  "multi-face-lipsync": "E",
  "sync3-still-stylized": "E",
  "sonic-instead-of-motion": "E",
  "vidu-q3-1080-after-review": "A",
  "vidu-q2-720-customer-body": "E",
  reference2video: "E",
  "close-up": "A",
  "reaction-shot": "A",
  "over-shoulder": "E",
  "j-cut": "A",
  "l-cut": "A",
  "shared-silent-plate": "A",
  "group-ending": "A",
  "safe-text-zone": "A",
  "timeline-text": "A",
  "end-card": "A",
  "voice-reuse": "A",
  "voice-clone-catalog": "C",
  "music-duck": "A",
  "episode-reuse": "A",
  "replace-one-scene": "B",
  "local-assembly": "A",
  "platform-aspect": "A",
};

const CLAUSES: Record<string, string> = {
  "photoreal-portrait": "Keep a photographic face when the request is photographic.",
  "stylized-3d": "Use one stylized look for a cartoon character.",
  "product-photography": "Show the product itself. Add text afterwards.",
  "commercial-lighting": "Keep the location's own light. Do not replace it with a grey studio.",
  "identity-lock": "Lock face, body, hair and clothes to the selected references.",
  "mouth-visible-for-speech": "The speaking mouth and chin stay visible.",
  "closed-mouth-not-universal": "A closed mouth is not a speaking shot.",
  "separate-accessories": "A hat stays on the character who wears it.",
  "natural-body": "Do not slim or restyle the body.",
  "blink-and-gaze": "Blink and look at the other person.",
  "walk-needs-two-frames": "A walk needs a start frame and an end frame.",
  dance: "Dance only when the request asks for dance.",
  "one-face-lipsync": "Lip-sync one visible speaking face.",
  "vidu-q3-1080-after-review": "Motion uses viduq3-turbo at 1080p with provider audio off.",
  "close-up": "Use a close-up for the speaker.",
  "reaction-shot": "Cut to a listener who is not lip-synced.",
  "j-cut": "Let the next line start just before the picture cut.",
  "l-cut": "Let the line finish over the next picture.",
  "shared-silent-plate": "A shared shot has no lip-sync.",
  "group-ending": "End together in the same place, without lip-sync.",
  "safe-text-zone": "Keep text out of faces and out of the generated picture.",
  "timeline-text": "Put subtitles, logo and credits on the timeline.",
  "end-card": "End on the end card. Hide the corner credit there.",
  "voice-reuse": "Use the character's existing voice. Do not pick a different one.",
  "music-duck": "Lower the music under speech. Keep the music file separate.",
  "episode-reuse": "Reuse the previous characters, clothes, voices and place.",
  "replace-one-scene": "Replace only the named scene. Keep the other scenes.",
  "local-assembly": "Assemble existing pictures locally. Do not regenerate them.",
  "platform-aspect": "Keep the requested frame.",
};

export type ProductionRuleRecord = {
  id: string;
  name: string;
  purpose: string;
  origin: string;
  forms: string[];
  className: RuleClass;
  liveProven: boolean;
  chat: boolean;
  scenario: boolean;
  storyboard: boolean;
  payload: boolean;
  executionReady: boolean;
  qualityCheck: boolean;
  blockedReason: string | null;
  repair: string | null;
};

function purposeOf(technique: ProductionTechnique): string {
  return CLAUSES[technique.id] ?? "Blocked for this customer route.";
}

export function inventoryProductionRules(): {
  rules: ProductionRuleRecord[];
  found: number;
  fullyConnected: number;
  partiallyConnected: number;
  blocked: number;
  liveProven: number;
} {
  const rules = PRODUCTION_TECHNIQUES.map((technique) => {
    const className = CLASS_BY_ID[technique.id] ?? "D";
    const blocked = techniqueIsBlocked(technique);
    const executionReady = className === "A" || className === "B";
    return {
      id: technique.id,
      name: technique.id,
      purpose: purposeOf(technique),
      origin: technique.status === "proven" ? "comedy-production" : "studio-research",
      forms: ["customer-video"],
      className,
      liveProven: technique.status === "proven",
      chat: !blocked && className !== "D",
      scenario: !blocked && className !== "D",
      storyboard: executionReady,
      payload: executionReady || className === "C",
      executionReady,
      qualityCheck: executionReady,
      blockedReason: blocked ? (BLOCKED_TECHNIQUE_REASONS[technique.id] ?? "Bewust geblokkeerd tot de techniek voor klanten bewezen is.") : null,
      repair: className === "C" ? "Clone only after separate consent and a confirmed price. No clone is sent in this phase." : className === "E" ? "Keep blocked until the technique is proven for customers." : null,
    };
  });
  return {
    rules,
    found: rules.length,
    fullyConnected: rules.filter((rule) => rule.className === "A" || rule.className === "B").length,
    partiallyConnected: rules.filter((rule) => rule.className === "C" || rule.className === "D").length,
    blocked: rules.filter((rule) => rule.className === "E").length,
    liveProven: rules.filter((rule) => rule.liveProven).length,
  };
}

export function providerClauses(ruleIds: string[]): string {
  return ruleIds.map((id) => CLAUSES[id]).filter(Boolean).join(" ");
}

/** Rules a finished local run may mark as executed. Selection alone does not count. */
export function rulesReadyToExecute(intent: CustomerIntent): string[] {
  return selectProductionTechniques(intent)
    .map((technique) => technique.id)
    .filter((id) => CLASS_BY_ID[id] === "A" || CLASS_BY_ID[id] === "B");
}
