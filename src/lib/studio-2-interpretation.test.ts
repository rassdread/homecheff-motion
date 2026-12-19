import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { studioBalanceLabel } from "@/lib/studio-2-balance-label";
import { buildCustomerProposal } from "@/lib/studio-2-customer-proposal";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import { INTERPRETATION_ENGINE, readIntentLayers, resolveOutfitPreference, technicalLineMayBeSpoken } from "@/lib/studio-2-intent-layers";
import { DESIGNER_PRODUCT, estimateLampEpisode, LAMP_SCRIPT, prepareDesignerCharacter, prepareLampEpisode } from "@/lib/studio-2-lamp-episode";
import { inventoryProductionRules } from "@/lib/studio-2-production-inventory";
import { BLOCKED_TECHNIQUE_REASONS } from "@/lib/studio-2-production-knowledge";
import { CURRENT_GARDEN_PLANT_REVIEW, GARDEN_CONTINUITY_REPAIR, GARDEN_SCENE_IDS, HISTORICAL_CASES, explicitObjectCount, facesAllowed, planRepair, reviewHistorical, reviewSceneCount, textInsideFrame } from "@/lib/studio-2-quality-review";
import { classifyRepair, editContract, missingProtectedParts } from "@/lib/studio-2-character-preservation";
import { interpretationRoute, missingPersonRestore, planCustomerTurn } from "@/lib/studio-2-customer-ai";
import { IMAGE_EDIT_PROVIDER, LAMP_VISUAL_REVIEW, PREPARED_GARDEN_REPAIR, automaticRepairAllowed, chooseEditMethod, classifyFailure, noteRedo, noteRemember, noteUndo, readContinuityRequest, recordGenerationAttempt, referenceAllowed, releaseVisual, sceneDocument, emptyNoteHistory } from "@/lib/studio-2-continuity";
import { lampMotionPlan } from "@/lib/studio-2-lamp-motion-plan";

const SAME_AD = [
  "Maak een reclamevideo voor mijn restaurant met mijn eigen foto's en stem.",
  "Wil je een promo maken van me restaurant, met me eigen fotos en stemme.",
  "Maak een filmpie van mijn zaak, met mijn stem.",
];

const CASES = [
  "Mijn broek verandert steeds.",
  "Maak een grappig filmpje over mijn broek.",
  "Geef mij een andere broek.",
  "Gebruik voortaan deze broek.",
  "maak een grapig filmpie over me brok",
  "de brok verandert steeds joh",
  "Maak een video en zet de muziek zachter en de tekst groter.",
  "Behoud deze video, alleen de laatste zin van CHEFF verandert.",
  "Laat Sergio rustig blijven en laat Rasta uitbundig doen.",
  "Maak een video zonder tekst in het beeld.",
  "Niet verkopen via HomeCheff, alleen laten zien.",
  "Wat kost deze video in HC?",
  "Maak een filmpje van mijn winkel.",
  "Maak een filmpje over mijn winkel, met een grap.",
  "Gebruik deze locatie alleen in deze scène.",
  "Onthoud dit voor dit personage.",
  "De muziek moet stoppen als de grap valt.",
  "Zet alleen het logo hoger.",
  "Ik wil dezelfde beelden in het Engels.",
  "Maak er een tekenfilm van met mijn mascotte.",
  "De vorige versie had een witte zool. Gebruik de zwarte.",
  "Hou de donkerblauwe jeans, maar vertel er geen grap over.",
  "Maak een korte video van mijn parfum.",
  "Maak een lange video van mijn parfum met een verhaal.",
  "Kun je dit project rustiger monteren?",
  "Alleen deze video iets korter.",
  "Van mij een personage maken met deze foto.",
  "Bedenk een fictieve mascotte met paarse accenten.",
  "De stem is te zacht en het logo is vaag.",
  "Maak iets leuks, je weet wel, voor de buurt.",
];

describe("phase 5.1E interpretation", () => {
  it("keeps technical clothing rules out of dialogue unless the customer asks for that joke", () => {
    assert.equal(technicalLineMayBeSpoken("Mijn broek verandert steeds."), false);
    assert.equal(technicalLineMayBeSpoken("Maak een grappig filmpje over mijn broek."), true);
    assert.equal(readIntentLayers("Geef mij een andere broek.").some((item) => item.layer === "visual"), true);
    const future = readIntentLayers("Gebruik voortaan deze broek.");
    assert.equal(future.some((item) => item.layer === "preference" && item.remember), true);
    assert.equal(future.some((item) => item.layer === "story"), false);
    assert.equal(resolveOutfitPreference([
      { character: "Sergio", look: "grijs", approved: false },
      { character: "Sergio", look: "donkerblauw", approved: true },
      { character: "Rasta", look: "olijfgroen", approved: true },
    ], "Sergio"), "donkerblauw");
  });

  it("reads thirty different requests and keeps the same aim across wording", () => {
    assert.equal(CASES.length, 30);
    const readings = CASES.map((text) => readIntentLayers(text));
    assert.equal(readings.every((items) => items.length > 0), true);
    const ads = SAME_AD.map((text) => readCustomerIntent(text).workflow);
    assert.deepEqual(ads, ["new_video", "new_video", "new_video"]);
    assert.equal(INTERPRETATION_ENGINE.llmConnected, false);
    assert.equal(INTERPRETATION_ENGINE.model, null);
    assert.equal(INTERPRETATION_ENGINE.costUsd, 0);
  });

  it("prepares the lamp episode from the supplied script and does not order it", () => {
    const episode = prepareLampEpisode({ locale: "nl", requestText: "Alles uit eigen tuin — Onder de lampen" });
    assert.deepEqual(episode.script.map((line) => line.text), LAMP_SCRIPT.map((line) => line.text));
    assert.equal(episode.script.some((line) => /broek|zool/i.test(line.text)), false);
    assert.equal(episode.shots.filter((shot) => shot.lipsync === "one-face").length, LAMP_SCRIPT.length);
    assert.equal(episode.payloads.every((item) => item.sent === false && item.faces <= 1), true);
    assert.equal(episode.shots.find((shot) => shot.speech === "Nee, broer.")?.id, "close-sergio");
    const designer = prepareDesignerCharacter();
    assert.equal(designer.photoRequired, false);
    assert.equal(designer.voice.assigned, true);
    assert.match(designer.voice.reason, /geen nieuwe kloon/i);
    assert.equal(designer.requests.every((item) => item.sent === false), true);
    assert.equal(DESIGNER_PRODUCT.ownedByRequestingCustomer, false);
    assert.equal(DESIGNER_PRODUCT.externalProcessing, false);
    const proposal = buildCustomerProposal({ messages: ["Maak Alles uit eigen tuin — Onder de lampen met CHEFF, Rasta, Sergio en DESIGNER."] });
    assert.equal(proposal.providerCalls, 0);
    assert.equal(proposal.questions.some((question) => question.includes("foto")), false);
    const fictional = buildCustomerProposal({ messages: ["Bedenk een fictieve mascotte met paarse accenten."] });
    assert.equal(fictional.questions.some((question) => question.includes("foto")), false);
    const mine = buildCustomerProposal({ messages: ["Maak een personage van mij."] });
    assert.equal(mine.questions.some((question) => question.includes("foto")), true);
  });

  it("prices the episode as a list and keeps the customer price unknown", () => {
    const estimate = estimateLampEpisode();
    assert.equal(estimate.simulationUsd, 0);
    assert.equal(estimate.customerHc, null);
    assert.equal(estimate.promoDiscount, 0);
    assert.ok(estimate.firstEpisodeUsd > estimate.nextEpisodeUsd);
    assert.ok(estimate.withOneRepairUsd > estimate.firstEpisodeUsd);
    assert.ok(estimate.unknown.length >= 2);
  });

  it("reviews the historical cases without a false rejection of the approved look", () => {
    const observed = Object.fromEntries(HISTORICAL_CASES.map((item) => [item.id, item.id === "grey-jeans" ? "grijs" : `niet-${item.expected}`]));
    const review = reviewHistorical(observed);
    assert.equal(review.tested, 15);
    assert.equal(review.detected, 15);
    assert.equal(review.falsePositives, 0);
    assert.equal(facesAllowed(1), true);
    assert.equal(facesAllowed(2), false);
    assert.equal(textInsideFrame(0.5, 0.8), true);
    assert.equal(textInsideFrame(1.2, 0.2), false);
    const repair = planRepair({ kind: "technical", sceneId: "quiet-mon-dieu", observed: "te zacht" });
    assert.equal(repair.sent, false);
    assert.equal(repair.studioPays, true);
    assert.equal(repair.providerUsd, 0);
    const wish = planRepair({ kind: "creative", sceneId: "new-line", observed: "nieuwe zin" });
    assert.equal(wish.customerPays, true);
    assert.deepEqual(explicitObjectCount("Zet vijf producten op de toonbank"), { count: 5, noun: "producten" });
    assert.deepEqual(explicitObjectCount("Er staan drie medewerkers achter de balie."), { count: 3, noun: "medewerkers" });
    assert.deepEqual(explicitObjectCount("Twee auto's op de oprit."), { count: 2, noun: "auto's" });
    assert.deepEqual(explicitObjectCount("Eén hond in de tuin."), { count: 1, noun: "hond" });
    assert.equal(explicitObjectCount("TWINTIG?! Brother, ik mag er maar vijf!"), null);
    assert.equal(explicitObjectCount("Twintig broodjes voor vijftien euro."), null);
    const garden = reviewSceneCount({ requested: 5, shots: CURRENT_GARDEN_PLANT_REVIEW, requiredShotIds: [...GARDEN_SCENE_IDS] });
    assert.equal(garden.reliability, "manual");
    assert.equal(garden.accepted, false);
    assert.equal(garden.missingShots.length, 0);
    const clean = reviewSceneCount({
      requested: 5,
      shots: [{ id: "counter", wholeFrameEqualsRequest: true, holdingSameObject: false }],
      requiredShotIds: ["counter"],
    });
    assert.equal(clean.accepted, true);
    const skipped = reviewSceneCount({
      requested: 5,
      shots: [{ id: "counter", wholeFrameEqualsRequest: true, holdingSameObject: false }],
      requiredShotIds: ["counter", "follow-up"],
    });
    assert.equal(skipped.accepted, false);
    assert.deepEqual(skipped.missingShots, ["follow-up"]);
    assert.equal(GARDEN_CONTINUITY_REPAIR.sent, true);
    assert.equal(GARDEN_CONTINUITY_REPAIR.actualUsd, 0.152);
    assert.equal(GARDEN_CONTINUITY_REPAIR.expectedUsd, 0.1392);
    assert.equal(GARDEN_CONTINUITY_REPAIR.ceilingUsd, 0.24);
    const contract = editContract([
      { id: "broek", kind: "clothing", duty: "change" },
      { id: "DESIGNER", kind: "character", duty: "keep" },
      { id: "bos", kind: "object", duty: "remove" },
      { id: "gieter", kind: "object", duty: "add" },
      { id: "licht", kind: "style", duty: "vary" },
    ]);
    assert.deepEqual(contract.keep, ["DESIGNER"]);
    const dropped = missingProtectedParts({ required: ["Rasta", "CHEFF", "DESIGNER"], observed: ["Rasta", "CHEFF"] });
    assert.deepEqual(dropped.missing, ["DESIGNER"]);
    assert.equal(dropped.mayOrderMotion, false);
    const lost = classifyRepair("lost-protected-part");
    assert.equal(lost.customerPays, false);
    assert.equal(lost.automaticRetries, 0);
    const creative = classifyRepair("creative-wish");
    assert.equal(creative.customerPays, true);
    const restore = missingPersonRestore("Die dame is nu ineens weg. Zet haar terug zoals ze eerst stond. Laat de tuin en de goede kleding van Rasta verder hetzelfde.", [
      { name: "DESIGNER", kind: "woman" },
      { name: "Rasta", kind: "man" },
    ]);
    assert.equal(restore?.person, "DESIGNER");
    const plan = lampMotionPlan();
    assert.equal(plan.sent, false);
    assert.equal(plan.audioSeconds, 46.19);
    assert.ok(plan.motionUsd > 0);
  });

  it("keeps a customer edit on the part that was named and stops after one repair", () => {
    const comedy = [{ name: "DESIGNER", kind: "woman" as const }, { name: "Rasta", kind: "man" as const }, { name: "CHEFF", kind: "mascot" as const }];
    const hair = readContinuityRequest("Dat ding in zijn haar moet weg.", comedy);
    assert.equal(hair?.remove.includes("haaraccessoire"), true);
    assert.equal(hair?.customerPays, false);
    assert.equal(hair?.sent, false);
    assert.equal(hair?.keep.includes("faceLocked"), true);
    const shoes = planCustomerTurn({ message: "Geef hem andere schoenen.", cast: comedy });
    assert.equal(shoes.providerCalls, 0);
    assert.match(shoes.summary, /Alleen de schoenen/);
    assert.equal(interpretationRoute("Geef hem andere schoenen.", shoes), "local");
    const back = planCustomerTurn({ message: "Zet die dame er weer bij.", cast: comedy });
    assert.match(back.summary, /DESIGNER/);
    assert.equal(back.patches.some((patch) => patch.setting === "continuity"), true);
    const plants = planCustomerTurn({ message: "Waar zijn die planten ineens gebleven?", cast: comedy });
    assert.match(plants.summary, /planten/);
    assert.equal(plants.providerCalls, 0);
    const same = planCustomerTurn({ message: "Laat de rest gewoon hetzelfde.", cast: comedy });
    assert.equal(interpretationRoute("Laat de rest gewoon hetzelfde.", same), "local");
    const shirt = planCustomerTurn({ message: "Laat de kapster hetzelfde maar geef haar een zwart shirt.", cast: [{ name: "Noor", kind: "woman" }] });
    assert.match(shirt.summary, /kapster/);
    assert.equal(shirt.summary.includes("Rasta"), false);
    const chairs = planCustomerTurn({ message: "Nu staan er ineens vier stoelen, het waren er drie.", cast: [] });
    assert.match(chairs.summary, /drie stoelen/);
    assert.equal(classifyFailure("deviation").customerPays, false);
    assert.equal(classifyFailure("creative-wish").customerPays, true);
    assert.equal(automaticRepairAllowed({ explicitPermission: false, olderRemainderOnly: false }), false);
    assert.equal(automaticRepairAllowed({ explicitPermission: true, olderRemainderOnly: true }), false);
    const masked = chooseEditMethod({ approvedFileCoversChange: false, separateLayerVisibleInPreview: false, framingOnly: false, regional: true, referencesAvailable: true });
    assert.equal(masked.method, "masked-edit");
    assert.equal(masked.maySend, false);
    assert.equal(IMAGE_EDIT_PROVIDER.maskIsPixelLock, false);
    assert.equal(IMAGE_EDIT_PROVIDER.sceneRouteSendsMask, false);
    assert.equal(referenceAllowed("rejected", "identity"), false);
    assert.equal(referenceAllowed("approved", "identity"), true);
    const layers = sceneDocument([{ id: "tuin", layer: "environment", label: "tuin", state: "approved", locks: {}, sourceFile: "garden-water-repair" }]);
    assert.equal(layers.environment[0]?.locks.environmentLocked, true);
    const release = releaseVisual(LAMP_VISUAL_REVIEW);
    assert.equal(release.mayOrderMotion, false);
    assert.equal(release.uncertainPromoted, false);
    const uncertain = releaseVisual([{ id: "count", status: "UNCERTAIN", required: true }]);
    assert.equal(uncertain.mayOrderMotion, false);
    assert.equal(uncertain.statuses[0]?.status, "UNCERTAIN");
    const store = {};
    const first = recordGenerationAttempt(store, "garden-water", true);
    const second = recordGenerationAttempt(first.store, "garden-water", true);
    const third = recordGenerationAttempt(second.store, "garden-water", true);
    assert.equal(first.allowed, true);
    assert.equal(second.allowed, true);
    assert.equal(third.allowed, false);
    assert.equal(third.stopped, true);
    const reloaded = recordGenerationAttempt(second.store, "garden-water", true);
    assert.equal(reloaded.allowed, false);
    const history = noteRedo(noteUndo(noteRemember(noteRemember(emptyNoteHistory(), "eerste"), "tweede")));
    assert.equal(history.current, "tweede");
    assert.equal(PREPARED_GARDEN_REPAIR.sent, false);
    const accounts = [
      { id: "comedy", own: ["Rasta", "CHEFF", "DESIGNER"], earlier: [] as string[], messages: ["Dat ding in zijn haar moet weg.", "Het moeten er echt vijf zijn en ongeveer tot zijn schouders komen.", "Waar zijn die planten ineens gebleven?", "Laat de rest gewoon hetzelfde.", "Zet die dame er weer bij.", "Dat paarse boompje mag wat duidelijker in beeld.", "Laat zijn broek gewoon zoals die eerst was."] },
      { id: "bakery", own: ["spelttaart", "Sam"], earlier: ["De spelttaart staat links."], messages: ["Die andere taart bedoel ik.", "Maak alleen de prijs 12,95.", "Haal dat ding van tafel.", "Nee toch die vorige.", "Laat de rest gewoon hetzelfde.", "Geef hem andere schoenen.", "Die vorige was beter."] },
      { id: "salon", own: ["kapster", "Noor"], earlier: [] as string[], messages: ["Laat de kapster hetzelfde maar geef haar een zwart shirt.", "Haal dat ding uit haar haar.", "Die vorige was beter.", "Laat de rest gewoon hetzelfde.", "Geef haar andere schoenen.", "Nu staan er ineens vier stoelen, het waren er drie.", "Nee toch die vorige."] },
      { id: "restaurant", own: ["keuken", "Sam"], earlier: [] as string[], messages: ["Nu staan er ineens vier stoelen, het waren er drie.", "Gebruik dezelfde keuken als vorige keer.", "Haal dat ding van tafel.", "Maak alleen de prijs 12,95.", "Die vorige was beter.", "Laat de rest gewoon hetzelfde.", "Geef hem andere schoenen."] },
      { id: "freelancer", own: ["offerte", "Sam"], earlier: ["De offertefoto blijft staan."], messages: ["Die andere foto bedoel ik.", "Maak alleen de prijs 12,95.", "Haal dat ding van tafel.", "Nee toch die vorige.", "Laat de rest gewoon hetzelfde.", "Dat product mag wat duidelijker in beeld.", "Die vorige was beter."] },
    ];
    const foreign = ["Rasta", "CHEFF", "DESIGNER", "spelttaart", "kapster", "keuken", "offerte"];
    let passed = 0;
    for (const account of accounts) {
      const cast = account.id === "comedy" ? comedy : account.id === "salon" ? [{ name: "Noor", kind: "woman" as const }] : [{ name: "Sam", kind: "man" as const }];
      for (const message of account.messages) {
        const turn = planCustomerTurn({ message, earlier: [...account.earlier, ...account.messages], cast });
        assert.equal(turn.providerCalls, 0);
        assert.equal(turn.source, "deterministic");
        const leaked = foreign.filter((token) => !account.own.includes(token) && turn.summary.includes(token) && !message.includes(token));
        assert.deepEqual(leaked, []);
        if (turn.patches.length > 0) passed += 1;
      }
    }
    assert.equal(accounts.reduce((sum, account) => sum + account.messages.length, 0), 35);
    assert.equal(passed, 35);
  });

  it("names the seven blocked rules and separates a local zero from an unread balance", () => {
    const blocked = inventoryProductionRules().rules.filter((rule) => rule.className === "E");
    assert.equal(blocked.length, 7);
    assert.deepEqual(blocked.map((rule) => rule.id).sort(), Object.keys(BLOCKED_TECHNIQUE_REASONS).sort());
    assert.equal(blocked.every((rule) => rule.blockedReason && rule.executionReady === false), true);
    assert.equal(studioBalanceLabel({ availableHc: 0, centralAvailable: false, locale: "nl" }), "0 HC, lokaal");
    assert.equal(studioBalanceLabel({ availableHc: null, centralAvailable: false, locale: "nl" }), "Saldo niet beschikbaar");
    assert.equal(studioBalanceLabel({ availableHc: 0, centralAvailable: true, locale: "nl" }), "0 HC");
  });
});
