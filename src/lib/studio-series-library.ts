/**
 * Permanent series library records.
 * A new episode title does not drop approved identity, voices or finish.
 */

import { emptySeriesIdentity, type SeriesIdentity } from "@/lib/studio-series-identity";

export type SeriesLibraryRecord = {
  seriesId: string;
  ownerId: string;
  identity: SeriesIdentity;
  approvedEpisodeIds: string[];
  subtitleStyle: SeriesIdentity["subtitleStyle"];
  transitionSounds: string[];
  musicBalance: SeriesIdentity["musicBalance"];
  branding: boolean;
  finalPose: SeriesIdentity["finalPose"];
  texts: string[];
  updatedAt: string;
};

export function seriesLibraryFromIdentity(identity: SeriesIdentity, approvedEpisodeIds: string[] = []): SeriesLibraryRecord {
  return {
    seriesId: identity.seriesId,
    ownerId: identity.ownerId,
    identity,
    approvedEpisodeIds,
    subtitleStyle: identity.subtitleStyle,
    transitionSounds: ["whoosh-out", "whoosh-back"],
    musicBalance: identity.musicBalance,
    branding: identity.branding,
    finalPose: identity.finalPose,
    texts: identity.corrections,
    updatedAt: new Date().toISOString(),
  };
}

export function parseSeriesLibrary(raw: unknown): SeriesLibraryRecord | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as Partial<SeriesLibraryRecord>;
  if (!row.seriesId || !row.ownerId || !row.identity || typeof row.identity !== "object") return null;
  const identity = row.identity as SeriesIdentity;
  if (!identity.seriesId || !Array.isArray(identity.characters)) return null;
  return {
    seriesId: row.seriesId,
    ownerId: row.ownerId,
    identity,
    approvedEpisodeIds: Array.isArray(row.approvedEpisodeIds) ? row.approvedEpisodeIds.filter((id): id is string => typeof id === "string") : [],
    subtitleStyle: identity.subtitleStyle,
    transitionSounds: Array.isArray(row.transitionSounds) ? row.transitionSounds.filter((item): item is string => typeof item === "string") : ["whoosh-out", "whoosh-back"],
    musicBalance: identity.musicBalance,
    branding: identity.branding,
    finalPose: identity.finalPose,
    texts: Array.isArray(row.texts) ? row.texts.filter((item): item is string => typeof item === "string") : identity.corrections,
    updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : new Date().toISOString(),
  };
}

export function identityForNewEpisode(input: {
  stored: SeriesLibraryRecord | null;
  ownerId: string;
  fallbackTitle: string;
}): SeriesIdentity {
  if (input.stored?.identity) return input.stored.identity;
  return emptySeriesIdentity(input.ownerId, `series-${input.ownerId}`, input.fallbackTitle);
}

export function seriesAppliesToEpisode(input: {
  stored: SeriesLibraryRecord | null;
  title?: string | null;
  messages: string[];
}): boolean {
  if (!input.stored) return false;
  const text = `${input.title ?? ""}\n${input.messages.join("\n")}`.toLocaleLowerCase("nl");
  if (/(zelfde personages|dezelfde personages|volgende aflevering|zelfde stijl|dezelfde stijl|same characters|next episode)/i.test(text)) {
    return true;
  }
  return input.stored.identity.characters.length > 0;
}
