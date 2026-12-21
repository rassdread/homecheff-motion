/**
 * Reusable series identity for customer libraries.
 * A one-off episode change does not rewrite the series default.
 */

export type IdentityScope = "customer" | "brand" | "series" | "episode" | "scene";

export type SeriesCharacterIdentity = {
  id: string;
  name: string;
  kind: "human" | "mascot";
  referenceIds: string[];
  voiceId: string | null;
  voiceSettings: Record<string, number | boolean> | null;
  clothing: string | null;
  relativeHeight: number;
  headToBody: number;
};

export type SeriesFinalPose = {
  enabled: boolean;
  characterIds: string[];
  durationSeconds: number;
  lookAtCamera: boolean;
  overlayBrandOnPose: boolean;
};

export type SeriesIdentity = {
  seriesId: string;
  ownerId: string;
  title: string;
  characters: SeriesCharacterIdentity[];
  locations: Array<{ id: string; name: string; referenceIds: string[] }>;
  visualStyle: string;
  cameraStyle: string;
  subtitleStyle: "episode-2-rounded-box";
  textStyle: "episode-2-rounded-box";
  branding: boolean;
  endCard: boolean;
  finalPose: SeriesFinalPose;
  musicBalance: { speechDuckDb: number; standaloneVolume: number };
  approvedExampleVideoIds: string[];
  corrections: string[];
};

export type PreferenceWrite = {
  scope: IdentityScope;
  key: string;
  value: string;
  confirmed: boolean;
};

export function emptySeriesIdentity(ownerId: string, seriesId: string, title: string): SeriesIdentity {
  return {
    seriesId,
    ownerId,
    title,
    characters: [],
    locations: [],
    visualStyle: "customer-default",
    cameraStyle: "vertical-9-16",
    subtitleStyle: "episode-2-rounded-box",
    textStyle: "episode-2-rounded-box",
    branding: true,
    endCard: true,
    finalPose: { enabled: false, characterIds: [], durationSeconds: 3, lookAtCamera: true, overlayBrandOnPose: true },
    musicBalance: { speechDuckDb: 16, standaloneVolume: 0.16 },
    approvedExampleVideoIds: [],
    corrections: [],
  };
}

export function homecheffSeriesIdentity(ownerId: string): SeriesIdentity {
  return {
    seriesId: "homecheff-comedy-series",
    ownerId,
    title: "HomeCheff",
    characters: [
      { id: "cmxgs7euv001fkw08764lu15b", name: "Rasta", kind: "mascot", referenceIds: ["cmxgs7euv001fkw08764lu15b"], voiceId: "GLpuYaUYNnusyOVvP3PM", voiceSettings: { stability: 0.55, similarity_boost: 0.8, style: 0.22, use_speaker_boost: true }, clothing: "green shirt, white tee, dark jeans, white sneakers", relativeHeight: 1, headToBody: 0.18 },
      { id: "cmxgs7c7h000xkw08txg58duk", name: "CHEFF", kind: "mascot", referenceIds: ["cmxgs7c7h000xkw08txg58duk"], voiceId: "qbcUCuBjo1M1zPB7flaB", voiceSettings: { stability: 0.55, similarity_boost: 0.8, style: 0.22, use_speaker_boost: true }, clothing: "white chef hat, green HomeCheff apron", relativeHeight: 0.92, headToBody: 0.22 },
      { id: "cmxgs7h62001xkw08ipk56exl", name: "DESIGNER", kind: "mascot", referenceIds: ["cmxgs7h62001xkw08ipk56exl"], voiceId: "Bh4tkGuEEIADxUACafG5", voiceSettings: { stability: 0.55, similarity_boost: 0.8, style: 0.22, use_speaker_boost: true }, clothing: "identity locked; outfit depends on occasion", relativeHeight: 0.96, headToBody: 0.2 },
      { id: "cmxgsibbu005vkw08f072si5j", name: "Sergio", kind: "human", referenceIds: ["cmxgsibbu005vkw08f072si5j"], voiceId: "1c1Hg7vr1SSa6iuEnDTU", voiceSettings: { stability: 0.55, similarity_boost: 0.8, style: 0.22, use_speaker_boost: true }, clothing: "own everyday clothes, no chef hat, no green apron", relativeHeight: 1.02, headToBody: 0.14 },
    ],
    locations: [],
    visualStyle: "stylized-3d-series",
    cameraStyle: "eye-level-medium-and-close",
    subtitleStyle: "episode-2-rounded-box",
    textStyle: "episode-2-rounded-box",
    branding: true,
    endCard: false,
    finalPose: {
      enabled: true,
      characterIds: ["cmxgsibbu005vkw08f072si5j", "cmxgs7euv001fkw08764lu15b", "cmxgs7h62001xkw08ipk56exl", "cmxgs7c7h000xkw08txg58duk"],
      durationSeconds: 3,
      lookAtCamera: true,
      overlayBrandOnPose: true,
    },
    musicBalance: { speechDuckDb: 16, standaloneVolume: 0.16 },
    approvedExampleVideoIds: ["cmxuxfaxb0001dhqqz66jiq5v", "cmxuxflfu0005dhqq9e16he5i"],
    corrections: [
      "Keep adult series proportions, full-length legs and natural head-to-body ratios.",
      "Keep approved subtitle boxes.",
      "Keep Emma D for HomeCheff commercial closes only.",
      "End every episode on the shared group pose with branding over the characters.",
      "Keep the same plant, pot, decorations and exactly five hanging oliebollen in the living room.",
      "Keep the outdoor stall physically separate from the living room.",
    ],
  };
}

export function seriesIdentityFromLibrary(input: {
  ownerId: string;
  seriesId: string;
  title: string;
  characters: SeriesCharacterIdentity[];
}): SeriesIdentity {
  const identity = emptySeriesIdentity(input.ownerId, input.seriesId, input.title);
  return {
    ...identity,
    characters: input.characters,
    finalPose: {
      enabled: input.characters.length > 0,
      characterIds: input.characters.map((character) => character.id),
      durationSeconds: 3,
      lookAtCamera: true,
      overlayBrandOnPose: true,
    },
  };
}

export function applyPreference(identity: SeriesIdentity, write: PreferenceWrite): { identity: SeriesIdentity; applied: boolean; reason: string } {
  if (write.scope === "series" && !write.confirmed) {
    return { identity, applied: false, reason: "SERIES_CONFIRMATION_REQUIRED" };
  }
  if (write.scope === "episode" || write.scope === "scene") {
    return { identity, applied: false, reason: "EPISODE_OR_SCENE_ONLY" };
  }
  if (write.scope === "series" && write.key === "visualStyle") {
    return { identity: { ...identity, visualStyle: write.value }, applied: true, reason: "SERIES_UPDATED" };
  }
  return { identity, applied: false, reason: "UNSUPPORTED_KEY" };
}

export function wantsSameCharacters(message: string): boolean {
  return /(zelfde personages|dezelfde personages|volgende aflevering|same characters|next episode)/i.test(message);
}

export function wantsSameFinish(message: string): boolean {
  return /(zelfde stijl|dezelfde stijl|zelfde ondertiteling|zelfde afsluiting|vorige video|same style)/i.test(message);
}

export function resolveSeriesCharacters(identity: SeriesIdentity, message: string): SeriesCharacterIdentity[] {
  if (!wantsSameCharacters(message) && !wantsSameFinish(message)) return [];
  return identity.characters;
}
