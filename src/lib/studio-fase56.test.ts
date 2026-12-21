import assert from "node:assert/strict";
import test from "node:test";
import { applyPreference, emptySeriesIdentity, homecheffSeriesIdentity, resolveSeriesCharacters, wantsSameCharacters, wantsSameFinish } from "./studio-series-identity";
import { planGenericLiveShots, silentCharacterMustNotLipsync } from "./studio-live-generic-plan";
import { planLiveShots, isEpisode3Request } from "./studio-live-shot-plan";
import { bindShotReferences, isolateOwnerReferences } from "./studio-live-references";
import { bindSpeakers, lipsyncAllowed, speakerFaceCrop } from "./studio-live-speaker-binding";
import { livingRoomInstructionLeaked, mayReuseContinuityPlate } from "./studio-live-scale";
import { customerDeliveryAllowed, finalExportQc, mayStartMotion, postLipsyncQc, preAnimationQc, preProductionQc } from "./studio-live-qc";
import { planTargetedRepair, repairBudgetExceeded } from "./studio-live-repair";
import { averageRepairCost, firstPassApprovalRate } from "./studio-live-cost-model";
import { customerProgressText } from "./studio-live-customer-progress";
import { resolveLiveVoice } from "./studio-live-voice";
import { standardPriceSimulations } from "./studio-live-price-sim";
import { parseEventSoundInstruction } from "./studio-event-sfx";
import { liveSubtitleAss, liveSubtitleVtt } from "./studio-live-subtitles";
import { defaultCommercialCards } from "./studio-live-overlays";
import { TARGET_GROSS_MARGIN } from "./studio-production-pricing-observed";
import { BRANDING_DISCOUNT_ACTIVATED } from "./studio-2-customer-prices";
import { actingForLine, intonationSupportsIntent } from "./studio-live-acting";
import { locationQc } from "./studio-live-scale";
import { parseStyleInstruction } from "./studio-live-style-edit";
import { whooshDurationSeconds } from "./studio-live-whoosh";
import { finalPoseQc, homecheffFinalPose } from "./studio-live-final-pose";
import { EPISODE_3_RASTA_LINE_1, EPISODE_3_SERGIO_LINE, EPISODE_3_SERGIO_SUBTITLE, EPISODE_3_TWENTY_LINE } from "./studio-episode-3-kerstballen";

test("ordinary customer dialogue becomes multiple scenes instead of one five-second shot", () => {
  const plan = planLiveShots({
    messages: ["Bakker: De oven is klaar.", "Klant: Dan neem ik het brood."],
    title: "Ochtend in de bakkerij",
    characters: [{ id: "baker", name: "Bakker" }, { id: "guest", name: "Klant" }],
  });
  assert.equal(plan.shots.length >= 2, true);
  assert.equal(plan.shots[0]?.id, "scene-1");
  assert.equal(plan.shots.some((shot) => shot.id === "shot-1" && shot.seconds === 5 && !shot.speech), false);
});

test("story keywords alone do not activate the episode 3 storyboard", () => {
  assert.equal(isEpisode3Request(["Rasta zegt gisteren wel"], "Bakkerij"), false);
  const plan = planLiveShots({ messages: ["Rasta zegt gisteren wel in de bakkerij."], title: "Bakkerij" });
  assert.equal(plan.shots.some((shot) => shot.id.startsWith("ep3-")), false);
});

test("same characters request resolves stored series references", () => {
  const identity = homecheffSeriesIdentity("owner");
  assert.equal(wantsSameCharacters("Maak een volgende aflevering met dezelfde personages"), true);
  assert.equal(resolveSeriesCharacters(identity, "Maak een volgende aflevering met dezelfde personages").length, 4);
  assert.equal(wantsSameFinish("Gebruik dezelfde stijl als de vorige video"), true);
});

test("an episode preference does not rewrite the series default", () => {
  const identity = emptySeriesIdentity("owner", "series-1", "Bakkerij");
  const next = applyPreference(identity, { scope: "episode", key: "visualStyle", value: "eenmalig", confirmed: true });
  assert.equal(next.applied, false);
  assert.equal(next.identity.visualStyle, "customer-default");
});

test("references bind by stable id and stay inside the owner account", () => {
  const library = [
    { id: "a", ownerId: "owner-1", name: "Bakker", kind: "character" as const, url: "https://example.com/a.jpg" },
    { id: "b", ownerId: "owner-2", name: "Bakker", kind: "character" as const, url: "https://example.com/b.jpg" },
  ];
  assert.equal(isolateOwnerReferences("owner-1", library).length, 1);
  const bound = bindShotReferences({
    ownerId: "owner-1",
    need: { shotId: "s1", requiredIds: ["a"], optionalIds: [], visibleCharacterIds: ["a"], speakerId: "a", locationId: null, productIds: [] },
    library,
  });
  assert.equal(bound.ok, true);
  const missing = bindShotReferences({
    ownerId: "owner-1",
    need: { shotId: "s1", requiredIds: ["missing"], optionalIds: [], visibleCharacterIds: [], speakerId: null, locationId: null, productIds: [] },
    library,
  });
  assert.equal(missing.ok, false);
});

test("a silent eating character gets no lipsync and face crops follow speaker order", () => {
  const silent = bindSpeakers({ shotId: "eat", characters: ["CHEFF"], speaker: null, speech: null, offScreen: false });
  assert.equal(lipsyncAllowed(silent), false);
  assert.equal(silentCharacterMustNotLipsync({ speaker: null, lipsync: false, characters: ["CHEFF"] }), true);
  const guessed = speakerFaceCrop({ width: 1000, height: 1600, speaker: "Rasta", characters: ["DESIGNER", "Rasta"] });
  assert.equal(guessed, null);
  const crop = speakerFaceCrop({
    width: 1000,
    height: 1600,
    speaker: "Rasta",
    characters: ["DESIGNER", "Rasta"],
    faces: [{ left: 520, top: 80, width: 280, height: 320, label: "Rasta" }],
  });
  assert.equal((crop?.left ?? 0) >= 500, true);
  const qc = postLipsyncQc({ id: "cheff", speaker: null, speech: null, lipsync: true, characters: ["CHEFF"], prompt: "adult scale" });
  assert.equal(qc[0]?.verdict, "fail");
});

test("commercial location does not inherit the living-room plate", () => {
  assert.equal(mayReuseContinuityPlate("living-room", "outdoor-stall"), false);
  assert.equal(mayReuseContinuityPlate("living-room", "living-room"), true);
  const stall = planLiveShots({ messages: ["O DENNENBOOM"], title: "O DENNENBOOM" }).shots.find((shot) => shot.id === "ep3-commercial-stall");
  assert.equal(livingRoomInstructionLeaked(stall?.prompt ?? "", "outdoor-stall"), false);
});

test("QC blocks motion after a failed plate check and delivery after missing music", () => {
  const plate = preAnimationQc({ id: "s1", speaker: "Bakker", speech: "Hallo", lipsync: true, characters: ["Bakker"], prompt: "winkel", plateUrl: "https://x/plate.jpg" });
  assert.equal(mayStartMotion(plate), false);
  const pre = preProductionQc({ shots: [], missingReferences: ["logo"], catalogPriced: false, ownerProduction: false });
  assert.equal(pre.some((finding) => finding.verdict === "fail"), true);
  const exportQc = finalExportQc({ hasDialogue: true, hasMusic: false, hasSubtitles: true, hasBranding: true, hasEndCard: true, musicOverDialogue: false });
  assert.equal(customerDeliveryAllowed(exportQc), false);
});

test("targeted repair stays local and stops at the budget", () => {
  assert.equal(planTargetedRepair("ontbrekende ondertiteling").pictureRegen, false);
  assert.equal(planTargetedRepair("te harde muziek").action, "audio_mix_only");
  assert.equal(planTargetedRepair("ontbrekende kerstbel").action, "sfx_only");
  assert.equal(repairBudgetExceeded({ attempts: 2, creditsUsed: 10 }), true);
});

test("repair averages stay empty without enough real observations", () => {
  const empty = averageRepairCost([]);
  assert.equal(empty.status, "insufficient_history");
  assert.equal(empty.averageUsd, null);
  assert.equal(firstPassApprovalRate([]).rate, null);
});

test("customer progress stays calm and HomeCheff voices stay off other customers", () => {
  assert.equal(customerProgressText("checking"), "We controleren je video.");
  assert.throws(() => resolveLiveVoice({ speaker: "Bakker", ownerEmail: "bakker@example.com" }), /VOICE_REQUIRED/);
  assert.equal(resolveLiveVoice({ speaker: "Emma", ownerEmail: "admin@homecheff.eu" }).voiceId, "9HBoEQ8LqyvVZFYDodnr");
  assert.throws(() => resolveLiveVoice({ speaker: "Emma", ownerEmail: "bakker@example.com" }), /BRAND_VOICE_REQUIRED/);
});

test("chat can raise the first bell without picture regeneration", () => {
  const edit = parseEventSoundInstruction("Maak die eerste bel iets harder.", [{
    id: "chat-ding",
    kind: "reveal",
    shotId: "reveal-1",
    label: "Hoge kerstbel",
    family: "christmas_bell",
    pitch: "high",
    afterSpeech: true,
    offsetSeconds: 0,
    durationSeconds: 1.1,
    volume: 0.5,
  }]);
  assert.equal(edit?.pictureRegen, false);
  assert.equal((edit?.cues[0]?.volume ?? 0) > 0.5, true);
});

test("subtitle export keeps the rounded series box and a VTT file", () => {
  const ass = liveSubtitleAss([{ start: 0, end: 1, text: "Gisteren wel." }]);
  assert.match(ass, /BorderStyle|3,14/);
  assert.match(liveSubtitleVtt([{ start: 0, end: 1, text: "Gisteren wel." }]), /WEBVTT/);
  assert.equal(defaultCommercialCards("Ook zin in oliebollen? Ontdek wat er bij jou in de buurt te vinden is op HomeCheff.")[1], "Ontdek wat er bij jou in de buurt te vinden is");
});

test("price simulations keep the 65 percent margin and do not activate branding discount", () => {
  const sim = standardPriceSimulations();
  assert.equal(sim.durations.length, 7);
  assert.equal(sim.montageOnly.catalogCheckout, "pending_catalog");
  assert.equal(TARGET_GROSS_MARGIN, 0.65);
  assert.equal(BRANDING_DISCOUNT_ACTIVATED, false);
});

test("episode 3 keeps the revised dry lines, acting and shared final pose", () => {
  const plan = planLiveShots({ messages: ["O DENNENBOOM"], title: "O DENNENBOOM" });
  assert.equal(plan.shots[2]?.speech, EPISODE_3_RASTA_LINE_1);
  assert.equal(plan.shots[4]?.speech, EPISODE_3_TWENTY_LINE);
  assert.equal(plan.shots[6]?.speech, EPISODE_3_SERGIO_LINE);
  assert.equal(plan.shots[6]?.subtitle, EPISODE_3_SERGIO_SUBTITLE);
  assert.equal(actingForLine({ speaker: "Sergio", speech: EPISODE_3_SERGIO_LINE, subtitle: EPISODE_3_SERGIO_SUBTITLE })?.emphasis, "ken");
  assert.equal(intonationSupportsIntent({ speech: EPISODE_3_SERGIO_LINE, acting: plan.shots[6]?.acting ?? null, heardQuestioning: true }), "fail");
  assert.equal(plan.shots.some((shot) => shot.speaker === "CHEFF" && shot.lipsync), false);
  assert.equal(homecheffFinalPose().characterNames.length, 4);
  assert.equal(finalPoseQc({ requiredNames: homecheffFinalPose().characterNames, visibleNames: ["Sergio", "CHEFF"] })[0]?.verdict, "fail");
});

test("a returning customer series can reuse stored characters and the saved ending", () => {
  const identity = homecheffSeriesIdentity("owner");
  const plan = planLiveShots({
    messages: ["Maak een volgende aflevering met dezelfde personages", "Bakker: We zijn open."],
    title: "Volgende aflevering",
    characters: identity.characters.map((character) => ({ id: character.id, name: character.name })),
    identity,
  });
  assert.equal(plan.shots.at(-1)?.id, "final-pose");
  assert.equal(plan.shots.at(-1)?.characters.length, 4);
});

test("location changes keep separate prompts, whooshes and chat style edits", () => {
  const plan = planLiveShots({ messages: ["O DENNENBOOM"], title: "O DENNENBOOM" });
  const stall = plan.shots.find((shot) => shot.id === "ep3-commercial-stall");
  const pose = plan.shots.find((shot) => shot.id === "ep3-final-pose");
  assert.equal(stall?.locationId, "outdoor-stall");
  assert.equal(stall?.forbiddenEnvironmentElements?.includes("living room"), true);
  assert.equal(pose?.locationId, "living-room");
  assert.equal(pose?.returnToLocationId, "living-room");
  assert.equal(locationQc({ locationId: "outdoor-stall", prompt: stall?.prompt ?? "", previousLocationId: "living-room", reusedContinuityFrom: "living-room" }).some((finding) => finding.verdict === "fail"), true);
  assert.equal(parseStyleInstruction("Maak de ondertiteling iets groter.")?.pictureRegen, false);
  assert.equal(parseStyleInstruction("Maak de ondertiteling iets groter.")?.subtitleScale, 1.12);
  assert.equal(whooshDurationSeconds() >= 0.4 && whooshDurationSeconds() <= 0.7, true);
  assert.equal(parseEventSoundInstruction("Gebruik een futuristisch geluid wanneer we naar een andere locatie gaan.")?.pictureRegen, false);
});

test("generic planner covers the requested customer production shapes", () => {
  const cases = [
    planGenericLiveShots({ messages: ["Bakker: Vers brood.", "Klant: Graag."], characters: [{ id: "1", name: "Bakker" }, { id: "2", name: "Klant" }] }),
    planGenericLiveShots({ messages: ["Kapper: Zo goed?", "Klant: Perfect."], characters: [{ id: "1", name: "Kapper" }, { id: "2", name: "Klant" }] }),
    planGenericLiveShots({ messages: ["Kok: Het gerecht is klaar.", "Gast: Dank je."], characters: [{ id: "1", name: "Kok" }, { id: "2", name: "Gast" }] }),
    planGenericLiveShots({ messages: ["Ondernemer toont het product en het logo."] }),
    planGenericLiveShots({ messages: ["A: Een.", "B: Twee.", "C: Drie.", "D: Vier."], characters: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }, { id: "d", name: "D" }] }),
    planGenericLiveShots({ messages: ["Spreker: Hallo.", "Luisteraar kijkt.", "Tweede luisteraar knikt."], characters: [{ id: "s", name: "Spreker" }] }),
    planGenericLiveShots({ messages: ["Emma: Ontdek het aanbod bij jou in de buurt."] }),
  ];
  assert.equal(cases.every((plan) => plan.shots.length >= 1), true);
  assert.equal(cases[4]?.shots.length, 4);
  assert.equal(cases[6]?.shots[0]?.lipsync, false);
});
