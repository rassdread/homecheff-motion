import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  classifyMediaUrl,
  customerOwnedMediaUrl,
  isCustomerMediaPath,
  isSafeRemoteMediaUrl,
  ownedMediaReplacements,
  replaceKnownBlobUrls,
} from "./studio-media-classification";
import { customerFacingCharacter, customerFacingCharacterHealth } from "./studio-customer-facing-media";
import { resolvePreviewSrcFromUnknown } from "./instant-wizard-preview-src";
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
  assert.match(library, /contentDispositionHeader/);
  assert.doesNotMatch(library, /filename="\$\{/);
});

test("library serialization hides blob URLs behind the authenticated media route", () => {
  const serialize = readFileSync("src/server/studio-library/serialize.ts", "utf8");
  assert.match(serialize, /customerLibraryMediaUrl/);
  assert.match(serialize, /isBlobStorageUrl/);
});

test("character, library and project customer routes hide blob URLs behind authenticated media", () => {
  const characters = readFileSync("src/app/api/studio/characters/route.ts", "utf8");
  const character = readFileSync("src/app/api/studio/characters/[id]/route.ts", "utf8");
  const characterMedia = readFileSync("src/app/api/studio/characters/[id]/media/route.ts", "utf8");
  const projects = readFileSync("src/server/studio/studio-project-library.ts", "utf8");
  assert.match(characters, /customerFacingCharacter/);
  assert.match(character, /customerFacingCharacter/);
  assert.match(character, /customerFacingCharacterHealth/);
  assert.match(characterMedia, /requireActiveUser/);
  assert.match(characterMedia, /export async function HEAD/);
  assert.doesNotMatch(characterMedia, /searchParams\.get\("url"\)/);
  const characterAccess = readFileSync("src/server/studio/studio-character-access.ts", "utf8");
  assert.match(characterAccess, /isHomeCheffOwnerEmail/);
  assert.match(characterAccess, /HOMECHEFF_SERIES_CHARACTER_IDS/);
  const characterMediaStream = readFileSync("src/server/studio/customer-asset-media.ts", "utf8");
  assert.match(characterMediaStream, /studioCharacterViewerCanView/);
  assert.match(projects, /customerFacingProjectSummary/);
});

test("customer media paths stay on authenticated routes and previews can render them", () => {
  assert.equal(isCustomerMediaPath("/api/studio/characters/abc/media?kind=portrait"), true);
  assert.equal(isCustomerMediaPath("/api/studio/characters/abc"), false);
  assert.equal(
    resolvePreviewSrcFromUnknown("/api/studio/scene-images/img1/media?variant=thumb"),
    "/api/studio/scene-images/img1/media?variant=thumb",
  );
  const facing = customerFacingCharacter({
    id: "char1",
    ownerId: "owner",
    name: "Steve",
    slug: "steve",
    role: "human",
    description: "",
    personality: "",
    referenceImageUrl: "https://abc.private.blob.vercel-storage.com/studio/portrait.jpg",
    isMascot: false,
    appearanceMemory: "",
    personalityMemory: "",
    continuityNotes: "",
    defaultClothing: "",
    defaultAccessories: "",
    visualKeywords: "",
    primaryReferenceImageId: null,
    referenceNotes: 'note\n[identity:refs]\n{"version":1,"primarySetAt":null,"supporting":[{"id":"ref-1","role":"face","imageUrl":"https://abc.private.blob.vercel-storage.com/studio/ref.jpg","storageKey":"k","label":"face","uploadedAt":"2026-01-01","status":"active"}],"archive":[]}',
    identityStrength: "strong",
    continuityStrength: "strong",
    worldProfileId: null,
    worldProfile: null,
    voiceEnabled: false,
    voiceProvider: "",
    voiceProfile: "",
    voiceLanguage: "nl",
    voiceGender: "",
    voiceDescription: "",
    voiceNotes: "",
    voiceLock: false,
    voiceProfilesByLanguage: {},
    performanceEnabled: false,
    defaultSmileStrength: 70,
    defaultBlinkRate: "medium",
    defaultHeadMovement: "medium",
    defaultMouthIntensity: "medium",
    idleAnimationStyle: "none",
    performanceNotes: "",
    mouthAnimationEnabled: false,
    mouthClosedAssetUrl: "",
    mouthSmallAssetUrl: "",
    mouthMediumAssetUrl: "",
    mouthWideAssetUrl: "",
    createdAt: "",
    updatedAt: "",
  } as never);
  assert.equal(facing.referenceImageUrl, "/api/studio/characters/char1/media?kind=portrait");
  assert.match(facing.referenceNotes, /\/api\/studio\/characters\/char1\/media\?kind=reference/);
  assert.doesNotMatch(JSON.stringify(facing), /blob\.vercel-storage/);
  const health = customerFacingCharacterHealth("char1", {
    status: "needs_attention",
    score: 25,
    warnings: [],
    checks: {
      identityFilled: true,
      voiceLinked: false,
      worldLinked: false,
      primaryReferencePresent: true,
    },
    references: {
      primary: {
        id: "char1",
        imageUrl: "https://abc.private.blob.vercel-storage.com/studio/portrait.jpg",
        storageKey: "https://abc.private.blob.vercel-storage.com/studio/portrait.jpg",
        isOfficial: true,
      },
      supporting: [{
        id: "ref-1",
        role: "face",
        imageUrl: "https://abc.private.blob.vercel-storage.com/studio/ref.jpg",
        storageKey: "k",
        label: "face",
        uploadedAt: "2026-01-01",
        status: "active",
      }],
      archive: [{
        id: "ref-old",
        imageUrl: "https://abc.private.blob.vercel-storage.com/studio/old.jpg",
        storageKey: "old",
        label: "old",
        archivedAt: "2026-01-02",
        wasPrimary: true,
      }],
      humanNotes: "note",
    },
    storyUsage: null,
  });
  assert.equal(health.references.primary?.imageUrl, "/api/studio/characters/char1/media?kind=portrait");
  assert.equal(health.references.supporting[0]?.imageUrl, "/api/studio/characters/char1/media?kind=reference&refId=ref-1");
  assert.equal(health.references.archive[0]?.imageUrl, "/api/studio/characters/char1/media?kind=reference&refId=ref-old");
  assert.doesNotMatch(JSON.stringify(health), /blob\.vercel-storage/);
});

test("customer media streams reject arbitrary remote URLs", () => {
  const stream = readFileSync("src/server/studio/customer-asset-media.ts", "utf8");
  const owned = readFileSync("src/server/studio/owned-media.ts", "utf8");
  assert.match(stream, /isBlobStorageUrl/);
  assert.match(owned, /isBlobStorageUrl/);
  assert.doesNotMatch(stream, /searchParams\.get\("url"\)/);
});

test("nested customer payloads hide blob URLs in lists, storyboards and comedy exports", () => {
  const list = readFileSync("src/server/animation-projects/list-projects-handler.ts", "utf8");
  const comedy = readFileSync("src/app/api/studio/orchestrator/generative-production/route.ts", "utf8");
  const trial = readFileSync("src/app/api/studio/comedy-performance-trial/route.ts", "utf8");
  assert.match(list, /customerFacingAnimationProjectList/);
  assert.match(comedy, /streamStoredCustomerMedia/);
  assert.match(comedy, /customerFacingExportUrl/);
  assert.match(comedy, /export async function HEAD/);
  assert.doesNotMatch(comedy, /await fetch\(mediaUrl\)/);
  assert.match(trial, /streamStoredCustomerMedia/);
  assert.doesNotMatch(trial, /await fetch\(source\)/);
  const blob = "https://abc.private.blob.vercel-storage.com/studio/secret.mp4";
  const rewritten = replaceKnownBlobUrls(
    { generatedPrompt: `use ${blob} as reference`, nested: { referenceImageUrl: blob } },
    new Map([[blob, "/api/studio/characters/char1/media?kind=portrait"]]),
  ) as { generatedPrompt: string; nested: { referenceImageUrl: string } };
  assert.equal(rewritten.nested.referenceImageUrl, "/api/studio/characters/char1/media?kind=portrait");
  assert.match(rewritten.generatedPrompt, /\/api\/studio\/characters\/char1\/media\?kind=portrait/);
  assert.doesNotMatch(JSON.stringify(rewritten), /blob\.vercel-storage/);
});

test("legacy dry-run stays read-only and does not print URLs", () => {
  const script = readFileSync("scripts/fase566-private-media-dry-run.ts", "utf8");
  assert.match(script, /mode: "dry-run"/);
  assert.match(script, /mutated: false/);
  assert.doesNotMatch(script, /console\.log\(url/);
  assert.doesNotMatch(script, /\.del\(|put\(|uploadPublicBlob/);
});
