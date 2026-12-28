/**
 * Three confirmed review stills for the joint smoke transformation.
 * Video stays off until the customer approves the start and end images.
 */

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { parseCharacterLooks, upsertCharacterLook } from "@/lib/studio-2-character";
import { planCharacterVariantTurn, wantsReviewPlates } from "@/lib/studio-character-identity-variants";
import { LIVE_IMAGE_EDIT_MAX_USD } from "@/lib/studio-cost-estimates";
import { isolatedCertificationAllowed, isolatedCertificationPaidAllowed } from "@/lib/studio-fase576d-isolated-certification";
import { activeActionHc } from "@/lib/studio-production-price-catalog";
import { characterVariantKind, findOwnedRealisticVariant, officialCanonicalCharacterName } from "@/lib/studio-character-production-lock";
import { billProviderAction } from "@/server/studio-account/bill-provider-action";
import { generateImageBuffersFromPrompt } from "@/server/studio/studio-image-generation-core";
import { uploadStudioAssetReferenceBuffers } from "@/server/studio/studio-asset-reference-blob";
import { loadDirectorMemory } from "@/server/studio/director-memory";
import { ensureIsolatedCertificationWallet } from "@/server/studio/isolated-cert-wallet";
import { storedImageDataUrl } from "@/server/studio/studio-character-media-data";
import { updateStudioCharacter } from "@/server/studio/studio-character-service";
import { STUDIO_CHARACTER_APPEARANCE_MEMORY_MAX } from "@/lib/studio-character-validation";
import type { SessionUser } from "@/server/auth/session";

const PLATE_IDS = ["affiliate-plate-walk", "affiliate-plate-smoke", "affiliate-plate-reveal"] as const;
const MAX_HC = 42;

type PlatePreview = { id: string; name: string; previewUrl: string };

function platePreview(characterId: string, lookId: string): string {
  return `/api/studio/characters/${characterId}/media?kind=look&refId=${lookId}`;
}

export async function executeAffiliateReviewPlates(input: {
  viewer: Pick<SessionUser, "id" | "role"> & { email?: string | null };
  message: string;
  confirmed?: boolean;
}): Promise<
  | {
    ok: true;
    reused: boolean;
    paidGenerationStarted: boolean;
    providerCalls: number;
    hcConsumed: number;
    plates: PlatePreview[];
    videoStarted: false;
    reply: string;
  }
  | { ok: false; code: string; paidGenerationStarted: boolean; providerCalls: number; hcConsumed: number }
> {
  const message = input.message.trim();
  if (!message || !wantsReviewPlates(message)) {
    return { ok: false, code: "REVIEW_PLATES_NOT_REQUESTED", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  const memory = await loadDirectorMemory(input.viewer.id);
  const turn = planCharacterVariantTurn({ message, characters: memory.characters });
  if (turn.approveCanonical) {
    return { ok: false, code: "CANONICAL_APPROVAL_REQUIRED", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  const hcEach = activeActionHc("image_edit") ?? 14;
  if (hcEach * 3 > MAX_HC || LIVE_IMAGE_EDIT_MAX_USD * 3 > 0.75) {
    return { ok: false, code: "BUDGET_EXCEEDED", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  const owned = await prisma.studioCharacter.findMany({
    where: { ownerId: input.viewer.id },
    select: { id: true, name: true, description: true, visualKeywords: true, referenceImageUrl: true, appearanceMemory: true, defaultClothing: true },
    take: 48,
  });
  const originals = ["CHEFF", "DESIGNER", "Rasta"].map((canonical) => owned.find((row) => officialCanonicalCharacterName(row.name) === canonical && characterVariantKind(row.name) !== "realistic") ?? null);
  if (originals.some((row) => !row?.referenceImageUrl)) {
    return { ok: false, code: "ORIGINAL_REFERENCE_MISSING", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  const realistic = originals.map((row) => row ? findOwnedRealisticVariant(owned, { id: row.id, name: row.name }) : null);
  if (realistic.some((row) => !row?.referenceImageUrl)) {
    return { ok: false, code: "REALISTIC_REFERENCE_MISSING", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  const designer = originals[1]!;
  const designerRealistic = realistic[1]!;
  const designerLook = parseCharacterLooks(designer.appearanceMemory).looks.find((look) => look.status === "approved" && /fotorealistisch|goedgekeurd/i.test(`${look.name} ${look.style}`));
  if (!designerLook) {
    return { ok: false, code: "DESIGNER_NOT_CANONICAL", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  if (!/lila blouse/i.test(designerRealistic.defaultClothing ?? "") || /mascot|navy beret|navy apron/i.test(`${designerRealistic.visualKeywords ?? ""} ${designerRealistic.defaultClothing ?? ""}`)) {
    return { ok: false, code: "DESIGNER_NOT_CANONICAL", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  const plateOwnerId = designerRealistic.id;
  const existing = PLATE_IDS.map((id) => parseCharacterLooks(designerRealistic.appearanceMemory).looks.find((look) => look.id === id && look.imageUrl) ?? null);
  if (existing.every(Boolean)) {
    return {
      ok: true,
      reused: true,
      paidGenerationStarted: false,
      providerCalls: 0,
      hcConsumed: 0,
      plates: PLATE_IDS.map((id, index) => ({ id, name: existing[index]?.name ?? id, previewUrl: platePreview(plateOwnerId, id) })),
      videoStarted: false,
      reply: "De gezamenlijke beoordelingsbeelden staan klaar. Er is geen video gestart.",
    };
  }
  if (input.confirmed !== true) {
    return {
      ok: true,
      reused: false,
      paidGenerationStarted: false,
      providerCalls: 0,
      hcConsumed: 0,
      plates: [],
      videoStarted: false,
      reply: turn.replyNl,
    };
  }
  if (isolatedCertificationAllowed(input.viewer.email) && !isolatedCertificationPaidAllowed(input.viewer.email)) {
    return { ok: false, code: "CERT_APPROVAL_REQUIRED", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
  }
  if (isolatedCertificationPaidAllowed(input.viewer.email)) {
    await ensureIsolatedCertificationWallet({ userId: input.viewer.id, email: input.viewer.email });
  }
  const mascotRefs = [];
  for (const row of originals) {
    const url = await storedImageDataUrl(input.viewer.id, row!.referenceImageUrl);
    if (!url) return { ok: false, code: "ORIGINAL_REFERENCE_UNREADABLE", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
    mascotRefs.push({ url, entityId: row!.id, role: "character", exactness: "MUST_PRESERVE" as const });
  }
  const humanRefs = [];
  for (const row of realistic) {
    const url = await storedImageDataUrl(input.viewer.id, row!.referenceImageUrl);
    if (!url) return { ok: false, code: "REALISTIC_REFERENCE_UNREADABLE", paidGenerationStarted: false, providerCalls: 0, hcConsumed: 0 };
    humanRefs.push({ url, entityId: row!.id, role: "character", exactness: "MUST_PRESERVE" as const });
  }
  const noPortal = "No portal, no doorway arch, no magic passage. Vertical 9:16 cinematic still. All three characters fully visible and recognizable. Same environment, same camera height, same left-to-right order CHEFF, DESIGNER, RASTA, same clothing continuity and spatial composition.";
  const prompts = [
    `The original mascots CHEFF, DESIGNER and RASTA walk together toward a mysterious energy source. Keep each mascot's canonical face, body and clothing. ${noPortal}`,
    `Continue the same scene, camera and character order. Thick cinematic smoke, light flashes and sparks fully cover CHEFF, DESIGNER and RASTA. Nobody remains visible. This is the invisible montage join. ${noPortal}`,
    `The smoke clears in the same environment and composition. CHEFF, DESIGNER and RASTA walk forward together as photorealistic people. Keep the approved faces, hair, skin, bodies and clothing. DESIGNER keeps long full spiral curls, honey highlights, warm light-brown skin and the lilac blouse. CHEFF and RASTA keep their approved realistic faces, hair and clothing. ${noPortal}`,
  ];
  const names = [
    "Gezamenlijke startplaat mascottes",
    "Volledige rookbedekking",
    "Gezamenlijke eindplaat fotorealistisch",
  ];
  let nextMemory = designerRealistic.appearanceMemory ?? "";
  let spent = 0;
  let calls = 0;
  let previousPlate: string | null = null;
  for (let index = 0; index < PLATE_IDS.length; index += 1) {
    const lookId = PLATE_IDS[index]!;
    const existingLook = parseCharacterLooks(nextMemory).looks.find((look) => look.id === lookId && look.imageUrl);
    if (existingLook?.imageUrl) {
      const reused = await storedImageDataUrl(input.viewer.id, existingLook.imageUrl)
        ?? await storedImageDataUrl(input.viewer.id, platePreview(plateOwnerId, lookId));
      if (!reused) {
        return { ok: false, code: "PLATE_REFERENCE_UNREADABLE", paidGenerationStarted: calls > 0, providerCalls: calls, hcConsumed: spent };
      }
      previousPlate = reused;
      continue;
    }
    const projected = upsertCharacterLook(nextMemory, {
      id: lookId,
      name: names[index]!,
      clothing: index === 2 ? "goedgekeurde realistische kleding" : "originele mascottekleding",
      hair: "",
      accessories: "",
      isDefault: false,
      status: "candidate",
      imageUrl: `https://xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx.public.blob.vercel-storage.com/${"p".repeat(180)}.png`,
      style: index === 2 ? "fotorealistisch" : "originele mascotte",
      origin: "gezamenlijke beoordelingsplaat",
      createdAt: new Date().toISOString(),
      sourceCharacterId: plateOwnerId,
    });
    if (projected.length > STUDIO_CHARACTER_APPEARANCE_MEMORY_MAX) {
      return { ok: false, code: "MEMORY_FULL", paidGenerationStarted: calls > 0, providerCalls: calls, hcConsumed: spent };
    }
    const refs = index === 2 ? humanRefs : mascotRefs;
    let billed;
    try {
      billed = await billProviderAction({
      user: { id: input.viewer.id, email: input.viewer.email ?? "", role: input.viewer.role },
      actionType: "image_edit",
      confirmed: true,
      storage: { kind: "none" },
      execute: async () => {
        const generated = await generateImageBuffersFromPrompt({
          prompt: prompts[index]!,
          correlationId: randomUUID(),
          ownerId: input.viewer.id,
          sourceImageUrl: previousPlate ?? refs[0]?.url,
          generationIntent: "TRANSFORM_EXISTING_ASSET",
          identityLockLevel: 2,
          aspectRatio: "9:16",
          referenceImages: refs,
        });
        return uploadStudioAssetReferenceBuffers({
          ownerId: input.viewer.id,
          kind: "character",
          generationId: randomUUID().replace(/-/g, "").slice(0, 24),
          imageBuffer: generated.imageBuffer,
          thumbnailBuffer: generated.thumbnailBuffer,
          imageContentType: generated.contentType,
          thumbContentType: generated.contentType,
          promptSummary: names[index]!,
          sourceAssetName: "affiliate-review-plate",
        });
      },
      isFailure: (result) => !result.referenceImageUrl,
    });
    } catch {
      return { ok: false, code: "PLATE_GENERATION_FAILED", paidGenerationStarted: calls > 0, providerCalls: calls, hcConsumed: spent };
    }
    if ("blocked" in billed) {
      const body = await billed.blocked.json().catch(() => ({ code: "BILLING_BLOCKED" })) as { code?: string };
      return { ok: false, code: body.code ?? "BILLING_BLOCKED", paidGenerationStarted: calls > 0, providerCalls: calls, hcConsumed: spent };
    }
    spent += billed.billing.estimatedCredits;
    calls += 1;
    nextMemory = upsertCharacterLook(nextMemory, {
      id: lookId,
      name: names[index]!,
      clothing: index === 2 ? "goedgekeurde realistische kleding" : "originele mascottekleding",
      hair: "",
      accessories: "",
      isDefault: false,
      status: "candidate",
      imageUrl: billed.result.referenceImageUrl,
      style: index === 2 ? "fotorealistisch" : "originele mascotte",
      origin: "gezamenlijke beoordelingsplaat",
      createdAt: new Date().toISOString(),
      sourceCharacterId: plateOwnerId,
    });
    if (nextMemory.length > STUDIO_CHARACTER_APPEARANCE_MEMORY_MAX) {
      return { ok: false, code: "MEMORY_FULL", paidGenerationStarted: true, providerCalls: calls, hcConsumed: spent };
    }
    const updated = await updateStudioCharacter(plateOwnerId, input.viewer, { appearanceMemory: nextMemory });
    if ("error" in updated) {
      return { ok: false, code: updated.error.code, paidGenerationStarted: true, providerCalls: calls, hcConsumed: spent };
    }
    previousPlate = await storedImageDataUrl(input.viewer.id, billed.result.referenceImageUrl);
    if (!previousPlate) {
      return { ok: false, code: "PLATE_REFERENCE_UNREADABLE", paidGenerationStarted: true, providerCalls: calls, hcConsumed: spent };
    }
  }
  return {
    ok: true,
    reused: false,
    paidGenerationStarted: calls > 0,
    providerCalls: calls,
    hcConsumed: spent,
    plates: PLATE_IDS.map((id, index) => ({ id, name: names[index]!, previewUrl: platePreview(plateOwnerId, id) })),
    videoStarted: false,
    reply: "De gezamenlijke startplaat, rookbedekking en eindplaat staan klaar ter beoordeling. De videogeneratie is nog niet gestart.",
  };
}
