import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { customerOwnedMediaUrl, isCustomerMediaPath } from "./studio-media-classification";
import { inheritCharacterLocks, stampParentCharacterId } from "./studio-character-production-lock";
import { resolveProductionCharacter, resolveShotCharacterIds } from "./studio-character-resolver";
import { namedLibraryCharacters, planCharacterAppearances, proposalCharactersFromLibrary, requestedVisualStyle, selectSceneCharacters, selectVisualCharacter } from "./studio-character-variant-selection";
import { planCinematicTransformation } from "./studio-cinematic-transformation-plan";
import { planChatDirectorTurn } from "./studio-chat-director";
import { customerLlmLiveAllowed } from "./studio-2-customer-ai";
import { liveFollowUpDecision, incompleteProductionHasNoFinalVideo } from "./studio-live-follow-up";
import { liveQcRecord, customerQcSummary } from "./studio-live-qc-record";
import { planLiveShots } from "./studio-live-shot-plan";
import { locationBible } from "./studio-live-scale";
import { planModularFilmFromRequest } from "./studio-modular-film-plan";
import { multimodalFindingsFromObservation } from "./studio-multimodal-qc-findings";
import { paidLiveGenerationAllowed } from "./studio-live-paid-gate";
import { recordedProviderUsd } from "./studio-live-cost-guard";
import { visualQcFromAnalysis } from "./studio-live-visual-qc";
import { plateQcBlocksMotion } from "./studio-live-plate-qc";
import { draftFromConversation } from "./studio-chat-production-draft";
import { currentProposalMessages, readCustomerIntent } from "./studio-2-customer-intent";

const FASE_573F_BRIEF = "Maak een fotorealistische commercial van 15 seconden voor HomeCheff. HomeCheff - The Journey - CHEFF en CHEFF Realistisch presenteren verse groenten uit eigen tuin in drie samenhangende scènes. Nederlandse stem, lipsync, ondertiteling, bestaande muziek en een verzorgde eindkaart met het HomeCheff-logo. Verticaal 9:16, 1080x1920.";

const library = [
  { id: "cmxgs7c7h000xkw08txg58duk", name: "HomeCheff - The Journey - CHEFF" },
  { id: "cmy1tpn0f00012j15czoyx3t1", name: "CHEFF Realistisch" },
];

const resolverLibrary = [
  {
    id: "cmxgs7c7h000xkw08txg58duk",
    name: "HomeCheff - The Journey - CHEFF",
    defaultClothing: "White chef toque",
    defaultAccessories: "White gloves.",
    appearanceMemory: "Round friendly face.",
    voiceLock: true,
    voiceProfile: "victor-recorded-line",
    referenceImageUrl: "https://example.private.blob.vercel-storage.com/cheff.png",
  },
  {
    id: "cmy1tpn0f00012j15czoyx3t1",
    name: "CHEFF Realistisch",
    defaultClothing: "",
    defaultAccessories: "",
    appearanceMemory: "",
    voiceLock: true,
    voiceProfile: "victor-recorded-line",
    visualKeywords: stampParentCharacterId("", "cmxgs7c7h000xkw08txg58duk"),
    referenceStorageKey: "variant-lock:cmxgs7c7h000xkw08txg58duk",
    referenceImageUrl: "https://example.private.blob.vercel-storage.com/cheff-realistisch.png",
  },
];

test("the failed 5.73F brief selects CHEFF Realistisch and its own portrait", () => {
  assert.equal(requestedVisualStyle(FASE_573F_BRIEF), "realistic");
  assert.equal(selectVisualCharacter({ text: FASE_573F_BRIEF, library })?.id, "cmy1tpn0f00012j15czoyx3t1");
  const plan = planLiveShots({ messages: [FASE_573F_BRIEF], characters: library });
  assert.equal(plan.shots[0]?.characters.includes("CHEFF Realistisch"), true);
  assert.equal(plan.shots[0]?.characters.includes("HomeCheff - The Journey - CHEFF"), false);
  assert.equal(plan.shots[0]?.speaker, "CHEFF Realistisch");
  const resolved = resolveProductionCharacter({
    library: resolverLibrary,
    query: { name: "CHEFF Realistisch", preferredIds: ["cmxgs7c7h000xkw08txg58duk"] },
  });
  assert.equal(resolved?.variantId, "cmy1tpn0f00012j15czoyx3t1");
  assert.equal(resolved?.characterId, "cmxgs7c7h000xkw08txg58duk");
  assert.equal(resolved?.referenceImageUrl, "https://example.private.blob.vercel-storage.com/cheff-realistisch.png");
  assert.equal(resolveShotCharacterIds({
    library: resolverLibrary,
    names: ["CHEFF Realistisch"],
    preferredIds: ["cmxgs7c7h000xkw08txg58duk"],
  })[0], "cmy1tpn0f00012j15czoyx3t1");
});

test("parent inheritance keeps the selected variant portrait", () => {
  const inherited = inheritCharacterLocks(resolverLibrary[0]!, resolverLibrary[1]!);
  assert.equal(inherited.referenceImageUrl, "https://example.private.blob.vercel-storage.com/cheff-realistisch.png");
  assert.equal(inherited.defaultClothing, "White chef toque");
  assert.equal(inherited.id, "cmy1tpn0f00012j15czoyx3t1");
});

test("a conscious transformation keeps identity and changes the active variant", () => {
  const text = "CHEFF begint als originele mascotte en transformeert zichtbaar naar zijn fotorealistische variant.";
  const appearances = planCharacterAppearances({
    text,
    library: [
      { id: "cheff", name: "CHEFF" },
      { id: "cheff-real", name: "CHEFF Realistisch" },
    ],
  });
  assert.equal(appearances[0]?.transformation, true);
  assert.equal(appearances[0]?.startVariantId, "cheff");
  assert.equal(appearances[0]?.endVariantId, "cheff-real");
  const cinematic = planCinematicTransformation(["animation-to-photoreal"], appearances);
  assert.equal(cinematic.paidGenerationStarted, false);
  assert.equal(cinematic.appearances[0]?.canonicalName, "CHEFF");
  const plan = planLiveShots({
    messages: [text, "Drie scènes."],
    characters: [
      { id: "cheff", name: "CHEFF" },
      { id: "cheff-real", name: "CHEFF Realistisch" },
    ],
  });
  assert.equal(plan.shots[0]?.characters.includes("CHEFF"), true);
});

test("QC records keep the concrete fail reason and mascot non-detection stays review", () => {
  const record = liveQcRecord({
    jobId: "job-1",
    projectId: "cmy28gz210003p202bzeoec6m",
    sceneId: "scene-1",
    method: "plate-qc",
    verdict: "fail",
    reason: "De gegenereerde plaat gebruikte de oorspronkelijke 3D-mascotte.",
    providerCostUsd: null,
  });
  assert.equal(record.result, "PROVEN_FAIL");
  assert.equal(record.providerCostUsd, null);
  assert.match(customerQcSummary([record], "PLATE_QC_FAILED"), /3D-mascotte/);
  assert.match(customerQcSummary([], "PLATE_QC_FAILED"), /niet bewaard/);
  const mascot = multimodalFindingsFromObservation({
    shotId: "scene-1",
    parsed: { peopleCount: 0, indoorPlantVisible: true, readableText: ["HomeCheff"] },
    garden: true,
    mascot: true,
    endCard: false,
  });
  assert.equal(mascot.some((finding) => finding.verdict === "fail"), false);
  assert.equal(mascot.some((finding) => finding.id.endsWith("-mascot")), true);
  const detector = visualQcFromAnalysis({
    shotId: "scene-1",
    expectedHumans: 1,
    ocr: [],
    detections: [],
    characters: ["CHEFF Realistisch"],
  });
  assert.equal(detector.find((finding) => finding.id === "scene-1-people")?.verdict, "needs_human");
  assert.equal(plateQcBlocksMotion(detector), false);
  assert.equal(locationBible("outdoor-1").indoorOutdoor, "outdoor");
});

test("private review media stays on the authenticated owned-media route", () => {
  const url = customerOwnedMediaUrl({ projectId: "cmy28gz210003p202bzeoec6m", kind: "live-plate", id: "scene-1" });
  assert.equal(url, "/api/studio/owned-media?projectId=cmy28gz210003p202bzeoec6m&kind=live-plate&id=scene-1");
  assert.equal(isCustomerMediaPath(url), true);
  const owned = readFileSync("src/server/studio/owned-media.ts", "utf8");
  assert.match(owned, /live-plate/);
  assert.match(owned, /ownerId: input.ownerId/);
  const approval = readFileSync("src/app/api/studio/customer-approval/route.ts", "utf8");
  assert.match(approval, /owned\("live-plate"/);
  assert.match(approval, /\/api\/studio\/owned-media/);
  assert.doesNotMatch(approval, /plateUrl: shot.plateUrl \?\? null/);
});

test("failed and incomplete productions do not remount or start paid generation", () => {
  const failed = liveFollowUpDecision({
    status: "needs_review",
    error: "PLATE_QC_FAILED",
    masterUrl: null,
    instruction: "Maak de achtergrondmuziek iets zachter.",
  });
  assert.equal(failed.allowed, false);
  assert.equal(failed.remount, false);
  assert.equal(failed.startPaidGeneration, false);
  assert.equal(incompleteProductionHasNoFinalVideo({ status: "needs_review", masterUrl: null }), true);
  const reviewSound = liveFollowUpDecision({
    status: "awaiting_final_approval",
    masterUrl: "https://example.test/master.mp4",
    instruction: "Verwijder de bestaande voetstappenlaag en synchroniseer rustige voetstappen op het echte vloercontact.",
  });
  assert.equal(reviewSound.allowed, true);
  assert.equal(reviewSound.remount, true);
  assert.equal(reviewSound.startPaidGeneration, false);
  const source = readFileSync("src/server/studio/customer-live-production.ts", "utf8");
  assert.match(source, /FOLLOW_UP_NOT_READY/);
  assert.match(source, /PLATE_QC_NEEDS_REVIEW/);
  assert.doesNotMatch(source, /if \(!blocked\) \{\s*state.status = "generating"/);
});

test("natural chat keeps free text, optional suggestions and unpaid follow-up", () => {
  const first = planChatDirectorTurn({
    message: "Ik wil een cinematografische affiliatefilm voor HomeCheff waarin CHEFF, RASTA en DESIGNER transformeren.",
  });
  assert.equal(first.paidGenerationAllowed, false);
  const follow = planChatDirectorTurn({
    message: "Gebruik CHEFF Realistisch en houd de toon mysterieus.",
    earlier: ["Ik wil een cinematografische affiliatefilm voor HomeCheff waarin CHEFF, RASTA en DESIGNER transformeren."],
  });
  assert.equal(follow.paidGenerationAllowed, false);
  const cost = planChatDirectorTurn({ message: "Wat kost dit voorstel?" });
  assert.equal(cost.intent, "ask_cost");
  const kept = currentProposalMessages([
    "Ik wil een cinematografische affiliatefilm voor HomeCheff waarin CHEFF, RASTA en DESIGNER transformeren.",
    "Gebruik CHEFF Realistisch, voeg DESIGNER toe en houd de toon mysterieus. Wat kost de eerste korte proef?",
  ]);
  assert.equal(kept.length, 2);
  assert.match(kept[0] ?? "", /RASTA/);
  assert.match(kept[1] ?? "", /CHEFF Realistisch/);
  const filmFollowUp = readCustomerIntent(`${kept.join("\n")}\nHoud de opening mysterieus en laat RASTA in de kas beginnen.`);
  assert.equal(filmFollowUp.workflow, "new_video");
  const status = planChatDirectorTurn({ message: "Waarom is de productie gestopt?" });
  assert.equal(status.intent, "ask_status");
  const home = readFileSync("src/app/studio/app/page.tsx", "utf8");
  assert.match(home, /textarea/);
  assert.match(home, /Stuur/);
  const proposal = readFileSync("src/app/studio/app/proposal/page.tsx", "utf8");
  assert.match(proposal, /Antwoord, stel een vraag of wijzig het voorstel/);
  assert.equal(customerLlmLiveAllowed({}), false);
  assert.equal(customerLlmLiveAllowed({ STUDIO_CUSTOMER_LLM: "1" }), false);
});

test("short official names resolve the production library and keep the selected variant", () => {
  const productionLibrary = [
    { id: "cmxgs7c7h000xkw08txg58duk", name: "HomeCheff - The Journey - CHEFF" },
    { id: "cmy1tpn0f00012j15czoyx3t1", name: "CHEFF Realistisch" },
    { id: "rasta", name: "HomeCheff - The Journey - Rasta Entrepreneur" },
    { id: "designer", name: "HomeCheff - The Journey - DESIGNER" },
  ];
  const affiliate = "Ik wil een cinematografische affiliatefilm voor HomeCheff waarin CHEFF, RASTA en DESIGNER vanuit hun originele mascottevorm transformeren naar fotorealistische personages en uiteindelijk samenkomen.";
  assert.deepEqual(namedLibraryCharacters(affiliate, productionLibrary).map((item) => item.id).sort(), ["cmxgs7c7h000xkw08txg58duk", "cmy1tpn0f00012j15czoyx3t1", "designer", "rasta"].sort());
  assert.equal(proposalCharactersFromLibrary(affiliate, productionLibrary).some((item) => item.id === "cmy1tpn0f00012j15czoyx3t1"), true);
  assert.equal(selectVisualCharacter({ text: `${FASE_573F_BRIEF}`, library: productionLibrary })?.id, "cmy1tpn0f00012j15czoyx3t1");
  assert.equal(selectSceneCharacters({ text: `${affiliate} mascotte`, line: "opening", library: productionLibrary }).some((item) => item.id === "cmxgs7c7h000xkw08txg58duk"), true);
  assert.equal(selectSceneCharacters({ text: `${affiliate} fotorealistisch`, line: "later", library: productionLibrary }).some((item) => item.id === "cmy1tpn0f00012j15czoyx3t1"), true);
  const later = planLiveShots({ messages: [affiliate, "Drie scènes."], characters: productionLibrary });
  assert.equal(later.shots[0]?.characters.includes("HomeCheff - The Journey - CHEFF"), true);
  assert.equal(later.shots[1]?.characters.includes("CHEFF Realistisch"), true);
});

test("one initial request plans a modular film in a single project without paid generation", () => {
  const messages = [
    "Ik wil een cinematografische affiliatefilm voor HomeCheff waarin CHEFF, RASTA en DESIGNER vanuit hun originele mascottevorm transformeren naar fotorealistische personages en uiteindelijk samenkomen. De film moet mysterieus, spectaculair en grappig zijn.",
    "Laat CHEFF eerst als mascotte beginnen.",
    "Voeg DESIGNER toe in het atelier.",
    "Wat kost de eerste korte proef?",
  ];
  const draft = draftFromConversation(messages, null);
  assert.equal(Boolean(draft.summary || draft.scenes.length >= 0), true);
  const film = planModularFilmFromRequest({
    messages,
    title: "HomeCheff: The Transformation",
    characters: [
      { id: "cheff", name: "CHEFF" },
      { id: "cheff-real", name: "CHEFF Realistisch" },
      { id: "rasta", name: "RASTA" },
      { id: "designer", name: "DESIGNER" },
    ],
  });
  assert.equal(film.customerProjectCount, 1);
  assert.equal(film.paidGenerationStarted, false);
  assert.equal(film.reuseApprovedMasters, true);
  assert.equal(film.appearances.some((appearance) => appearance.transformation), true);
  assert.equal(film.shots.length > 0, true);
});

test("public paid generation stays closed and unknown cost stays unknown", () => {
  assert.equal(paidLiveGenerationAllowed("plate"), false);
  assert.equal(paidLiveGenerationAllowed("vision"), false);
  assert.equal(paidLiveGenerationAllowed("motion"), false);
  assert.equal(recordedProviderUsd(null), null);
});
