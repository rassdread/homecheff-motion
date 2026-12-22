/**
 * Commercial and story roles stay separate.
 * A voice-over without a visible speaker never receives lipsync.
 * HomeCheff defaults apply only to the HomeCheff series profile.
 */

import { HOMECHEFF_BRAND_VOICE_ID, isCommercialSpeaker, isHomeCheffSeriesOwnerEmail } from "@/lib/studio-homecheff-brand-voice";
import { RASTA_CURRENT_VOICE_ID } from "@/lib/studio-character-voice-binding";

export const COMMERCIAL_ROLES = [
  "story",
  "character-dialogue",
  "narrator",
  "product-commercial",
  "marketplace-commercial",
  "studio-commercial",
  "end-pose",
  "end-card",
] as const;

export type CommercialRole = (typeof COMMERCIAL_ROLES)[number];

export type CommercialProfile = {
  profile: "homecheff-series" | "customer";
  commercialVoiceId: string | null;
  narratorVoiceId: string | null;
  productPromotion: boolean;
  marketplacePromotion: boolean;
  studioPromotion: boolean;
  maxCommercialSeconds: number;
  commercialText: string | null;
  productUrl: string | null;
  customEndCard: boolean;
  customLogo: boolean;
  customBrand: boolean;
  commercialLipsync: false;
  blackTextBackground: false;
};

export const HOMECHEFF_SERIES_COMMERCIAL_PROFILE: CommercialProfile = {
  profile: "homecheff-series",
  commercialVoiceId: HOMECHEFF_BRAND_VOICE_ID,
  narratorVoiceId: null,
  productPromotion: true,
  marketplacePromotion: true,
  studioPromotion: true,
  maxCommercialSeconds: 10,
  commercialText: null,
  productUrl: null,
  customEndCard: false,
  customLogo: false,
  customBrand: false,
  commercialLipsync: false,
  blackTextBackground: false,
};

export function customerCommercialProfile(input: {
  commercialVoiceId?: string | null;
  narratorVoiceId?: string | null;
  productPromotion?: boolean;
  marketplacePromotion?: boolean;
  studioPromotion?: boolean;
  maxCommercialSeconds?: number;
  commercialText?: string | null;
  productUrl?: string | null;
}): CommercialProfile {
  const requested = input.maxCommercialSeconds ?? 10;
  return {
    profile: "customer",
    commercialVoiceId: input.commercialVoiceId?.trim() || null,
    narratorVoiceId: input.narratorVoiceId?.trim() || null,
    productPromotion: input.productPromotion ?? false,
    marketplacePromotion: input.marketplacePromotion ?? false,
    studioPromotion: input.studioPromotion ?? false,
    maxCommercialSeconds: Math.min(30, Math.max(0, requested)),
    commercialText: input.commercialText?.trim() || null,
    productUrl: input.productUrl?.trim() || null,
    customEndCard: true,
    customLogo: true,
    customBrand: true,
    commercialLipsync: false,
    blackTextBackground: false,
  };
}

export function commercialProfileForOwner(ownerEmail: string | null | undefined): CommercialProfile {
  if (isHomeCheffSeriesOwnerEmail(ownerEmail)) return HOMECHEFF_SERIES_COMMERCIAL_PROFILE;
  return customerCommercialProfile({});
}

export function commercialLineRole(role: string | null | undefined): boolean {
  return role === "product-commercial" || role === "marketplace-commercial" || role === "studio-commercial" || role === "narrator";
}

export function voiceOverGetsLipsync(input: {
  role: string | null | undefined;
  speaker: string | null | undefined;
  offScreen: boolean;
  visibleSpeaker: boolean;
}): boolean {
  if (input.offScreen || !input.visibleSpeaker) return false;
  if (commercialLineRole(input.role) || isCommercialSpeaker(input.speaker)) return false;
  return true;
}

export function homecheffSeriesVoiceLock(input: {
  ownerEmail?: string | null;
  speaker?: string | null;
  role?: string | null;
  voiceId?: string | null;
}): { ok: boolean; reason: string | null } {
  if (!isHomeCheffSeriesOwnerEmail(input.ownerEmail)) {
    if (input.voiceId === HOMECHEFF_BRAND_VOICE_ID || input.voiceId === RASTA_CURRENT_VOICE_ID) {
      return { ok: false, reason: "HOMECHEFF_VOICE_NOT_FOR_CUSTOMER" };
    }
    return { ok: true, reason: null };
  }
  if (commercialLineRole(input.role) || isCommercialSpeaker(input.speaker)) {
    if (input.voiceId && input.voiceId !== HOMECHEFF_BRAND_VOICE_ID) {
      return { ok: false, reason: "COMMERCIAL_VOICE_MISMATCH" };
    }
  }
  if (input.speaker?.trim().toLocaleLowerCase("nl") === "rasta" && input.voiceId && input.voiceId !== RASTA_CURRENT_VOICE_ID) {
    return { ok: false, reason: "STALE_VOICE_REUSE" };
  }
  return { ok: true, reason: null };
}

export function commercialDurationAllowed(seconds: number, maxSeconds = 10): boolean {
  return Number.isFinite(seconds) && seconds >= 0 && seconds <= maxSeconds + 0.05;
}
