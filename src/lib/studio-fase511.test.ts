import assert from "node:assert/strict";
import test from "node:test";
import { classifyChatDirectorIntent, planChatDirectorTurn, zetKlaarIsNotPaidPermission } from "./studio-chat-director";
import { CHRISTMAS_REGGAE_VARIANTS, christmasReggaeFingerprint, threeVariantQuoteUsd } from "./studio-christmas-reggae-variants";
import { fase511MusicScenarios, lockedMusicCatalogStillCoversOneGeneration, v11TechnicalPriceHcRecheck } from "./studio-fase511-cost";
import {
  estimatedMusicUsd,
  fase511MusicAllows,
  MUSIC_GENERATION_BUDGET_USD,
  timeoutDoesNotAuthorizeRetry,
} from "./studio-fase511-music-budget";
import { localQcStatusFromFindings, scoreLocalQc } from "./studio-local-qc-verdict";
import {
  carryStandaloneMusic,
  classifyMusicAdjustment,
  classifyMusicIntent,
  musicAdjustmentNeedsGeneration,
  musicFingerprint,
  musicReuseDecision,
  staleStandaloneMusicMustNotWin,
} from "./studio-music-intent";
import { musicRightsFor } from "./studio-music-rights";
import { customerUploadLabel, presetPreviewForGroup } from "./studio-preset-labels";
import { studioPresetCards } from "./studio-preset-catalog";
import { decideMediaAccess, publicBlobUrlIsNotProofOfOwnership } from "./studio-private-media";
import { legacyUnscopedMusicMustNotAutoRestore, selectedMusicStorageKey, STUDIO_SELECTED_MUSIC_KEY } from "./studio-selected-music";
import { findLibraryCacheMatch } from "./studio-provider-audio-cache";
import { visualQcFromAnalysis } from "./studio-live-visual-qc";
import { draftFromConversation, filledTemplateHref } from "./studio-chat-production-draft";

const baseFingerprint = {
  ownerId: "owner-a",
  projectId: "project-a",
  intent: "KEEP_EXISTING_MUSIC" as const,
  source: "ai_generated",
  style: "reggae",
  genre: "reggae",
  durationSeconds: 40,
  tempoBpm: 82,
  instrumentation: "bass guitar organ",
  mood: "warm",
  instrumental: true,
  provider: "elevenlabs_music",
  model: "eleven_music",
  instructions: "instrumental reggae",
  rightsStatus: "UNVERIFIED",
};

test("changed music wish cannot reuse a stale standalone url", () => {
  const previous = musicFingerprint(baseFingerprint);
  const next = musicFingerprint({ ...baseFingerprint, intent: "GENERATE_NEW_MUSIC", style: "christmas reggae", instructions: "christmas bells" });
  const decision = musicReuseDecision({
    intent: "GENERATE_NEW_MUSIC",
    previousFingerprint: previous,
    nextFingerprint: next,
    previousOwnerId: "owner-a",
    nextOwnerId: "owner-a",
    previousProjectId: "project-a",
    nextProjectId: "project-a",
    previousStandaloneMusicUrl: "https://example.com/old.mp3",
    rightsAllowReuse: true,
    explicitKeep: false,
  });
  assert.equal(decision.reuse, false);
  assert.equal(decision.generate, true);
  assert.equal(staleStandaloneMusicMustNotWin({
    previousUrl: "https://example.com/old.mp3",
    previousFingerprint: previous,
    nextFingerprint: next,
    intent: "GENERATE_NEW_MUSIC",
  }), true);
  assert.equal(carryStandaloneMusic({
    messages: ["Ik wil juist andere muziek."],
    previousUrl: "https://example.com/old.mp3",
    previousFingerprint: previous,
    nextFingerprint: next,
    ownerId: "owner-a",
    projectId: "project-a",
  }), undefined);
});

test("explicit keep with matching fingerprint may reuse", () => {
  const fingerprint = musicFingerprint(baseFingerprint);
  const decision = musicReuseDecision({
    intent: "KEEP_EXISTING_MUSIC",
    previousFingerprint: fingerprint,
    nextFingerprint: fingerprint,
    previousOwnerId: "owner-a",
    nextOwnerId: "owner-a",
    previousProjectId: "project-a",
    nextProjectId: "project-a",
    previousStandaloneMusicUrl: "https://example.com/keep.mp3",
    rightsAllowReuse: true,
    explicitKeep: true,
  });
  assert.equal(decision.reuse, true);
});

test("music reuse stays inside owner and project", () => {
  const fingerprint = musicFingerprint(baseFingerprint);
  assert.equal(musicReuseDecision({
    intent: "KEEP_EXISTING_MUSIC",
    previousFingerprint: fingerprint,
    nextFingerprint: fingerprint,
    previousOwnerId: "owner-a",
    nextOwnerId: "owner-b",
    previousProjectId: "project-a",
    nextProjectId: "project-a",
    previousStandaloneMusicUrl: "https://example.com/keep.mp3",
    rightsAllowReuse: true,
    explicitKeep: true,
  }).reuse, false);
});

test("volume changes do not generate new music", () => {
  assert.equal(classifyMusicAdjustment("Maak de muziek zachter tijdens het praten."), "ducking");
  assert.equal(musicAdjustmentNeedsGeneration("volume"), false);
  assert.equal(classifyMusicIntent("Maak de muziek zachter tijdens het praten."), null);
  const turn = planChatDirectorTurn({ message: "Maak de muziek zachter tijdens het praten." });
  assert.equal(turn.changesMusicOnly, true);
  assert.equal(turn.paidGenerationAllowed, false);
});

test("chat offers christmas reggae choices and preparing a template is not paid", () => {
  const turn = planChatDirectorTurn({ message: "Ik wil een grappig kerstfilmpje met een beetje Caribische reggaemuziek." });
  assert.ok(turn.choices.includes("Rustige kerstreggae"));
  assert.equal(turn.paidGenerationAllowed, false);
  assert.equal(classifyChatDirectorIntent("Akkoord, zet klaar"), "accept_prepare");
  assert.equal(zetKlaarIsNotPaidPermission("Akkoord, zet klaar"), true);
  const draft = draftFromConversation(["Ik wil een video voor mijn bakkerij."]);
  assert.equal(filledTemplateHref(draft).includes("/studio/app/templates/filled"), true);
});

test("three christmas variants are distinct and priced separately", () => {
  assert.equal(CHRISTMAS_REGGAE_VARIANTS.length, 3);
  assert.equal(new Set(CHRISTMAS_REGGAE_VARIANTS.map((item) => item.prompt)).size, 3);
  assert.equal(estimatedMusicUsd(42), 0.105);
  assert.equal(threeVariantQuoteUsd(), 0.315);
  assert.ok(threeVariantQuoteUsd() < MUSIC_GENERATION_BUDGET_USD);
  const fingerprints = CHRISTMAS_REGGAE_VARIANTS.map((variant) => christmasReggaeFingerprint({ ownerId: "o", projectId: "p", variant }));
  assert.equal(new Set(fingerprints).size, 3);
});

test("music budget stays closed until released and a timeout is not a retry", () => {
  const closed = fase511MusicAllows({ rows: [], nextUsd: 0.105, released: false });
  assert.equal(closed.allowed, false);
  assert.equal(closed.reason, "budget_not_released");
  const open = fase511MusicAllows({ rows: [], nextUsd: 0.105, released: true });
  assert.equal(open.allowed, true);
  const fourth = fase511MusicAllows({
    rows: [1, 2, 3].map((index) => ({
      purpose: `v${index}`,
      estimatedUsd: 0.105,
      reservedUsd: 0,
      measuredUsd: 0.105,
      actualUsd: 0.105,
      result: "ok" as const,
      at: "",
    })),
    nextUsd: 0.105,
    released: true,
  });
  assert.equal(fourth.allowed, false);
  assert.equal(timeoutDoesNotAuthorizeRetry(), true);
  const higher = fase511MusicAllows({ rows: [], nextUsd: 0.105, released: true, currentPricePerMinute: 0.2 });
  assert.equal(higher.reason, "price_higher_than_quoted");
});

test("library cache does not match music by mood alone", () => {
  const miss = findLibraryCacheMatch(
    [{
      id: "m1",
      kind: "music",
      name: "old garden reggae",
      category: "reggae",
      mood: "warm",
      energy: "medium",
      audioUrl: "https://cdn.example.com/m.mp3",
      storageKey: "k",
      durationSeconds: 35,
      createdAt: "",
    }],
    { kind: "music", prompt: "christmas reggae with sleigh bells", mood: "warm", durationSeconds: 42 },
  );
  assert.equal(miss.hit, false);
});

test("tiktok music stays out of downloadable standalone files", () => {
  assert.equal(musicRightsFor("tiktok_cml").bakeIntoDownloadableMp4, false);
  assert.equal(musicRightsFor("ai_generated").notesNl.includes("UNVERIFIED") || musicRightsFor("ai_generated").notesNl.includes("abonnement"), true);
});

test("uncertain qc never becomes pass", () => {
  assert.equal(localQcStatusFromFindings([{ id: "x", verdict: "needs_human", note: "kijk" }]), "NEEDS_HUMAN_REVIEW");
  assert.equal(localQcStatusFromFindings([]), "NOT_RUN");
  const findings = visualQcFromAnalysis({
    shotId: "count",
    expectedHumans: 1,
    expectedProductCount: 5,
    hangingBallCount: 8,
    hangingBallConfident: false,
    ocr: [],
    detections: [{ label: "person", confidence: 0.9, box: { x: 0, y: 0, width: 0.4, height: 0.7 } }],
  });
  assert.notEqual(localQcStatusFromFindings(findings), "PASS");
  const score = scoreLocalQc([
    { approved: true, status: "NEEDS_HUMAN_REVIEW" },
    { approved: false, status: "FAIL" },
  ], "local");
  assert.equal(score.costUsd, 0);
  assert.equal(score.uncertainRate, 0.5);
});

test("preset cards hide technical upload fields and keep paid render closed", () => {
  const cards = studioPresetCards();
  assert.ok(cards.length >= 70);
  assert.equal(cards.every((card) => card.startsPaidRender === false), true);
  assert.equal(cards.some((card) => card.requiredUploads.includes("football_outfit")), false);
  assert.equal(customerUploadLabel("person"), "Jouw foto");
  assert.ok(presetPreviewForGroup("business").startsWith("/"));
});

test("unscoped remembered music is not restored automatically", () => {
  assert.equal(legacyUnscopedMusicMustNotAutoRestore(), true);
  const a = selectedMusicStorageKey(STUDIO_SELECTED_MUSIC_KEY, { ownerId: "owner-a", sessionId: "s1" });
  const b = selectedMusicStorageKey(STUDIO_SELECTED_MUSIC_KEY, { ownerId: "owner-b", sessionId: "s1" });
  const c = selectedMusicStorageKey(STUDIO_SELECTED_MUSIC_KEY, { ownerId: "owner-a", sessionId: "s2" });
  assert.notEqual(a, STUDIO_SELECTED_MUSIC_KEY);
  assert.notEqual(a, b);
  assert.notEqual(a, c);
});

test("private media access fails closed across customers", () => {
  assert.equal(decideMediaAccess({
    ownerId: "a",
    requesterId: "b",
    projectId: "p1",
    requestedProjectId: "p1",
  }).allowed, false);
  assert.equal(decideMediaAccess({
    ownerId: "a",
    requesterId: null,
    projectId: "p1",
    requestedProjectId: "p1",
  }).reason, "missing_auth");
  assert.equal(publicBlobUrlIsNotProofOfOwnership("https://it3xt8um5uqzpebe.public.blob.vercel-storage.com/x.mp4"), true);
});

test("customer music scenarios keep prices inactive and count three variants", () => {
  const scenarios = fase511MusicScenarios();
  assert.equal(scenarios.length, 7);
  assert.equal(scenarios.every((item) => item.pricesActivated === false), true);
  assert.ok(scenarios.find((item) => item.id === "C")!.providerUsd > scenarios.find((item) => item.id === "B")!.providerUsd);
  assert.equal(lockedMusicCatalogStillCoversOneGeneration(), true);
  assert.ok(v11TechnicalPriceHcRecheck() > 0);
});
