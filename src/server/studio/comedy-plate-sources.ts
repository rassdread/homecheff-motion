/**
 * Lists stills this customer already owns and resolves one choice onto a comedy plate.
 * It does not read another account and it does not call an image provider.
 */

import { prisma } from "@/lib/prisma";
import {
  COMEDY_BASKET_PROVIDER_PROMPT,
  COMEDY_CHEFF_POSE_FILE,
  COMEDY_CHEFF_PROVIDER_PROMPT,
  COMEDY_CHEFF_WARNING_POSE_PROMPT,
  COMEDY_DIALOGUE_PLATE_FILE,
  COMEDY_DIALOGUE_PLATE_PROMPT,
  COMEDY_GARDEN_PROVIDER_PROMPT,
  COMEDY_RESTORED_DIALOGUE_PLATE_FILE,
  type ComedyStillKind,
  parseComedyStillId,
} from "@/lib/studio-comedy-sources";
import { CHEFF_CHARACTER_ID, RASTA_CHARACTER_ID } from "@/lib/studio-approved-character-voices";
import {
  characterGenerationReferences,
  describeCharacterGenerationReferences,
} from "@/lib/studio-character-generation-refs";
import { getSceneImageProvider, getSelectedSceneImageProviderId } from "@/server/scene-image-providers";
import { persistQuotaCheckedBlob } from "@/server/studio-account/studio-storage-enforcement";
import { productionLockPromptForCharacters } from "@/lib/studio-character-production-lock";

export type ComedyPlateChoice = {
  id: string;
  title: string;
  kind: ComedyStillKind;
  note: string;
};

const NOTE_PORTRAIT = "Goedgekeurd portret. Geen tuin- of mandplaat.";

function httpUrl(value: string | null | undefined): string | null {
  const url = value?.trim() ?? "";
  return url.startsWith("http") ? url : null;
}

export async function listComedyPlateChoices(ownerId: string): Promise<ComedyPlateChoice[]> {
  const [characters, scenes, animations, library, locations, props] = await Promise.all([
    prisma.studioCharacter.findMany({
      where: { ownerId },
      select: { id: true, name: true, referenceImageUrl: true },
      take: 12,
    }),
    prisma.studioSceneImage.findMany({
      where: { status: "completed", scene: { storyboard: { ownerId } } },
      select: {
        id: true,
        imageUrl: true,
        scene: { select: { title: true, storyboard: { select: { title: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
    prisma.animationImage.findMany({
      where: { project: { ownerId } },
      select: { id: true, fileName: true, previewUrl: true, project: { select: { title: true } } },
      orderBy: { id: "desc" },
      take: 8,
    }),
    prisma.studioLibraryAsset.findMany({
      where: { ownerId, family: "image", status: "active" },
      select: { id: true, title: true, previewUrl: true, downloadUrl: true },
      take: 8,
    }),
    prisma.studioLocation.findMany({
      where: { ownerId },
      select: { id: true, name: true, referenceImageUrl: true },
      take: 8,
    }),
    prisma.studioProp.findMany({
      where: { ownerId },
      select: { id: true, name: true, referenceImageUrl: true },
      take: 8,
    }),
  ]);

  const rows: ComedyPlateChoice[] = [];
  for (const row of characters) {
    if (!httpUrl(row.referenceImageUrl)) continue;
    rows.push({ id: `character:${row.id}`, title: row.name, kind: "character", note: NOTE_PORTRAIT });
  }
  for (const row of scenes) {
    if (!httpUrl(row.imageUrl)) continue;
    const title = [row.scene.storyboard.title, row.scene.title].filter(Boolean).join(" · ") || "Scènebeeld";
    rows.push({ id: `scene:${row.id}`, title, kind: "scene", note: "Beeld uit een eigen storyboard" });
  }
  for (const row of animations) {
    if (!httpUrl(row.previewUrl)) continue;
    rows.push({
      id: `animation:${row.id}`,
      title: `${row.project.title} · ${row.fileName}`,
      kind: "animation",
      note: "Upload of still uit een eigen project",
    });
  }
  for (const row of library) {
    if (!httpUrl(row.previewUrl) && !httpUrl(row.downloadUrl)) continue;
    rows.push({ id: `library:${row.id}`, title: row.title, kind: "library", note: "Beeld uit de eigen bibliotheek" });
  }
  for (const row of locations) {
    if (!httpUrl(row.referenceImageUrl)) continue;
    rows.push({ id: `location:${row.id}`, title: row.name, kind: "location", note: "Eigen locatie" });
  }
  for (const row of props) {
    if (!httpUrl(row.referenceImageUrl)) continue;
    rows.push({ id: `prop:${row.id}`, title: row.name, kind: "prop", note: "Eigen prop" });
  }
  return rows;
}

export async function resolveOwnedComedyPlate(ownerId: string, stillId: string): Promise<string | null> {
  const parsed = parseComedyStillId(stillId);
  if (!parsed) return null;
  if (parsed.kind === "character") {
    const row = await prisma.studioCharacter.findFirst({
      where: { id: parsed.id, ownerId },
      select: { referenceImageUrl: true },
    });
    return httpUrl(row?.referenceImageUrl);
  }
  if (parsed.kind === "scene") {
    const row = await prisma.studioSceneImage.findFirst({
      where: { id: parsed.id, status: "completed", scene: { storyboard: { ownerId } } },
      select: { imageUrl: true },
    });
    return httpUrl(row?.imageUrl);
  }
  if (parsed.kind === "animation") {
    const row = await prisma.animationImage.findFirst({
      where: { id: parsed.id, project: { ownerId } },
      select: { previewUrl: true },
    });
    return httpUrl(row?.previewUrl);
  }
  if (parsed.kind === "library") {
    const row = await prisma.studioLibraryAsset.findFirst({
      where: { id: parsed.id, ownerId, family: "image" },
      select: { previewUrl: true, downloadUrl: true },
    });
    return httpUrl(row?.previewUrl) ?? httpUrl(row?.downloadUrl);
  }
  if (parsed.kind === "location") {
    const row = await prisma.studioLocation.findFirst({
      where: { id: parsed.id, ownerId },
      select: { referenceImageUrl: true },
    });
    return httpUrl(row?.referenceImageUrl);
  }
  const row = await prisma.studioProp.findFirst({
    where: { id: parsed.id, ownerId },
    select: { referenceImageUrl: true },
  });
  return httpUrl(row?.referenceImageUrl);
}

export async function renderComedyPlateStill(input: {
  ownerId: string;
  projectId: string;
  slot: "garden" | "basket" | "cheff";
  continuityUrl?: string;
}): Promise<{ ok: true; url: string; model: string } | { ok: false; code: string }> {
  if (getSelectedSceneImageProviderId() !== "openai") {
    return { ok: false, code: "IMAGE_PROVIDER_NOT_LIVE" };
  }
  const character = await prisma.studioCharacter.findFirst({
    where: { id: input.slot === "cheff" ? CHEFF_CHARACTER_ID : RASTA_CHARACTER_ID, ownerId: input.ownerId },
    select: {
      id: true,
      name: true,
      referenceImageUrl: true,
      defaultClothing: true,
      defaultAccessories: true,
      appearanceMemory: true,
      continuityNotes: true,
      identityStrength: true,
      voiceLock: true,
      voiceProfile: true,
    },
  });
  const characterUrl = httpUrl(character?.referenceImageUrl);
  if (!character || !characterUrl) return { ok: false, code: "CHARACTER_REFERENCE_MISSING" };
  const lockPrompt = productionLockPromptForCharacters([character]);
  const continuityUrl = httpUrl(input.continuityUrl);
  const references: Array<{
    url: string;
    entityId: string;
    role: string;
    exactness: "MUST_PRESERVE" | "SHOULD_MATCH" | "STYLE_REFERENCE_ONLY";
  }> = [];
  if (input.slot === "cheff") {
    references.push({ url: characterUrl, entityId: character.id, role: "character", exactness: "MUST_PRESERVE" });
    if (continuityUrl) {
      references.push({
        url: continuityUrl,
        entityId: `${input.projectId}-garden`,
        role: "scene",
        exactness: "SHOULD_MATCH",
      });
    }
  } else if (continuityUrl) {
    references.push({
      url: continuityUrl,
      entityId: `${input.projectId}-garden`,
      role: "scene",
      exactness: "MUST_PRESERVE",
    });
    references.push({ url: characterUrl, entityId: character.id, role: "character", exactness: "SHOULD_MATCH" });
  } else {
    references.push({ url: characterUrl, entityId: character.id, role: "character", exactness: "MUST_PRESERVE" });
  }
  const prompt = `${
    input.slot === "garden"
      ? COMEDY_GARDEN_PROVIDER_PROMPT
      : input.slot === "basket"
        ? COMEDY_BASKET_PROVIDER_PROMPT
        : COMEDY_CHEFF_PROVIDER_PROMPT
  } ${lockPrompt}`;
  const provider = getSceneImageProvider();
  const generated = await provider.generate({
    prompt,
    sceneId: `comedy-${input.slot}`,
    imageRecordId: `${input.projectId}-${input.slot}`,
    ownerId: input.ownerId,
    referenceImages: references,
    aspectRatio: "9:16",
    logRoute: "/api/studio/orchestrator/generative-production",
  });
  if (!generated.imageBuffer?.length) return { ok: false, code: "IMAGE_EMPTY" };
  const uploaded = await persistQuotaCheckedBlob(input.ownerId, {
    pathname: `studio/${input.ownerId}/comedy/${input.projectId}/${input.slot}.png`,
    body: generated.imageBuffer,
    contentType: generated.contentType || "image/png",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: input.slot, provider: "openai" },
  });
  return { ok: true, url: uploaded.url, model: generated.model ?? "gpt-image-1" };
}

/** Same CHEFF identity and garden. Writes a new file and leaves `cheff.png` alone. */
export async function renderCheffWarningPose(input: {
  ownerId: string;
  projectId: string;
  continuityUrl?: string;
}): Promise<{ ok: true; url: string; model: string } | { ok: false; code: string }> {
  if (getSelectedSceneImageProviderId() !== "openai") {
    return { ok: false, code: "IMAGE_PROVIDER_NOT_LIVE" };
  }
  const character = await prisma.studioCharacter.findFirst({
    where: { id: CHEFF_CHARACTER_ID, ownerId: input.ownerId },
    select: {
      id: true,
      name: true,
      referenceImageUrl: true,
      defaultClothing: true,
      defaultAccessories: true,
      appearanceMemory: true,
      continuityNotes: true,
      identityStrength: true,
      voiceLock: true,
      voiceProfile: true,
    },
  });
  const characterUrl = httpUrl(character?.referenceImageUrl);
  if (!character || !characterUrl) return { ok: false, code: "CHARACTER_REFERENCE_MISSING" };
  const lockPrompt = productionLockPromptForCharacters([character]);
  const continuityUrl = httpUrl(input.continuityUrl);
  const references: Array<{
    url: string;
    entityId: string;
    role: string;
    exactness: "MUST_PRESERVE" | "SHOULD_MATCH";
  }> = [{ url: characterUrl, entityId: character.id, role: "character", exactness: "MUST_PRESERVE" }];
  if (continuityUrl) {
    references.push({
      url: continuityUrl,
      entityId: `${input.projectId}-garden`,
      role: "scene",
      exactness: "SHOULD_MATCH",
    });
  }
  const provider = getSceneImageProvider();
  const generated = await provider.generate({
    prompt: `${COMEDY_CHEFF_WARNING_POSE_PROMPT} ${lockPrompt}`,
    sceneId: "comedy-cheff-pose",
    imageRecordId: `${input.projectId}-cheff-pose`,
    ownerId: input.ownerId,
    referenceImages: references,
    aspectRatio: "9:16",
    logRoute: "/api/studio/comedy-performance-trial",
  });
  if (!generated.imageBuffer?.length) return { ok: false, code: "IMAGE_EMPTY" };
  const uploaded = await persistQuotaCheckedBlob(input.ownerId, {
    pathname: `studio/${input.ownerId}/comedy/${input.projectId}/${COMEDY_CHEFF_POSE_FILE}`,
    body: generated.imageBuffer,
    contentType: generated.contentType || "image/png",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-cheff-pose", provider: "openai" },
  });
  return { ok: true, url: uploaded.url, model: generated.model ?? "gpt-image-1" };
}

async function dialogueIdentityReferences(ownerId: string, blockedUrls: string[]) {
  const characters = await prisma.studioCharacter.findMany({
    where: { id: { in: [CHEFF_CHARACTER_ID, RASTA_CHARACTER_ID] }, ownerId },
    select: { id: true, name: true, referenceImageUrl: true, referenceNotes: true },
  });
  return characterGenerationReferences({ characters, blockedUrls });
}

/** Shared garden setup. Does not replace the existing character plates. */
export async function renderComedyDialoguePlate(input: {
  ownerId: string;
  projectId: string;
  continuityUrl?: string;
}): Promise<{ ok: true; url: string; model: string } | { ok: false; code: string }> {
  if (getSelectedSceneImageProviderId() !== "openai") {
    return { ok: false, code: "IMAGE_PROVIDER_NOT_LIVE" };
  }
  const identity = await dialogueIdentityReferences(input.ownerId, []);
  const references: Array<{
    url: string;
    entityId: string;
    role: string;
    exactness: "MUST_PRESERVE" | "SHOULD_MATCH";
  }> = identity.map((ref) => ({
    url: ref.url,
    entityId: ref.entityId,
    role: ref.role,
    exactness: ref.exactness,
  }));
  if (identity.filter((ref) => ref.binding === "identity").length !== 2) {
    return { ok: false, code: "CHARACTER_REFERENCE_MISSING" };
  }
  const continuityUrl = httpUrl(input.continuityUrl);
  if (continuityUrl) {
    references.push({
      url: continuityUrl,
      entityId: `${input.projectId}-garden`,
      role: "scene",
      exactness: "SHOULD_MATCH",
    });
  }
  const provider = getSceneImageProvider();
  const generated = await provider.generate({
    prompt: COMEDY_DIALOGUE_PLATE_PROMPT,
    sceneId: "comedy-dialogue-plate",
    imageRecordId: `${input.projectId}-dialogue`,
    ownerId: input.ownerId,
    referenceImages: references,
    aspectRatio: "9:16",
    logRoute: "/api/studio/orchestrator/generative-production",
  });
  if (!generated.imageBuffer?.length) return { ok: false, code: "IMAGE_EMPTY" };
  const uploaded = await persistQuotaCheckedBlob(input.ownerId, {
    pathname: `studio/${input.ownerId}/comedy/${input.projectId}/${COMEDY_DIALOGUE_PLATE_FILE}`,
    body: generated.imageBuffer,
    contentType: generated.contentType || "image/png",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-dialogue-plate", provider: "openai" },
  });
  return { ok: true, url: uploaded.url, model: generated.model ?? "gpt-image-1" };
}

/**
 * One new shared still. The previous dialogue plate and the character portraits stay in place.
 * A scene image is not accepted as a character reference.
 */
export async function renderRestoredDialoguePlate(input: {
  ownerId: string;
  projectId: string;
  blockedUrls?: string[];
}): Promise<{ ok: true; url: string; model: string } | { ok: false; code: string }> {
  if (getSelectedSceneImageProviderId() !== "openai") {
    return { ok: false, code: "IMAGE_PROVIDER_NOT_LIVE" };
  }
  const identity = await dialogueIdentityReferences(input.ownerId, input.blockedUrls ?? []);
  if (identity.filter((ref) => ref.binding === "identity").length !== 2) {
    return { ok: false, code: "CHARACTER_REFERENCE_MISSING" };
  }
  if (!identity.some((ref) => ref.binding === "trait")) {
    return { ok: false, code: "TRAIT_REFERENCE_MISSING" };
  }
  const provider = getSceneImageProvider();
  const generated = await provider.generate({
    prompt: [
      describeCharacterGenerationReferences(identity),
      "Vertical 9:16 garden still of these same two characters. The character with the trait image keeps that trait and keeps every other feature from their identity image, including the shirt, trousers, shoes and pocket pin. Do not add a hair clip that is absent from the identity image. That character stands on the viewer's left and holds a small bunch of cut cannabis flower tops, not a potted plant. The other character keeps the identity image, including the apron mark, stands on the viewer's right, and raises one open hand, palm forward, not a thumbs-up and not a fist. Both faces stay large, unobstructed and turned toward the camera enough to speak. Do not change their identity or cartoon style. Sunny lawn, brown wooden fence, botanically realistic cannabis plants. No text, logos or watermarks.",
    ].join(" "),
    sceneId: "comedy-dialogue-plate-restored",
    imageRecordId: `${input.projectId}-dialogue-restored`,
    ownerId: input.ownerId,
    referenceImages: identity.map((ref) => ({
      url: ref.url,
      entityId: ref.entityId,
      role: ref.role,
      exactness: ref.exactness,
    })),
    aspectRatio: "9:16",
    logRoute: "/api/studio/orchestrator/generative-production",
  });
  if (!generated.imageBuffer?.length) return { ok: false, code: "IMAGE_EMPTY" };
  const uploaded = await persistQuotaCheckedBlob(input.ownerId, {
    pathname: `studio/${input.ownerId}/comedy/${input.projectId}/${COMEDY_RESTORED_DIALOGUE_PLATE_FILE}`,
    body: generated.imageBuffer,
    contentType: generated.contentType || "image/png",
    allowOverwrite: true,
    context: { projectId: input.projectId, uploadTarget: "trial-dialogue-plate-restored", provider: "openai" },
  });
  return { ok: true, url: uploaded.url, model: generated.model ?? "gpt-image-1" };
}
