import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mergeUserLibraryUploads } from "@/server/studio/studio-user-upload-library-blob";
import type { UserLibraryUploadRecord } from "@/types/studio-user-upload-library";

function upload(storageKey: string, fileName: string): UserLibraryUploadRecord {
  return {
    id: storageKey,
    ownerId: "steve",
    assetType: "source_image",
    sourceType: "uploaded",
    mimeType: "image/jpeg",
    fileName,
    storageKey,
    publicUrl: `https://blob.example/${storageKey}`,
    createdAt: "2026-12-09T23:00:00.000Z",
  };
}

describe("upload library concurrent registration", () => {
  it("keeps both files when two writers start from the same manifest", () => {
    const base = [upload("motion/canary", "hc-canary-location.png")];
    const writerA = mergeUserLibraryUploads(base, [upload("motion/group", "HomeCheff-The-Journey-source-group.jpg")]);
    const writerB = mergeUserLibraryUploads(base, [upload("motion/erasmus", "HomeCheff-The-Journey-source-erasmus.jpg")]);
    const reconciled = mergeUserLibraryUploads(writerA, writerB);

    assert.deepEqual(
      reconciled.map((record) => record.fileName).sort(),
      [
        "HomeCheff-The-Journey-source-erasmus.jpg",
        "HomeCheff-The-Journey-source-group.jpg",
        "hc-canary-location.png",
      ]
    );
  });

  it("does not duplicate an upload that is already registered", () => {
    const existing = upload("motion/cheff", "HomeCheff-The-Journey-CHEFF-source.jpg");
    const merged = mergeUserLibraryUploads([existing], [{ ...existing, id: "other-id" }]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0]?.id, "other-id");
  });

  it("caps the merged index", () => {
    const current = Array.from({ length: 200 }, (_, index) => upload(`motion/old-${index}`, `old-${index}.jpg`));
    const merged = mergeUserLibraryUploads(current, [upload("motion/new", "new.jpg")], 200);
    assert.equal(merged.length, 200);
    assert.equal(merged[0]?.fileName, "new.jpg");
    assert.equal(merged.some((record) => record.fileName === "old-199.jpg"), false);
  });
});
