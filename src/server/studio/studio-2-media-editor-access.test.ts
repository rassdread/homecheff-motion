import assert from "node:assert/strict";
import test from "node:test";
import type { Prisma } from "@prisma/client";

test("the editor accepts the owner's direct-upload library ID and rejects aliases, deleted and foreign media", async () => {
  const asset = {
    id: "libraryVideo1",
    ownerId: "owner1",
    deletedAt: null,
    title: "Video",
    mimeType: "video/mp4",
    backingStore: "blob_manifest",
    storageKey: "production/owner1/library-direct/lc0123456789abcdef0123456789abcdef.mp4",
    sourceId: "direct:lc0123456789abcdef0123456789abcdef",
    previewUrl: "https://store.private.blob.vercel-storage.com/production/owner1/library-direct/lc0123456789abcdef0123456789abcdef.mp4",
    downloadUrl: "",
    durationSeconds: null,
    metadataJson: { media: { technicalStatus: "not_run" } },
  };
  const deleted = { ...asset, id: "deletedVideo", deletedAt: new Date() };
  const rows = [
    asset,
    deleted,
    { ...asset, id: "externalVideo", previewUrl: "https://other.example/video.mp4" },
    { ...asset, id: "foreignDirectUrl", previewUrl: asset.previewUrl.replace("/owner1/", "/owner2/") },
    { ...asset, id: "foreignBlobUrl", sourceId: "manual", previewUrl: asset.previewUrl.replace("/owner1/", "/owner2/") },
    { ...asset, id: "olderOwnUpload", sourceId: "historical", previewUrl: "https://store.private.blob.vercel-storage.com/studio/owner1/library/video.mp4" },
  ];
  const updates: Prisma.StudioLibraryAssetUpdateManyArgs[] = [];
  const store = globalThis as unknown as { prisma?: unknown };
  const previous = store.prisma;
  store.prisma = {
    studioLibraryAsset: {
      async findFirst({ where }: Prisma.StudioLibraryAssetFindFirstArgs) {
        return rows.find((row) => row.id === where?.id && row.ownerId === where?.ownerId && row.deletedAt === where?.deletedAt) ?? null;
      },
      async updateMany(args: Prisma.StudioLibraryAssetUpdateManyArgs) {
        updates.push(args);
        return { count: 1 };
      },
    },
  };
  try {
    const { readCustomerMediaEdit, saveCustomerMediaEdit, startCustomerMediaExport } = await import("./studio-2-media-store");
    const opened = await readCustomerMediaEdit("owner1", asset.id);
    assert.equal(opened?.originalUrl, `/api/studio/library/media/${asset.id}`);
    assert.equal(opened?.durationSeconds, null);
    assert.equal(opened?.title, "Video");
    assert.ok(await readCustomerMediaEdit("owner1", "olderOwnUpload"));
    assert.equal((await saveCustomerMediaEdit("owner1", asset.id, { trimStart: 1 })).ok, true);
    assert.deepEqual(updates[0]?.where, { id: asset.id, ownerId: "owner1", deletedAt: null });
    assert.equal(updates[0]?.data.creditsSpent, undefined);
    for (const [ownerId, id] of [
      ["owner2", asset.id], ["owner1", asset.sourceId], ["owner1", asset.storageKey], ["owner1", deleted.id],
      ["owner1", "externalVideo"], ["owner1", "foreignDirectUrl"], ["owner1", "foreignBlobUrl"],
    ]) {
      assert.equal(await readCustomerMediaEdit(ownerId!, id!), null);
      assert.deepEqual(await saveCustomerMediaEdit(ownerId!, id!, { trimStart: 1 }), { ok: false, status: 404 });
    }
    assert.equal((await startCustomerMediaExport({ ownerId: "owner2", assetId: asset.id, exportKey: "edit-rejected", clean: false })).ok, false);
    assert.equal(updates.length, 1);
  } finally {
    store.prisma = previous;
  }
});
