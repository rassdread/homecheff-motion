/**
 * Idempotent production migration for the existing CHEFF Realistisch variant.
 * Reuses the existing portrait bytes. Does not generate a new portrait.
 * Does not print secrets or private media URLs.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/prisma";
import { stampParentCharacterId } from "../src/lib/studio-character-production-lock";
import { uploadCustomerMediaBlob } from "../src/lib/vercel-blob-config";
import { upsertLibraryAsset } from "../src/server/studio-library/library-asset-service";

const PRODUCTION_STEVE_ID = "cmszybweq0000jl046b7qqvt5";
const PRODUCTION_CHEFF_ID = "cmxgs7c7h000xkw08txg58duk";
const VARIANT_ID = "cmy1tpn0f00012j15czoyx3t1";
const PORTRAIT_SHA256 = "9034050abffd33e2064de6cad8ab5eaeb51ebac35c2c5152576b7cd2ace1849b";
const PORTRAIT_PATH = path.join(process.cwd(), ".local-media/cmxs0o6w50000dh5miesiz8h9/9034050abffd33e2064de6cad8ab5eaeb51ebac35c2c5152576b7cd2ace1849b.png");
const MANIFEST_PATH = path.join(process.cwd(), "docs/fase573f-cheff-realistisch-migration.json");

function summarizeUrl(url: string | null | undefined) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return { host: parsed.host, private: parsed.host.includes(".private.blob.vercel-storage.com") };
  } catch {
    return { host: "relative", private: url.startsWith("/api/") };
  }
}

async function main() {
  const rollback = process.argv.includes("--rollback");
  const steve = await prisma.user.findUnique({
    where: { email: "steve@homecheff.eu" },
    select: { id: true },
  });
  if (!steve || steve.id !== PRODUCTION_STEVE_ID) throw new Error("STEVE_PRODUCTION_MISMATCH");

  const original = await prisma.studioCharacter.findFirst({
    where: { id: PRODUCTION_CHEFF_ID, ownerId: steve.id },
  });
  if (!original) throw new Error("PRODUCTION_CHEFF_MISSING");
  const originalFingerprint = createHash("sha256").update(JSON.stringify({
    id: original.id,
    name: original.name,
    clothing: original.defaultClothing,
    accessories: original.defaultAccessories,
    appearance: original.appearanceMemory,
    voice: original.voiceProfile,
    portrait: original.referenceImageUrl,
    storage: original.referenceStorageKey,
  })).digest("hex");

  if (rollback) {
    const existing = await prisma.studioCharacter.findFirst({ where: { id: VARIANT_ID, ownerId: steve.id } });
    if (existing) {
      await prisma.studioCharacter.delete({ where: { id: VARIANT_ID } });
    }
    const assets = await prisma.studioLibraryAsset.findMany({
      where: { ownerId: steve.id, sourceKind: "fase573f_variant", sourceId: PORTRAIT_SHA256 },
      select: { id: true },
    });
    for (const asset of assets) {
      await prisma.studioLibraryAsset.update({
        where: { id: asset.id },
        data: { status: "deleted", deletedAt: new Date() },
      });
    }
    const originalAfter = await prisma.studioCharacter.findUnique({ where: { id: PRODUCTION_CHEFF_ID } });
    console.log(JSON.stringify({
      rolledBack: true,
      variantRemoved: Boolean(existing),
      originalPreserved: originalAfter?.id === PRODUCTION_CHEFF_ID && originalAfter.name === original.name,
    }));
    return;
  }

  if (!existsSync(PORTRAIT_PATH)) throw new Error("PORTRAIT_BYTES_MISSING");
  const bytes = readFileSync(PORTRAIT_PATH);
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== PORTRAIT_SHA256) throw new Error("PORTRAIT_HASH_MISMATCH");

  const existingVariant = await prisma.studioCharacter.findFirst({
    where: {
      ownerId: steve.id,
      OR: [{ id: VARIANT_ID }, { slug: "cheff-realistisch" }, { name: "CHEFF Realistisch" }],
    },
  });

  let portraitUrl = existingVariant?.referenceImageUrl ?? "";
  let storageKey = existingVariant?.referenceStorageKey ?? "";
  if (!portraitUrl.startsWith("https://") || !portraitUrl.includes(".private.blob.vercel-storage.com")) {
    const uploaded = await uploadCustomerMediaBlob({
      pathname: `studio/${steve.id}/characters/${VARIANT_ID}/cheff-realistisch.png`,
      body: bytes,
      contentType: "image/png",
      addRandomSuffix: false,
      allowOverwrite: true,
      context: { uploadTarget: "fase573f-variant-portrait", provider: "vercel_blob" },
    });
    portraitUrl = uploaded.url;
    storageKey = uploaded.pathname;
  }

  const asset = await upsertLibraryAsset({
    ownerId: steve.id,
    family: "image",
    category: "character",
    title: "CHEFF Realistisch",
    origin: "imported",
    previewUrl: portraitUrl,
    downloadUrl: portraitUrl,
    storageKey,
    mimeType: "image/png",
    backingStore: "blob_manifest",
    sourceKind: "fase573f_variant",
    sourceId: PORTRAIT_SHA256,
    width: 1024,
    height: 1536,
  });
  await prisma.studioLibraryAsset.update({
    where: { id: asset.id },
    data: { previewUrl: portraitUrl, downloadUrl: portraitUrl },
  });

  const visualKeywords = stampParentCharacterId("photorealistic, real human, CHEFF, white chef toque, green apron", PRODUCTION_CHEFF_ID);
  const data = {
    ownerId: steve.id,
    name: "CHEFF Realistisch",
    slug: "cheff-realistisch",
    role: "human",
    description: "Fotorealistische variant van HomeCheff - The Journey - CHEFF. Het oorspronkelijke personage blijft staan.",
    personality: original.personality,
    referenceImageUrl: portraitUrl,
    referenceStorageKey: `variant-lock:${PRODUCTION_CHEFF_ID}`,
    appearanceMemory: original.appearanceMemory,
    continuityNotes: `production-steve-import [identity:parent:${PRODUCTION_CHEFF_ID}] source-sha256:${PORTRAIT_SHA256}`,
    defaultClothing: original.defaultClothing,
    defaultAccessories: original.defaultAccessories,
    visualKeywords,
    primaryReferenceImageId: original.primaryReferenceImageId,
    identityStrength: original.identityStrength || "strong",
    continuityStrength: original.continuityStrength || "strong",
    isMascot: false,
    voiceEnabled: true,
    voiceProvider: original.voiceProvider || "elevenlabs",
    voiceProfile: original.voiceProfile,
    voiceLanguage: original.voiceLanguage || "nl",
    voiceLock: true,
  };

  const variant = existingVariant
    ? await prisma.studioCharacter.update({
        where: { id: existingVariant.id },
        data,
      })
    : await prisma.studioCharacter.create({
        data: { id: VARIANT_ID, ...data },
      });

  const originalAfter = await prisma.studioCharacter.findUnique({ where: { id: PRODUCTION_CHEFF_ID } });
  const originalAfterFingerprint = createHash("sha256").update(JSON.stringify({
    id: originalAfter?.id,
    name: originalAfter?.name,
    clothing: originalAfter?.defaultClothing,
    accessories: originalAfter?.defaultAccessories,
    appearance: originalAfter?.appearanceMemory,
    voice: originalAfter?.voiceProfile,
    portrait: originalAfter?.referenceImageUrl,
    storage: originalAfter?.referenceStorageKey,
  })).digest("hex");

  const manifest = {
    phase: "5.73F",
    migratedAt: new Date().toISOString(),
    variantId: variant.id,
    ownerId: variant.ownerId,
    parentId: PRODUCTION_CHEFF_ID,
    portraitSha256: PORTRAIT_SHA256,
    portraitPrivate: summarizeUrl(variant.referenceImageUrl),
    libraryAssetId: asset.id,
    originalPreserved: originalFingerprint === originalAfterFingerprint,
    reusedExistingRecord: Boolean(existingVariant),
    newPortraitGenerated: false,
    rollback: "npx tsx scripts/fase573f-migrate-cheff-realistisch.ts --rollback",
  };
  mkdirSync(path.dirname(MANIFEST_PATH), { recursive: true });
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(JSON.stringify(manifest, null, 2));
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "migration_failed");
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
