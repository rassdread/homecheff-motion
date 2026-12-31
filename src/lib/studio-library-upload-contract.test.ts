import assert from "node:assert/strict";
import test from "node:test";
import {
  directStudioLibraryMp4Path,
  isStudioLibraryMp4Header,
  isStudioLibraryMp4Name,
  matchesDirectStudioLibraryBlobUrl,
  shouldUploadStudioLibraryMp4Directly,
  STUDIO_LIBRARY_BODY_UPLOAD_THRESHOLD,
  STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES,
} from "./studio-library-upload-contract";

const uploadId = `lc${"a".repeat(32)}`;
const owner = "customer_123";

test("52 MiB MP4 uses direct transport; small files keep the existing form transport", () => {
  const file = { name: "production.MP4", size: 52 * 1024 * 1024 };
  assert.equal(shouldUploadStudioLibraryMp4Directly(file), true);
  assert.ok(file.size < STUDIO_LIBRARY_DIRECT_MP4_MAX_BYTES);
  assert.equal(shouldUploadStudioLibraryMp4Directly({ ...file, size: STUDIO_LIBRARY_BODY_UPLOAD_THRESHOLD }), false);
  assert.equal(shouldUploadStudioLibraryMp4Directly({ ...file, size: STUDIO_LIBRARY_BODY_UPLOAD_THRESHOLD + 1 }), true);
  assert.equal(shouldUploadStudioLibraryMp4Directly({ ...file, name: "production.mov" }), false);
  assert.equal(isStudioLibraryMp4Name("production.mp4.exe"), false);
});

test("an upload ID maps only to a literal owner-bound Studio key", () => {
  assert.equal(directStudioLibraryMp4Path(owner, uploadId), `production/${owner}/library-direct/${uploadId}.mp4`);
  assert.notEqual(directStudioLibraryMp4Path("another_customer", uploadId), directStudioLibraryMp4Path(owner, uploadId));
  assert.equal(directStudioLibraryMp4Path("../customer", uploadId), null);
  assert.equal(directStudioLibraryMp4Path(owner, `../${uploadId}`), null);
  assert.equal(directStudioLibraryMp4Path(owner, `https://example.com/${uploadId}`), null);
  assert.equal(directStudioLibraryMp4Path(owner, `c${"a".repeat(32)}`), null);
});

test("Blob metadata must use the exact private store hostname shape and reserved pathname", () => {
  const path = directStudioLibraryMp4Path(owner, uploadId)!;
  const host = "studio-test.private.blob.vercel-storage.com";
  assert.equal(matchesDirectStudioLibraryBlobUrl(new URL(`https://${host}/${path}`), path), true);
  for (const address of [
    `http://${host}/${path}`,
    `https://${host}:8899/${path}`,
    `https://${host}.example.com/${path}`,
    `https://studio-test.public.blob.vercel-storage.com/${path}`,
    `https://${host}/${path}?foo=bar`,
    `https://${host}/other-owner/${uploadId}.mp4`,
  ]) {
    assert.equal(matchesDirectStudioLibraryBlobUrl(new URL(address), path), false, address);
  }
});

test("MP4 intake checks the leading file-type box, not the filename or declared MIME", () => {
  const header = Buffer.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
  assert.equal(isStudioLibraryMp4Header(header), true);
  assert.equal(isStudioLibraryMp4Header(header.subarray(0, 11)), false);
  assert.equal(isStudioLibraryMp4Header(Buffer.from("not an mp4 video")), false);
});
