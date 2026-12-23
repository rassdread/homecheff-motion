import {
  customerAudioLibraryMediaUrl,
  customerCharacterMediaUrl,
  customerFacingStoredUrl,
  customerGeneratedReferenceMediaUrl,
  customerLocationMediaUrl,
  customerOwnedMediaUrl,
  customerPropMediaUrl,
  customerSceneImageMediaUrl,
  customerStoryboardVoiceMediaUrl,
  customerUploadMediaUrl,
  customerVoicePreviewMediaUrlFromStored,
  isBlobStorageUrl,
  replaceKnownBlobUrls,
  type CustomerCharacterMediaKind,
} from "@/lib/studio-media-classification";
import type { LibraryConsistencyRecord } from "@/types/library-consistency";
import type { UserAudioLibraryAsset } from "@/types/studio-user-audio-library";
import type { UserLibraryUploadRecord } from "@/types/studio-user-upload-library";
import type { CharacterVoiceProfileSnapshot } from "@/types/studio-character-voice";
import type {
  StudioCharacterDetail,
  StudioCharacterListItem,
  StudioLocationDetail,
  StudioLocationListItem,
  StudioPropDetail,
  StudioPropListItem,
  StudioSceneDetail,
  StudioStoryboardDetail,
} from "@/types/studio-api";
import type { StudioSceneImageListItem } from "@/types/studio-scene-image";
import type { CharacterVoiceProfilesByLanguage } from "@/types/studio-character-voice";
import type { StudioProjectSummary } from "@/types/studio-project-summary";

const MOUTH_KINDS: Array<{
  field: "mouthClosedAssetUrl" | "mouthSmallAssetUrl" | "mouthMediumAssetUrl" | "mouthWideAssetUrl";
  kind: CustomerCharacterMediaKind;
}> = [
  { field: "mouthClosedAssetUrl", kind: "mouth-closed" },
  { field: "mouthSmallAssetUrl", kind: "mouth-small" },
  { field: "mouthMediumAssetUrl", kind: "mouth-medium" },
  { field: "mouthWideAssetUrl", kind: "mouth-wide" },
];

function rewriteVoiceProfiles(
  characterId: string,
  profiles: CharacterVoiceProfilesByLanguage | undefined,
): CharacterVoiceProfilesByLanguage {
  if (!profiles) return {};
  const next: CharacterVoiceProfilesByLanguage = {};
  for (const [lang, profile] of Object.entries(profiles)) {
    if (!profile) continue;
    next[lang as keyof CharacterVoiceProfilesByLanguage] = {
      ...profile,
      referenceAudioUrl:
        customerFacingStoredUrl(
          profile.referenceAudioUrl,
          customerCharacterMediaUrl({ characterId, kind: "voice-ref", lang }),
        ) ?? undefined,
    };
  }
  return next;
}

const REFS_MARKER = "[identity:refs]";
const LOOKS_MARKER = "[identity:looks]";

function rewriteJsonMediaUrls(
  raw: string,
  rewriteUrl: (url: string, id: string | null) => string,
): string {
  try {
    const parsed = JSON.parse(raw) as unknown;
    const walk = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(walk);
      if (!value || typeof value !== "object") return value;
      const row = value as Record<string, unknown>;
      const next: Record<string, unknown> = {};
      const id = typeof row.id === "string" ? row.id : null;
      for (const [key, item] of Object.entries(row)) {
        if ((key === "imageUrl" || key === "thumbnailUrl") && typeof item === "string") {
          next[key] = rewriteUrl(item, id);
        } else {
          next[key] = walk(item);
        }
      }
      return next;
    };
    return JSON.stringify(walk(parsed));
  } catch {
    return raw;
  }
}

function rewriteMarkedJson(text: string, marker: string, rewriteUrl: (url: string, id: string | null) => string): string {
  const index = text.indexOf(marker);
  if (index === -1) return text;
  const before = text.slice(0, index + marker.length);
  const jsonPart = text.slice(index + marker.length).trim();
  if (!jsonPart) return text;
  return `${before}\n${rewriteJsonMediaUrls(jsonPart, rewriteUrl)}`;
}

function rewriteCharacterNotes(characterId: string, notes: string): string {
  return rewriteMarkedJson(notes, REFS_MARKER, (url, id) => {
    if (!isBlobStorageUrl(url) || !id) return isBlobStorageUrl(url) ? "" : url;
    return customerCharacterMediaUrl({ characterId, kind: "reference", refId: id });
  });
}

function rewriteCharacterLooks(characterId: string, memory: string): string {
  return rewriteMarkedJson(memory, LOOKS_MARKER, (url, id) => {
    if (!isBlobStorageUrl(url) || !id) return isBlobStorageUrl(url) ? "" : url;
    return customerCharacterMediaUrl({ characterId, kind: "look", refId: id });
  });
}

export function customerFacingCharacter<T extends StudioCharacterListItem | StudioCharacterDetail>(character: T): T {
  const next = {
    ...character,
    referenceImageUrl:
      customerFacingStoredUrl(
        character.referenceImageUrl,
        customerCharacterMediaUrl({ characterId: character.id, kind: "portrait" }),
      ) ?? "",
    referenceNotes: rewriteCharacterNotes(character.id, character.referenceNotes ?? ""),
    appearanceMemory: rewriteCharacterLooks(character.id, character.appearanceMemory ?? ""),
    voiceProfilesByLanguage: rewriteVoiceProfiles(character.id, character.voiceProfilesByLanguage),
  };
  for (const mouth of MOUTH_KINDS) {
    next[mouth.field] =
      customerFacingStoredUrl(
        character[mouth.field],
        customerCharacterMediaUrl({ characterId: character.id, kind: mouth.kind }),
      ) ?? "";
  }
  return next;
}

export function customerFacingLocation<T extends StudioLocationListItem | StudioLocationDetail>(location: T): T {
  return {
    ...location,
    referenceImageUrl:
      customerFacingStoredUrl(location.referenceImageUrl, customerLocationMediaUrl(location.id)) ?? "",
  };
}

export function customerFacingProp<T extends StudioPropListItem | StudioPropDetail>(prop: T): T {
  return {
    ...prop,
    referenceImageUrl: customerFacingStoredUrl(prop.referenceImageUrl, customerPropMediaUrl(prop.id)) ?? "",
  };
}

export function customerFacingSceneImage(image: StudioSceneImageListItem): StudioSceneImageListItem {
  return {
    ...image,
    imageUrl: customerFacingStoredUrl(image.imageUrl, customerSceneImageMediaUrl(image.id, "image")) ?? "",
    thumbnailUrl:
      customerFacingStoredUrl(image.thumbnailUrl, customerSceneImageMediaUrl(image.id, "thumb")) ?? "",
    storageKey: isBlobStorageUrl(image.storageKey) ? customerSceneImageMediaUrl(image.id, "image") : image.storageKey,
  };
}

export function customerFacingScene(scene: StudioSceneDetail): StudioSceneDetail {
  return {
    ...scene,
    location: scene.location ? customerFacingLocation(scene.location) : null,
    characters: scene.characters.map(customerFacingCharacter),
    props: scene.props.map(customerFacingProp),
    sceneImages: scene.sceneImages.map(customerFacingSceneImage),
  };
}

export function customerFacingStoryboard(storyboard: StudioStoryboardDetail): StudioStoryboardDetail {
  return {
    ...storyboard,
    scenes: storyboard.scenes.map(customerFacingScene),
  };
}

export function customerFacingProjectSummary(
  project: StudioProjectSummary,
  ids: { motionProjectId?: string | null; sceneImageId?: string | null },
): StudioProjectSummary {
  const thumbnailUrl =
    project.thumbnailUrl && isBlobStorageUrl(project.thumbnailUrl) && ids.sceneImageId
      ? customerSceneImageMediaUrl(ids.sceneImageId, "thumb")
      : project.thumbnailUrl && isBlobStorageUrl(project.thumbnailUrl)
        ? null
        : project.thumbnailUrl;
  const latestResultUrl =
    project.latestResultUrl && isBlobStorageUrl(project.latestResultUrl) && ids.motionProjectId
      ? customerOwnedMediaUrl({ projectId: ids.motionProjectId, kind: "export-latest", id: ids.motionProjectId })
      : project.latestResultUrl && isBlobStorageUrl(project.latestResultUrl)
        ? null
        : project.latestResultUrl;
  return { ...project, thumbnailUrl, latestResultUrl };
}

export function customerFacingStoryboardVoiceUrl(
  storyboardId: string,
  language: string,
  audioUrl: string | null | undefined,
): string | null {
  return customerFacingStoredUrl(audioUrl, customerStoryboardVoiceMediaUrl(storyboardId, language));
}

export function customerFacingUpload(upload: UserLibraryUploadRecord): UserLibraryUploadRecord {
  return {
    ...upload,
    publicUrl: customerFacingStoredUrl(upload.publicUrl, customerUploadMediaUrl(upload.id, "image")) ?? "",
    thumbnailUrl:
      customerFacingStoredUrl(upload.thumbnailUrl, customerUploadMediaUrl(upload.id, "thumb")) ?? upload.thumbnailUrl,
    storageKey: isBlobStorageUrl(upload.storageKey) ? customerUploadMediaUrl(upload.id, "image") : upload.storageKey,
  };
}

export function customerFacingAudioAsset(asset: UserAudioLibraryAsset): UserAudioLibraryAsset {
  return {
    ...asset,
    audioUrl: customerFacingStoredUrl(asset.audioUrl, customerAudioLibraryMediaUrl(asset.id)) ?? "",
    storageKey: isBlobStorageUrl(asset.storageKey) ? customerAudioLibraryMediaUrl(asset.id) : asset.storageKey,
  };
}

export function customerFacingGeneratedReference<T extends {
  generationId: string;
  referenceImageUrl: string | null;
  thumbnailUrl: string | null;
  referenceStorageKey?: string | null;
}>(item: T): T {
  return {
    ...item,
    referenceImageUrl:
      customerFacingStoredUrl(item.referenceImageUrl, customerGeneratedReferenceMediaUrl(item.generationId, "image")) ?? item.referenceImageUrl,
    thumbnailUrl:
      customerFacingStoredUrl(item.thumbnailUrl, customerGeneratedReferenceMediaUrl(item.generationId, "thumb")),
    referenceStorageKey:
      item.referenceStorageKey && isBlobStorageUrl(item.referenceStorageKey)
        ? customerGeneratedReferenceMediaUrl(item.generationId, "image")
        : item.referenceStorageKey,
  };
}

function consistencyReplacement(record: LibraryConsistencyRecord): string | null {
  if (record.backingStore === "prisma_character") {
    return customerCharacterMediaUrl({ characterId: record.backingId, kind: "portrait" });
  }
  if (record.backingStore === "prisma_location") return customerLocationMediaUrl(record.backingId);
  if (record.backingStore === "prisma_prop") return customerPropMediaUrl(record.backingId);
  if (record.backingStore === "user_upload") return customerUploadMediaUrl(record.backingId);
  if (record.backingStore === "audio_library") return customerAudioLibraryMediaUrl(record.backingId);
  if (record.backingStore === "generated_reference") {
    return customerGeneratedReferenceMediaUrl(record.backingId);
  }
  if (record.projectId) {
    return customerOwnedMediaUrl({ projectId: record.projectId, kind: "thumb", id: record.projectId });
  }
  return null;
}

export function customerFacingLibraryConsistencyRecord(record: LibraryConsistencyRecord): LibraryConsistencyRecord {
  const replacement = consistencyReplacement(record);
  const rewrite = (value: string | null | undefined) => {
    if (!value) return value ?? null;
    if (!isBlobStorageUrl(value)) return value;
    return replacement;
  };
  const next: LibraryConsistencyRecord = {
    ...record,
    assetUrl: rewrite(record.assetUrl) ?? "",
    thumbnailUrl: rewrite(record.thumbnailUrl),
    storageKey: isBlobStorageUrl(record.storageKey) ? replacement ?? "" : record.storageKey,
  };
  if (next.fusionMetadata) {
    next.fusionMetadata = replaceKnownBlobUrls(
      next.fusionMetadata,
      new Map(
        (next.fusionMetadata.sourceAssets ?? [])
          .filter((item) => isBlobStorageUrl(item.url) && replacement)
          .map((item) => [item.url, replacement as string]),
      ),
    ) as LibraryConsistencyRecord["fusionMetadata"];
  }
  if (next.motionMetadata) {
    next.motionMetadata = {
      ...next.motionMetadata,
      previewUrl: rewrite(next.motionMetadata.previewUrl),
      finalVideoUrl: rewrite(next.motionMetadata.finalVideoUrl),
    };
  }
  if (next.publishMetadata) {
    next.publishMetadata = {
      ...next.publishMetadata,
      exportUrl: rewrite(next.publishMetadata.exportUrl),
    };
  }
  return next;
}

export function customerFacingVoiceHistory<T extends {
  before: CharacterVoiceProfileSnapshot;
  after: CharacterVoiceProfileSnapshot;
}>(characterId: string, entries: T[]): T[] {
  return entries.map((entry) => ({
    ...entry,
    before: {
      ...entry.before,
      voiceProfilesByLanguage: rewriteVoiceProfiles(characterId, entry.before.voiceProfilesByLanguage),
    },
    after: {
      ...entry.after,
      voiceProfilesByLanguage: rewriteVoiceProfiles(characterId, entry.after.voiceProfilesByLanguage),
    },
  }));
}

export function customerFacingVoicePreviewUrl(audioUrl: string | null | undefined): string | null {
  if (!audioUrl) return audioUrl ?? null;
  if (!isBlobStorageUrl(audioUrl)) return audioUrl;
  return customerVoicePreviewMediaUrlFromStored(audioUrl);
}

export function customerFacingMediaUrlList(urls: string[], rewrite: (url: string) => string | null): string[] {
  return urls.map((url) => (isBlobStorageUrl(url) ? rewrite(url) ?? "" : url)).filter(Boolean);
}
