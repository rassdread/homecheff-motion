import assert from "node:assert/strict";
import test from "node:test";
import {
  blobPathnameFromUrl,
  canStudioDeleteBlobUrl,
  decidePublicMediaRevocation,
  isMarketplacePublicMediaPath,
} from "./cross-platform-media-protection";

const listingUrl =
  "https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/uploads/ca2519af-52da-49f0-932a-d49faeef6536-IMG_6911-oHT0Utvpt03lTcKdtFjzp9LUuOBN6z.jpeg";

test("marketplace listing uploads are public marketplace media", () => {
  assert.equal(blobPathnameFromUrl(listingUrl)?.startsWith("uploads/"), true);
  assert.equal(isMarketplacePublicMediaPath("uploads/listing.jpeg"), true);
  assert.equal(isMarketplacePublicMediaPath("studio/private.mp4"), false);
});

test("revocation stays blocked until Marketplace, Growth and Studio references are audited", () => {
  const decision = decidePublicMediaRevocation({
    pathname: "studio/orphan.mp4",
    refs: { marketplaceHits: 0, growthHits: 0, studioHits: 0 },
    crossPlatformAuditCompleted: false,
  });
  assert.equal(decision.allowed, false);
  assert.equal(decision.reason, "missing_cross_platform_audit");
});

test("a Marketplace listing reference blocks public revocation even when Studio sees no hit", () => {
  const decision = decidePublicMediaRevocation({
    pathname: "uploads/ca2519af-52da-49f0-932a-d49faeef6536-IMG_6911-oHT0Utvpt03lTcKdtFjzp9LUuOBN6z.jpeg",
    refs: { marketplaceHits: 1, growthHits: 0, studioHits: 0 },
    crossPlatformAuditCompleted: true,
  });
  assert.equal(decision.allowed, false);
  assert.equal(decision.reason, "marketplace_reference");
});

test("uploads stay protected as a Marketplace prefix even if a stale audit reports zero hits", () => {
  const decision = decidePublicMediaRevocation({
    pathname: "uploads/f70a0eb4-0f5d-45db-adde-b1aaaf057b9b-design-studio.png",
    refs: { marketplaceHits: 0, growthHits: 0, studioHits: 0 },
    crossPlatformAuditCompleted: true,
  });
  assert.equal(decision.allowed, false);
  assert.equal(decision.reason, "marketplace_public_prefix");
});

test("Growth and Studio references also block revocation", () => {
  assert.equal(
    decidePublicMediaRevocation({
      pathname: "growth/logo.png",
      refs: { marketplaceHits: 0, growthHits: 1, studioHits: 0 },
      crossPlatformAuditCompleted: true,
    }).reason,
    "growth_reference",
  );
  assert.equal(
    decidePublicMediaRevocation({
      pathname: "studio/project.mp4",
      refs: { marketplaceHits: 0, growthHits: 0, studioHits: 2 },
      crossPlatformAuditCompleted: true,
    }).reason,
    "studio_reference",
  );
});

test("Studio runtime cleanup refuses Marketplace public blob URLs", () => {
  assert.equal(canStudioDeleteBlobUrl(listingUrl), false);
  assert.equal(
    canStudioDeleteBlobUrl("https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/studio/project.mp4"),
    true,
  );
});

test("an unreferenced Studio leftover can still be considered after a full cross-platform audit", () => {
  const decision = decidePublicMediaRevocation({
    pathname: "studio/unreferenced-leftover.mp4",
    refs: { marketplaceHits: 0, growthHits: 0, studioHits: 0 },
    crossPlatformAuditCompleted: true,
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.reason, "unreferenced_studio_candidate");
});
