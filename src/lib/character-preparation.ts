/**
 * Preparation status over the existing character record.
 * No new table. A missing mouth file stays missing until a real asset is stored.
 */

import { STUDIO_NL_HC_ACTION_TARGETS } from "@/lib/studio-nl-b2c-catalog";
import type { StoredReference } from "@/lib/studio-2-character";

export type PreparationState =
  | "available"
  | "missing"
  | "pending"
  | "generated"
  | "awaiting_approval"
  | "approved"
  | "rejected"
  | "incompatible"
  | "archived";

export type PreparationPart = {
  id: "appearance" | "viewpoints" | "speech" | "voice" | "clothing";
  state: PreparationState;
  nl: string;
  en: string;
};

const VIEW_LABELS = [
  { id: "front", pattern: /front|voor/i },
  { id: "threeQuarterLeft", pattern: /three|driekwart.*links|3\/4 links/i },
  { id: "threeQuarterRight", pattern: /driekwart.*rechts|3\/4 rechts/i },
  { id: "profileLeft", pattern: /profiel links|left profile/i },
  { id: "profileRight", pattern: /profiel rechts|right profile/i },
  { id: "rear", pattern: /achter|rear|back view/i },
  { id: "fullBody", pattern: /volledige|full body|hele lichaam/i },
] as const;

export function viewpointCount(references: StoredReference[]): number {
  const labels = references.filter((ref) => ref.status === "active").map((ref) => ref.label);
  return VIEW_LABELS.filter((view) => labels.some((label) => view.pattern.test(label))).length;
}

export type StoredReferenceUse =
  | "original_identity"
  | "neutral_face"
  | "listening"
  | "speaking"
  | "emotion"
  | "viewpoint"
  | "other";

const EMOTION = /blij|verbaasd|serieus|lachend|verward|enthousiast|geïrriteerd|nadenkend|happy|surprised|serious|confused|thinking/i;

export function storedReferenceUse(label: string): StoredReferenceUse {
  if (/origineel|original|identiteit|identity/i.test(label)) return "original_identity";
  if (/luister|listen/i.test(label)) return "listening";
  if (/spreek|speak|praat/i.test(label)) return "speaking";
  if (/neutraal|neutral/i.test(label)) return "neutral_face";
  if (EMOTION.test(label)) return "emotion";
  if (VIEW_LABELS.some((view) => view.pattern.test(label))) return "viewpoint";
  return "other";
}

export function selectStoredReferences<T extends { label: string }>(input: {
  references: T[];
  uses: StoredReferenceUse[];
  limit: number;
}): { kept: T[]; omitted: number } {
  const matched = input.references.filter((reference) => input.uses.includes(storedReferenceUse(reference.label)));
  const limit = Math.max(0, input.limit);
  return { kept: matched.slice(0, limit), omitted: Math.max(0, matched.length - limit) };
}

export type CustomerPreparationLabel = {
  id: "not_prepared" | "motion" | "speech" | "extra" | "check" | "approved";
  nl: string;
  en: string;
};

/** Customer wording. A stored file is not approval, and a smile is not a proven block. */
export function customerPreparationLabel(input: {
  hasPortrait: boolean;
  speechRequested: boolean;
  approvedSpeechReference: boolean;
  needsReview: boolean;
}): CustomerPreparationLabel {
  if (!input.hasPortrait) {
    return { id: "not_prepared", nl: "Nog niet voorbereid", en: "Not prepared yet" };
  }
  if (input.needsReview) {
    return { id: "check", nl: "Controleer je personage", en: "Check your character" };
  }
  if (input.speechRequested && input.approvedSpeechReference) {
    return { id: "approved", nl: "Goedgekeurd voor deze toepassing", en: "Approved for this use" };
  }
  if (input.speechRequested) {
    return { id: "extra", nl: "Aanvullende voorbereiding nodig", en: "Extra preparation needed" };
  }
  if (input.approvedSpeechReference) {
    return { id: "speech", nl: "Geschikt voor spraak", en: "Suitable for speech" };
  }
  return { id: "motion", nl: "Geschikt voor beweging", en: "Suitable for motion" };
}

export function characterPreparation(input: {
  referenceImageUrl: string;
  voiceEnabled: boolean;
  voiceProfile: string;
  mouthClosedAssetUrl: string;
  mouthSmallAssetUrl: string;
  mouthMediumAssetUrl: string;
  mouthWideAssetUrl: string;
  references: StoredReference[];
  clothing: string;
}): { parts: PreparationPart[]; viewpoints: number; imageGenerationHc: number; imageEditPurchasable: false } {
  const portrait = input.referenceImageUrl.trim().length > 0;
  const views = viewpointCount(input.references);
  const mouths = [
    input.mouthClosedAssetUrl,
    input.mouthSmallAssetUrl,
    input.mouthMediumAssetUrl,
    input.mouthWideAssetUrl,
  ].filter((url) => url.trim()).length;
  const voice = input.voiceEnabled && input.voiceProfile.trim().length > 0;
  return {
    viewpoints: views,
    imageGenerationHc: STUDIO_NL_HC_ACTION_TARGETS.image_generation,
    imageEditPurchasable: false,
    parts: [
      {
        id: "appearance",
        state: portrait ? "available" : "missing",
        nl: portrait ? "Uiterlijk beschikbaar" : "Portret ontbreekt",
        en: portrait ? "Appearance available" : "Portrait is missing",
      },
      {
        id: "viewpoints",
        state: views > 0 ? "available" : "missing",
        nl: views > 0 ? `${views} aanzichten beschikbaar` : "Extra aanzichten ontbreken",
        en: views > 0 ? `${views} views available` : "Extra views are missing",
      },
      {
        id: "speech",
        state: mouths > 0 ? "awaiting_approval" : "missing",
        nl: mouths > 0 ? "Mondbeelden wachten op goedkeuring" : "Mondvoorbereiding vereist",
        en: mouths > 0 ? "Mouth images are waiting for approval" : "Mouth preparation required",
      },
      {
        id: "voice",
        state: voice ? "available" : "missing",
        nl: voice ? "Stem gekoppeld" : "Geen stem gekoppeld",
        en: voice ? "Voice linked" : "No voice linked",
      },
      {
        id: "clothing",
        state: input.clothing.trim() ? "available" : "missing",
        nl: input.clothing.trim() ? "Standaardkleding opgeslagen" : "Geen standaardkleding",
        en: input.clothing.trim() ? "Default clothing saved" : "No default clothing",
      },
    ],
  };
}
