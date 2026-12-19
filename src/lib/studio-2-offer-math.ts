/**
 * Cost labels and subscription capacity.
 * A missing price stays unknown. Nothing here changes a catalog or a checkout.
 */

import { documentedTtsUsd, MEASURED_CHARACTER_USD } from "@/lib/comedy-production-board";
import { q3Turbo1080Quote, viduLipsyncQuote } from "@/lib/comedy-cinematic-budget";
import { estimateShortLampEpisode, estimatedSpeechSeconds, prepareShortLampEpisode } from "@/lib/studio-2-lamp-episode";
import { overlappingTimeline } from "@/lib/studio-2-overlap";
import { STUDIO_NL_HC_ACTION_TARGETS, STUDIO_NL_TARGET_CATALOG } from "@/lib/studio-nl-b2c-catalog";
import { quoteMotion1080p } from "@/lib/studio-2-customer-prices";
import { OFFICIAL_SUBSCRIPTION_MONTHLY_EUR } from "@/lib/studio-subscription-prices";

export type CostStatus = "MEASURED" | "PROVIDER_REPORTED" | "CALCULATED" | "ESTIMATED" | "UNKNOWN";

export type CostLine = {
  id: string;
  label: string;
  usd: number | null;
  status: CostStatus;
  hc: number | null;
};

export function costLine(id: string, label: string, usd: number | null, status: CostStatus, hc: number | null = null): CostLine {
  return { id, label, usd: usd == null ? null : Math.round(usd * 10000) / 10000, status, hc };
}

export function sumKnown(lines: CostLine[]): { knownUsd: number; unknown: string[] } {
  const unknown = lines.filter((line) => line.status === "UNKNOWN" || line.usd == null).map((line) => line.label);
  const knownUsd = Math.round(lines.reduce((total, line) => total + (line.usd ?? 0), 0) * 10000) / 10000;
  return { knownUsd, unknown };
}

const CLOSE_SPEECH = "Zelf gekookt, gemaakt of gekweekt? Vind en verkoop het op HomeCheff. Ook zo'n video maken? HomeCheff Studio.";

export function spokenCloseQuote(): {
  characters: number;
  seconds: number;
  speechUsd: number;
  motionUsd: number;
  lipsyncUsd: number;
  posePlateUsd: number;
  textUsd: 0;
  usd: number;
} {
  const seconds = estimatedSpeechSeconds(CLOSE_SPEECH);
  const motionSeconds = Math.min(16, Math.max(1, Math.round(seconds)));
  const speechUsd = documentedTtsUsd([...CLOSE_SPEECH].length);
  const motionUsd = q3Turbo1080Quote(motionSeconds).usd;
  const lipsyncUsd = viduLipsyncQuote(motionSeconds).usd;
  const posePlateUsd = MEASURED_CHARACTER_USD.sergio;
  return {
    characters: [...CLOSE_SPEECH].length,
    seconds,
    speechUsd,
    motionUsd,
    lipsyncUsd,
    posePlateUsd,
    textUsd: 0,
    usd: Math.round((speechUsd + motionUsd + lipsyncUsd) * 10000) / 10000,
  };
}

export function lampBudgets(): {
  baseUsd: number;
  closeUsd: number;
  outfitPlateUsd: number;
  oneRepairUsd: number;
  twoRepairUsd: number;
  withCloseUsd: number;
  withOneRepairUsd: number;
  withTwoRepairsUsd: number;
  recurringWithoutNewCharacterUsd: number;
  recurringWithReusedCloseUsd: number;
  storage: null;
  musicRights: null;
  closeSeconds: number;
  durationSeconds: number;
  stackedDurationSeconds: number;
  presenterSeconds: number;
  replacedSeconds: number;
  comparedWithStackedUsd: number;
  fits35: boolean;
  tracks: Array<{ id: string; start: number; end: number }>;
  reuseSavingUsd: (count: number) => number;
    withExistingDesignerUsd: number;
  withPartialDesignerUsd: number;
  withNewDesignerUsd: number;
  proposedCeilingUsd: 5;
  twoLookPlatesUsd: number;
  lookPlateCeilingUsd: 0.8;
  episodeAfterLookPlatesUsd: number;
} {
  const base = estimateShortLampEpisode();
  const episode = prepareShortLampEpisode({ requestText: "Onder de lampen", locale: "nl" });
  const group = episode.shots.find((shot) => shot.id === "group-garden");
  const card = episode.shots.find((shot) => shot.id === "end-card");
  const replacedSeconds = (group?.seconds ?? 0) + (card?.seconds ?? 0);
  const storySeconds = Math.round((episode.seconds - replacedSeconds) * 10) / 10;
  const speechSeconds = estimatedSpeechSeconds(CLOSE_SPEECH);
  const timeline = overlappingTimeline({ storySeconds, speechSeconds });
  const plate = MEASURED_CHARACTER_USD.sergio;
  const speechUsd = documentedTtsUsd([...CLOSE_SPEECH].length);
  const presenterMotion = q3Turbo1080Quote(Math.round(timeline.presenterSeconds)).usd;
  const presenterLipsync = viduLipsyncQuote(timeline.presenterSeconds).usd;
  const closeUsd = Math.round((speechUsd + presenterMotion + presenterLipsync) * 10000) / 10000;
  const fullMotion = q3Turbo1080Quote(Math.min(16, Math.max(1, Math.round(speechSeconds)))).usd;
  const fullLipsync = viduLipsyncQuote(speechSeconds).usd;
  const stackedClose = Math.round((speechUsd + fullMotion + fullLipsync) * 10000) / 10000;
  const groupMotion = group ? q3Turbo1080Quote(Math.round(group.seconds)).usd : 0;
  const withLook = Math.round((base.firstUsd - groupMotion + plate + closeUsd) * 10000) / 10000;
  const oneRepair = Math.round((viduLipsyncQuote(3).usd + documentedTtsUsd(40)) * 10000) / 10000;
  const twoRepair = Math.round((oneRepair + q3Turbo1080Quote(4).usd) * 10000) / 10000;
  const stackedDurationSeconds = Math.round((base.seconds + 1.5 + speechSeconds + 2.5) * 10) / 10;
  return {
    baseUsd: base.firstUsd,
    closeUsd,
    outfitPlateUsd: plate,
    oneRepairUsd: oneRepair,
    twoRepairUsd: twoRepair,
    withCloseUsd: withLook,
    withOneRepairUsd: Math.round((withLook + oneRepair) * 10000) / 10000,
    withTwoRepairsUsd: Math.round((withLook + twoRepair) * 10000) / 10000,
    recurringWithoutNewCharacterUsd: Math.round((base.recurringUsd - groupMotion) * 10000) / 10000,
    recurringWithReusedCloseUsd: Math.round((base.recurringUsd - groupMotion) * 10000) / 10000,
    storage: null,
    musicRights: null,
    closeSeconds: speechSeconds,
    durationSeconds: timeline.durationSeconds,
    stackedDurationSeconds,
    presenterSeconds: timeline.presenterSeconds,
    replacedSeconds,
    comparedWithStackedUsd: Math.round((base.firstUsd + plate + stackedClose) * 10000) / 10000,
    fits35: timeline.durationSeconds >= 33 && timeline.durationSeconds <= 35,
    tracks: timeline.tracks,
    reuseSavingUsd: (count: number) => Math.round(Math.max(0, count - 1) * (plate + closeUsd) * 10000) / 10000,
    withExistingDesignerUsd: Math.round((withLook - base.designerPreparationUsd) * 10000) / 10000,
    withPartialDesignerUsd: withLook,
    withNewDesignerUsd: withLook,
    proposedCeilingUsd: 5,
    twoLookPlatesUsd: Math.round((base.designerPreparationUsd + plate) * 10000) / 10000,
    lookPlateCeilingUsd: 0.8,
    episodeAfterLookPlatesUsd: withLook,
  };
}

export type PlanCapacity = {
  plan: string;
  grossEur: number;
  legacyGrossEur: number;
  hc: number;
  storageGb: number;
  pricedLocalEdits: "included";
  motion1080pHc: null;
  examples: Array<{ id: string; hc: number | null; fits: number | null; note: string }>;
};

const STORAGE_GB = { creator: 5, pro: 25, studio: 100 } as const;

export function subscriptionCapacity(): PlanCapacity[] {
  const lipsync = STUDIO_NL_HC_ACTION_TARGETS.lipsync_talking_avatar;
  const voice = STUDIO_NL_HC_ACTION_TARGETS.voice_generation;
  const image = STUDIO_NL_HC_ACTION_TARGETS.image_generation;
  return (["creator", "pro", "studio"] as const).map((key) => {
    const plan = STUDIO_NL_TARGET_CATALOG[key];
    const hc = plan.monthlyHcGrant;
    const talking = lipsync + voice;
    return {
      plan: key,
      grossEur: plan.grossConsumerPriceEur,
      legacyGrossEur: OFFICIAL_SUBSCRIPTION_MONTHLY_EUR[key],
      hc,
      storageGb: STORAGE_GB[key],
      pricedLocalEdits: "included" as const,
      motion1080pHc: null,
      examples: [
        { id: "local-edit", hc: 0, fits: null, note: "Bestaande video aanpassen en opnieuw exporteren zit in het platform. Geen extra HC." },
        { id: "image", hc: image, fits: Math.floor(hc / image), note: "Een geprijsde stilstaande generatie van 12 HC. Geen 1080p-beweging." },
        { id: "talking-existing-voice", hc: talking, fits: Math.floor(hc / talking), note: "Lipsync plus nieuwe spraak. De 1080p-beweging ervoor heeft nog geen HC-prijs en telt hier niet mee." },
        { id: "motion-1080p", hc: null, fits: null, note: `VidU Q3 Turbo 1080p heeft een technische prijs van ${quoteMotion1080p(5).technicalHc} HC per 5 seconden. De catalogusprijs is nog niet geactiveerd, dus dit wordt niet gratis uitgevoerd.` },
        { id: "comedy-episode", hc: null, fits: null, note: "Een aflevering met nieuwe beweging is niet als HC-pakket te tellen zolang beweging ongeprijsd is." },
      ],
    };
  });
}

export function brandingDiscountRoom(input: { priceUsd: number; costUsd: number; discount: number }): { leftUsd: number; margin: number | null } {
  const leftUsd = Math.round(input.priceUsd * (1 - input.discount) * 10000) / 10000;
  const margin = input.priceUsd <= 0 ? null : Math.round(((leftUsd - input.costUsd) / input.priceUsd) * 1000) / 1000;
  return { leftUsd, margin };
}
