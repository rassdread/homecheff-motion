import assert from "node:assert/strict";
import test from "node:test";
import { carryForwardConcept, createProductionSessionId, emptyProductionConcept, isolateOwnerConcept, productionStorageKey, staleServerResponseIgnored, titlesAreNotIdentity } from "./studio-production-session";
import { chatDraftStorageKey, draftFromConversation, filledTemplateHref } from "./studio-chat-production-draft";
import { draftKey } from "./studio-2-customer-draft";
import { generationFingerprint, musicChangeDoesNotRegenPictures, reuseAllowedForLayer } from "./studio-generation-fingerprint";
import { preGenerationQc } from "./studio-pre-generation-qc";
import { selectReferencesForRoles } from "./studio-reference-roles";
import { spatialIntersectionQc } from "./studio-spatial-intersection-qc";
import { visualQcFromAnalysis } from "./studio-live-visual-qc";
import { episode3V10DuplicateCommercialScenes, episode3V10PlannedSeconds, episode3V10UsesRejectedHandover, EPISODE_3_V10_SHOTS } from "./studio-episode-3-v10-concept";
import { streetViewIds, VLAARDINGEN_SPATIAL_DESCRIPTION } from "./studio-location-spatial-notes";
import { episode3StreetViewStaysLocal, streetViewForbiddenInProviderPayload } from "./studio-episode-3-demy-references";
import { classifyCostCause, fase510CostBreakdown, fase510RepairRate } from "./studio-fase510-cost";
import { christmasLogicAllowed } from "./studio-chat-production-draft";
import { customerThreadStorageKey } from "./studio-2-customer-intent";
import { homePromptStorageKey } from "./studio-2-library";
import { repairBudgetExceeded } from "./studio-live-repair";
import { estimateChatConversationCost } from "./studio-chat-creative";
import { adaptLiveShotDurations } from "@/server/studio/live-montage-job";
import { planLiveSubtitleCues } from "./studio-live-subtitles";
import { EPISODE_3_V10_COMMERCIAL_VO } from "./studio-episode-3-v10-concept";

test("new productions get isolated storage and titles are not identity", () => {
  const a = createProductionSessionId(() => "session-a");
  const b = createProductionSessionId(() => "session-b");
  assert.notEqual(productionStorageKey({ ownerId: "owner-1", sessionId: a }, "chat"), productionStorageKey({ ownerId: "owner-1", sessionId: b }, "chat"));
  assert.notEqual(chatDraftStorageKey({ ownerId: "owner-1", sessionId: a }), chatDraftStorageKey({ ownerId: "owner-2", sessionId: a }));
  assert.notEqual(chatDraftStorageKey({ ownerId: "owner-1", projectId: "p1" }), chatDraftStorageKey({ ownerId: "owner-1", projectId: "p2" }));
  assert.notEqual(draftKey(null, null, a), draftKey(null, null, b));
  assert.equal(titlesAreNotIdentity({ title: "Bakkerij" }, { title: "Bakkerij" }), true);
  assert.notEqual(homePromptStorageKey("session-a"), homePromptStorageKey("session-b"));
  assert.notEqual(customerThreadStorageKey(null, "session-a"), customerThreadStorageKey(null, "session-b"));
  assert.equal(customerThreadStorageKey("project-1"), "hc-studio-customer-thread:project-1");
});

test("new project starts clean and sequel keeps only selected identity", () => {
  const previous = {
    ...emptyProductionConcept({ ownerId: "owner-1", sessionId: "s1" }),
    title: "Kerst",
    characters: ["Sergio"],
    voices: ["Sergio"],
    clothing: "wintertrui",
    music: "reggae",
    christmasTheme: true,
    homecheffCast: true,
    locations: ["woonkamer"],
  };
  const fresh = carryForwardConcept({ intent: "new", previous, ownerId: "owner-1", sessionId: "s2" });
  assert.deepEqual(fresh.characters, []);
  assert.equal(fresh.music, null);
  assert.equal(fresh.christmasTheme, false);
  const sequel = carryForwardConcept({ intent: "sequel", previous, ownerId: "owner-1", sessionId: "s3" });
  assert.deepEqual(sequel.characters, ["Sergio"]);
  assert.equal(sequel.clothing, null);
  assert.equal(sequel.music, null);
  assert.equal(isolateOwnerConcept("owner-2", previous), null);
  assert.equal(staleServerResponseIgnored({ expectedProjectId: "p1", expectedSessionId: "s2", responseProjectId: "p9", responseSessionId: "s2" }), true);
});

test("reference roles keep group photos and street view out of face payloads", () => {
  const selected = selectReferencesForRoles({
    ownerId: "owner-1",
    need: { shotId: "face", roles: ["face"], allowGroupComposition: false },
    library: [
      { id: "group", ownerId: "owner-1", fileName: "group.png", roles: ["face", "clothing", "composition"], localOnly: false, rejected: false, approved: true, groupPhoto: true, streetView: false, cropAvailable: false },
      { id: "face", ownerId: "owner-1", fileName: "face.jpg", roles: ["face", "identity"], localOnly: false, rejected: false, approved: true, groupPhoto: false, streetView: false, cropAvailable: true },
      { id: "sv", ownerId: "owner-1", fileName: "street.jpg", roles: ["location"], localOnly: true, rejected: false, approved: true, groupPhoto: false, streetView: true, cropAvailable: false },
      { id: "bad", ownerId: "owner-1", fileName: "handover.png", roles: ["continuity"], localOnly: false, rejected: true, approved: false, groupPhoto: false, streetView: false, cropAvailable: false },
    ],
  });
  assert.equal(selected.delivered.some((item) => item.id === "group"), false);
  assert.equal(selected.delivered.some((item) => item.id === "face"), true);
  const location = selectReferencesForRoles({
    ownerId: "owner-1",
    need: { shotId: "stall", roles: ["location"], allowGroupComposition: false },
    library: [{ id: "sv", ownerId: "owner-1", fileName: "street.jpg", roles: ["location"], localOnly: true, rejected: false, approved: true, groupPhoto: false, streetView: true, cropAvailable: false }],
  });
  assert.equal(location.delivered.length, 0);
  assert.equal(location.localOnly[0]?.id, "sv");
});

test("filename reuse is insufficient and music changes keep pictures", () => {
  const base = {
    ownerId: "o",
    projectId: "p",
    version: 10,
    shotId: "s1",
    layer: "picture" as const,
    prompt: "winter",
    characters: ["Sergio"],
    clothing: ["halfzip"],
    location: "living-room",
    products: ["bag"],
    referenceIds: ["face"],
    referenceVersions: ["v1"],
    model: "image",
    settings: { size: "1024x1536" },
  };
  const first = generationFingerprint(base);
  const renamed = generationFingerprint({ ...base, prompt: "winter other clothes" });
  assert.notEqual(first, renamed);
  assert.equal(reuseAllowedForLayer({ layer: "picture", previousFingerprint: first, nextFingerprint: first, existingFileName: "s1.png", changedLayers: ["music"] }), true);
  assert.equal(musicChangeDoesNotRegenPictures(["music"]), true);
});

test("pre-generation QC blocks foreign owners, rejected refs and street view stays local", () => {
  const fingerprintInput = {
    ownerId: "o1",
    projectId: "p1",
    version: 10,
    shotId: "ep3-flashback-stall",
    layer: "picture" as const,
    prompt: "stall",
    characters: ["Sergio"],
    clothing: ["halfzip"],
    location: "vlaardingen",
    products: [],
    referenceIds: ["stall"],
    referenceVersions: ["1"],
    model: "image",
    settings: {},
  };
  const blocked = preGenerationQc({
    ownerId: "o1",
    projectOwnerId: "o2",
    projectId: "p1",
    expectedProjectId: "p1",
    version: 10,
    expectedVersion: 10,
    shotId: "ep3-flashback-stall",
    expectedShotId: "ep3-flashback-stall",
    characters: ["Sergio"],
    expectedCharacters: ["Sergio"],
    clothing: ["halfzip"],
    expectedClothing: ["halfzip"],
    location: "vlaardingen",
    expectedLocation: "vlaardingen",
    allowedLogos: [],
    requestedLogos: [],
    references: [{ id: "stall", ownerId: "o1", fileName: "stall.jpg", roles: ["location"], localOnly: false, rejected: false, approved: true, groupPhoto: false, streetView: false, cropAvailable: false }],
    requiredReferenceIds: ["stall"],
    prompt: "stall",
    contradictory: [],
    staleFiles: [],
    rightsOk: true,
    budgetRemainingUsd: 1,
    estimatedUsd: 0.12,
    consentOk: true,
    streetViewIds: streetViewIds(),
    fingerprintInput,
  });
  assert.equal(blocked.ok, false);
  const street = preGenerationQc({
    ownerId: "o1",
    projectOwnerId: "o1",
    projectId: "p1",
    expectedProjectId: "p1",
    version: 10,
    expectedVersion: 10,
    shotId: "ep3-flashback-stall",
    expectedShotId: "ep3-flashback-stall",
    characters: ["Sergio"],
    expectedCharacters: ["Sergio"],
    clothing: ["halfzip"],
    expectedClothing: ["halfzip"],
    location: "vlaardingen",
    expectedLocation: "vlaardingen",
    allowedLogos: [],
    requestedLogos: [],
    references: [{ id: "street-view-praxis-front", ownerId: "o1", fileName: "street-view-praxis-front.jpg", roles: ["location"], localOnly: true, rejected: false, approved: true, groupPhoto: false, streetView: true, cropAvailable: false }],
    requiredReferenceIds: ["street-view-praxis-front"],
    prompt: "stall",
    contradictory: [],
    staleFiles: [],
    rightsOk: true,
    budgetRemainingUsd: 1,
    estimatedUsd: 0.12,
    consentOk: true,
    streetViewIds: streetViewIds(),
    fingerprintInput,
  });
  assert.equal(street.repaired.some((item) => item.startsWith("street_view_kept_local")), true);
  assert.equal(streetViewForbiddenInProviderPayload(["street-view-praxis-front"]), true);
  assert.equal(episode3StreetViewStaysLocal(), true);
  assert.equal(VLAARDINGEN_SPATIAL_DESCRIPTION.streetViewToProvider, false);
});

test("spatial QC fails rejected wall intersection and never passes uncertainty", () => {
  const rejected = spatialIntersectionQc({ shotId: "ep3-flashback-handover", rejectedAsset: true });
  assert.equal(rejected[0]?.verdict, "fail");
  const uncertain = visualQcFromAnalysis({
    shotId: "ep3-flashback-demy",
    expectedHumans: 1,
    ocr: [],
    detections: [{ label: "person", confidence: 0.9, box: { x: 0.2, y: 0.2, width: 0.3, height: 0.6 } }],
  });
  assert.equal(uncertain.some((finding) => finding.id.endsWith("-spatial") && finding.verdict === "pass"), false);
});

test("v10 plan drops rejected handover and duplicate commercial scenes", () => {
  assert.equal(episode3V10UsesRejectedHandover(EPISODE_3_V10_SHOTS.map((shot) => shot.plateId)), false);
  assert.equal(episode3V10DuplicateCommercialScenes(EPISODE_3_V10_SHOTS.map((shot) => shot.id)), false);
  assert.equal(EPISODE_3_V10_SHOTS.some((shot) => shot.id === "ep3-flashback-bag-hold" && shot.plateId === "ep3-sergio"), false);
  assert.ok(episode3V10PlannedSeconds() >= 36 && episode3V10PlannedSeconds() <= 42);
  const adapted = adaptLiveShotDurations(EPISODE_3_V10_SHOTS.map((shot) => ({
    id: shot.id,
    seconds: shot.seconds,
    speaker: shot.speechFrom === "commercial" ? "Emma" : shot.speechFrom ? "cast" : null,
    speech: shot.speechFrom ? "line" : null,
    subtitle: shot.subtitle ?? null,
    speechSeconds: shot.speechFrom === "commercial" ? 5.76 : shot.speechFrom ? 1.2 : undefined,
    lipsync: false,
    offScreen: !shot.speechFrom || shot.speechFrom === "commercial",
    prompt: shot.id,
    characters: [],
  })));
  assert.equal(adapted.reduce((sum, shot) => sum + shot.seconds, 0) <= 42, true);
  const cues = planLiveSubtitleCues([{
    id: "ep3-flashback-product",
    seconds: 2,
    speaker: "Emma",
    speech: EPISODE_3_V10_COMMERCIAL_VO,
    subtitle: EPISODE_3_V10_COMMERCIAL_VO,
    speechSeconds: 5.76,
    offScreen: true,
  }]);
  assert.equal(cues.some((cue) => /Sweet & Salt/.test(cue.text)), true);
});

test("generic customer flows stay isolated from christmas and kapsalon defaults", () => {
  const cases = [
    "Ik heb een bakkerij en wil meer klanten.",
    "Ik heb een restaurant en wil een gezellige video.",
    "Ik heb een kapsalon en wil een grappige video.",
    "Ik heb een tuinbouwbedrijf.",
    "Ik heb een kledingwinkel.",
    "Ik wil een productvideo.",
    "Ik wil een persoonlijke presentatie.",
    "Ik wil comedy met meerdere personages.",
  ];
  for (const message of cases) {
    const draft = draftFromConversation([message]);
    assert.equal(draft.scenes.length, 0, message);
    assert.equal(christmasLogicAllowed(message), false, message);
    assert.doesNotMatch(draft.summary, /dennenboom|Sergio|Rasta|CHEFF|DESIGNER/);
    assert.equal(draft.paidStarted, false);
  }
  const bakery = draftFromConversation(["Ik heb een bakkerij en wil meer klanten."]);
  const sequel = draftFromConversation(["Vervolgaflevering met nieuwe kleding."], bakery);
  assert.match(sequel.clothing ?? "", /kleding/);
  const shorter = draftFromConversation(["Maak de laatste scène korter."], { ...bakery, scenes: [{ id: "s1", action: "Klant bestelt.", speaker: "Klant", line: "Eén broodje." }] });
  assert.match(shorter.scenes[0]?.action ?? "", /korter/);
  const owner = draftFromConversation(["Laat alleen de eigenaar praten."], { ...bakery, scenes: [{ id: "s1", action: "Opening.", speaker: "Klant", line: "Hallo" }] });
  assert.equal(owner.scenes[0]?.speaker, "eigenaar");
  assert.equal(filledTemplateHref(bakery).includes("/studio/app/templates/filled"), true);
});

test("repair limits, internal faults and chat practice cost stay explicit", () => {
  assert.equal(repairBudgetExceeded({ attempts: 2, creditsUsed: 10 }), true);
  assert.equal(classifyCostCause("studio_fault").chargeCustomer, false);
  assert.ok(fase510RepairRate() > 0.4);
  const costs = fase510CostBreakdown();
  assert.equal(costs.pricesActivated, false);
  assert.equal(costs.additionalThisPhaseUsd, 0);
  const chat = estimateChatConversationCost({ turns: 8 });
  assert.ok(chat.conversationUsd > 0);
});
