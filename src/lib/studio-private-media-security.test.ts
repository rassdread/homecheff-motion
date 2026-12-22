import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  classifyMediaUrl,
  customerOwnedMediaUrl,
  isSafeRemoteMediaUrl,
  ownedMediaReplacements,
  replaceKnownBlobUrls,
} from "./studio-media-classification";
import { decideMediaAccess } from "./studio-private-media";

test("unknown media is not classified as public", () => {
  assert.equal(classifyMediaUrl("https://example.invalid/file.mp4"), "unknown");
  assert.equal(classifyMediaUrl("https://abc.public.blob.vercel-storage.com/studio/x.mp4"), "private_user_media");
});

test("customer responses replace stored blob URLs and drop unknown blob URLs", () => {
  const blob = "https://abc.public.blob.vercel-storage.com/studio/secret.mp4";
  const other = "https://abc.public.blob.vercel-storage.com/studio/other.mp4";
  const replacements = ownedMediaReplacements({
    id: "proj1",
    renderVersions: [{ id: "ver1", renderVersionNumber: 8, finalVideoUrl: blob }],
  });
  const safe = replaceKnownBlobUrls(
    { finalVideoUrl: blob, leaked: other, title: "Alles uit eigen tuin" },
    replacements,
  ) as { finalVideoUrl: string; leaked: null; title: string };
  assert.equal(safe.finalVideoUrl, customerOwnedMediaUrl({ projectId: "proj1", kind: "render", id: "8" }));
  assert.equal(safe.leaked, null);
  assert.equal(safe.title, "Alles uit eigen tuin");
  assert.doesNotMatch(JSON.stringify(safe), /blob\.vercel-storage/);
});

test("remote media fetch rejects local and private hosts", () => {
  assert.equal(isSafeRemoteMediaUrl("https://abc.public.blob.vercel-storage.com/a.mp4"), true);
  assert.equal(isSafeRemoteMediaUrl("http://abc.public.blob.vercel-storage.com/a.mp4"), false);
  assert.equal(isSafeRemoteMediaUrl("https://127.0.0.1/secret"), false);
  assert.equal(isSafeRemoteMediaUrl("https://169.254.169.254/latest"), false);
  assert.equal(isSafeRemoteMediaUrl("https://localhost/admin"), false);
});

test("cross-account and anonymous media decisions fail closed", () => {
  assert.equal(decideMediaAccess({ ownerId: "admin", requesterId: null, projectId: "p", requestedProjectId: "p" }).allowed, false);
  assert.equal(decideMediaAccess({ ownerId: "admin", requesterId: "steve", projectId: "p", requestedProjectId: "p" }).allowed, false);
  assert.equal(decideMediaAccess({ ownerId: "steve", requesterId: "steve", projectId: "p", requestedProjectId: "other" }).allowed, false);
  assert.equal(decideMediaAccess({ ownerId: "steve", requesterId: "steve", projectId: "p", requestedProjectId: "p", expired: true }).allowed, false);
});

test("customer project lookup no longer grants admin cross-account reads", () => {
  const queries = readFileSync("src/server/animation-projects/queries.ts", "utf8");
  assert.match(queries, /return getAnimationProjectByIdForOwner\(id, viewer\.id\)/);
  assert.doesNotMatch(queries, /if \(viewer\.role === "admin"\)/);
  const route = readFileSync("src/app/api/studio/owned-media/route.ts", "utf8");
  assert.match(route, /requireActiveUser/);
  assert.match(route, /export async function HEAD/);
  assert.doesNotMatch(route, /searchParams\.get\("url"\)/);
});

test("customer media routes keep HEAD and range support without accepting a client URL", () => {
  const owned = readFileSync("src/app/api/studio/owned-media/route.ts", "utf8");
  const creative = readFileSync("src/app/api/studio/creative-production/media/route.ts", "utf8");
  const library = readFileSync("src/app/api/studio/library/media/[assetId]/route.ts", "utf8");
  assert.match(owned, /export async function HEAD/);
  assert.match(creative, /export async function HEAD/);
  assert.match(library, /export async function HEAD/);
  assert.doesNotMatch(owned, /searchParams\.get\("url"\)/);
  assert.match(library, /getLibraryAssetForOwner/);
});

test("library serialization hides blob URLs behind the authenticated media route", () => {
  const serialize = readFileSync("src/server/studio-library/serialize.ts", "utf8");
  assert.match(serialize, /customerLibraryMediaUrl/);
  assert.match(serialize, /isBlobStorageUrl/);
});

test("legacy dry-run stays read-only and does not print URLs", () => {
  const script = readFileSync("scripts/fase566-private-media-dry-run.ts", "utf8");
  assert.match(script, /mode: "dry-run"/);
  assert.match(script, /mutated: false/);
  assert.doesNotMatch(script, /console\.log\(url/);
  assert.doesNotMatch(script, /\.del\(|put\(|uploadPublicBlob/);
});
