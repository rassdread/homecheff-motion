/**
 * Music library rights. ElevenLabs output stays private unless written permission exists.
 * A public video does not make its music reusable by other customers.
 */

export const MUSIC_RIGHTS_STATUSES = [
  "PRIVATE",
  "PROJECT_ONLY",
  "OWNER_REUSABLE",
  "PLATFORM_REUSABLE",
  "COMMERCIAL_VIDEO_ALLOWED",
  "THIRD_PARTY_REUSE_ALLOWED",
  "DOWNLOAD_ALLOWED",
  "EXTERNAL_PLATFORM_ONLY",
  "PENDING_VERIFICATION",
  "REJECTED",
] as const;

export type MusicRightsStatus = (typeof MUSIC_RIGHTS_STATUSES)[number];

export type MusicLibraryRights = {
  status: MusicRightsStatus;
  ownerReusable: boolean;
  sharedCatalog: boolean;
  commercialVideo: boolean;
  thirdPartyReuse: boolean;
  downloadAllowed: boolean;
  provider: string | null;
  licenseType: string | null;
  evidence: string | null;
};

export function elevenLabsLibraryShareAllowed(writtenPermission: boolean): boolean {
  return writtenPermission === true;
}

export function rightsForOwnerGeneratedTrack(input: {
  provider: string;
  writtenLibraryPermission?: boolean;
  commercialVideoAllowed?: boolean;
}): MusicLibraryRights {
  const eleven = /eleven/i.test(input.provider);
  const shared = eleven ? elevenLabsLibraryShareAllowed(Boolean(input.writtenLibraryPermission)) : false;
  return {
    status: shared ? "PLATFORM_REUSABLE" : "OWNER_REUSABLE",
    ownerReusable: true,
    sharedCatalog: shared,
    commercialVideo: input.commercialVideoAllowed === true,
    thirdPartyReuse: shared,
    downloadAllowed: true,
    provider: input.provider,
    licenseType: eleven ? "elevenlabs_music_terms" : null,
    evidence: eleven
      ? "https://elevenlabs.io/music-terms section 4.2 Music Libraries"
      : null,
  };
}

export function customerUploadRights(): MusicLibraryRights {
  return {
    status: "PRIVATE",
    ownerReusable: true,
    sharedCatalog: false,
    commercialVideo: false,
    thirdPartyReuse: false,
    downloadAllowed: true,
    provider: null,
    licenseType: "customer_upload",
    evidence: null,
  };
}

export function publicVideoDoesNotGrantReuse(): true {
  return true;
}

export function libraryTrackFromAsset(asset: {
  id: string;
  title: string;
  description: string;
  previewUrl: string | null;
  downloadUrl?: string | null;
  durationSeconds: number | null;
  origin: string;
  family: string;
}): {
  id: string;
  title: string;
  style: string;
  description: string;
  source: string;
  rights: string;
  durationSeconds: number | null;
  previewUrl: string | null;
  costLabel: string | null;
  selectable: boolean;
  reusable: boolean;
} | null {
  if (asset.family !== "music") return null;
  const previewUrl = asset.previewUrl || asset.downloadUrl || null;
  const rights = asset.origin === "generated" || asset.origin === "imported"
    ? rightsForOwnerGeneratedTrack({ provider: "elevenlabs", commercialVideoAllowed: false })
    : customerUploadRights();
  return {
    id: asset.id,
    title: asset.title,
    style: asset.origin === "generated" ? "Eigen gegenereerde muziek" : "Eigen upload",
    description: asset.description || "Beschikbaar in jouw bibliotheek.",
    source: previewUrl ? "Opgeslagen muziek" : "Bron ontbreekt",
    rights: rights.sharedCatalog ? "Gedeeld gebruik toegestaan" : "Alleen eigen gebruik",
    durationSeconds: asset.durationSeconds,
    previewUrl,
    costLabel: null,
    selectable: Boolean(previewUrl),
    reusable: Boolean(previewUrl) && rights.ownerReusable,
  };
}
