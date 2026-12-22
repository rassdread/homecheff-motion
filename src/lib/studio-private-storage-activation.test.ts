import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  isPrivateBlobConfigured,
  isPrivateBlobUrl,
  uploadCustomerMediaBlob,
} from "./vercel-blob-config";
import { decideMediaAccess } from "./studio-private-media";

test("private blob URLs are recognized and public URLs are not treated as private", () => {
  assert.equal(isPrivateBlobUrl("https://abc.private.blob.vercel-storage.com/studio/x.mp4"), true);
  assert.equal(isPrivateBlobUrl("https://abc.public.blob.vercel-storage.com/studio/x.mp4"), false);
});

test("customer media upload fails closed without a private token and never falls back to public", async () => {
  const prevPublic = process.env.BLOB_READ_WRITE_TOKEN;
  const prevPrivate = process.env.PRIVATE_BLOB_READ_WRITE_TOKEN;
  process.env.BLOB_READ_WRITE_TOKEN = "public-token-must-not-be-used";
  delete process.env.PRIVATE_BLOB_READ_WRITE_TOKEN;
  try {
    assert.equal(isPrivateBlobConfigured(), false);
    await assert.rejects(
      () =>
        uploadCustomerMediaBlob({
          pathname: "canary/fail-closed.txt",
          body: "x",
          contentType: "text/plain",
          context: { uploadTarget: "canary/fail-closed.txt", provider: "test" },
        }),
      /EXPORT_UPLOAD_AUTH_FAILED/
    );
  } finally {
    if (prevPublic !== undefined) process.env.BLOB_READ_WRITE_TOKEN = prevPublic;
    else delete process.env.BLOB_READ_WRITE_TOKEN;
    if (prevPrivate !== undefined) process.env.PRIVATE_BLOB_READ_WRITE_TOKEN = prevPrivate;
    else delete process.env.PRIVATE_BLOB_READ_WRITE_TOKEN;
  }
});

test("customer upload paths use private storage and keep public uploads for explicit public assets", () => {
  const persist = readFileSync("src/server/studio-account/studio-storage-enforcement.ts", "utf8");
  const images = readFileSync("src/app/api/uploads/images/route.ts", "utf8");
  const orchestrator = readFileSync("src/app/api/studio/orchestrator/upload-asset/route.ts", "utf8");
  const photo = readFileSync("src/lib/photo-video/export-attach-client.ts", "utf8");
  const photoRoute = readFileSync("src/app/api/photo-video/export-upload/route.ts", "utf8");
  const worker = readFileSync("worker/ffmpeg-merge-worker/src/server.ts", "utf8");
  const showcase = readFileSync("src/app/api/admin/showcase-items/upload/route.ts", "utf8");
  const config = readFileSync("src/lib/vercel-blob-config.ts", "utf8");
  assert.match(persist, /uploadCustomerMediaBlob/);
  assert.doesNotMatch(persist, /uploadPublicBlob/);
  assert.match(images, /uploadCustomerMediaBlob/);
  assert.doesNotMatch(images, /access: "public"/);
  assert.match(orchestrator, /uploadCustomerMediaBlob/);
  assert.match(photo, /access: "private"/);
  assert.match(photoRoute, /PRIVATE_BLOB_READ_WRITE_TOKEN|getPrivateBlobReadWriteToken/);
  assert.match(worker, /PRIVATE_BLOB_READ_WRITE_TOKEN/);
  assert.match(worker, /access: "private"/);
  assert.match(worker, /Private blob storage is required/);
  assert.match(showcase, /uploadPublicBlob/);
  assert.match(config, /PRIVATE_BLOB_READ_WRITE_TOKEN/);
  assert.match(config, /uploadCustomerMediaBlob[\s\S]*uploadPrivateBlob/);
  assert.match(config, /Fails closed when the private store token is missing/);
});

test("private media access stays owner-only", () => {
  assert.equal(decideMediaAccess({ ownerId: "owner", requesterId: null, projectId: "p", requestedProjectId: "p" }).allowed, false);
  assert.equal(decideMediaAccess({ ownerId: "owner", requesterId: "other", projectId: "p", requestedProjectId: "p" }).allowed, false);
  assert.equal(decideMediaAccess({ ownerId: "owner", requesterId: "owner", projectId: "p", requestedProjectId: "p" }).allowed, true);
});

test("canary and inventory scripts stay free of URL and token printing", () => {
  const canary = readFileSync("scripts/fase566b-private-storage-canary.ts", "utf8");
  const inventory = readFileSync("scripts/fase566b-legacy-inventory.ts", "utf8");
  assert.match(canary, /PRIVATE_STORAGE_CANARY/);
  assert.doesNotMatch(canary, /console\.log\([^)]*url/i);
  assert.doesNotMatch(canary, /console\.log\([^)]*token/i);
  assert.match(inventory, /LEGACY_UNIQUE_FILES_COUNT/);
  assert.doesNotMatch(inventory, /console\.log\(url/);
  assert.doesNotMatch(inventory, /\.del\(|put\(/);
});
