import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildCustomerProposal } from "@/lib/studio-2-customer-proposal";
import { planCustomerRun, planPartialAgainst } from "@/lib/studio-2-customer-production";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import { prepareLampEpisode } from "@/lib/studio-2-lamp-episode";
import { inventoryProductionRules } from "@/lib/studio-2-production-inventory";
import { auditProductionRules, techniqueIsBlocked, PRODUCTION_TECHNIQUES } from "@/lib/studio-2-production-knowledge";

const SECOND = "Maak een tweede aflevering van Alles uit eigen tuin met dezelfde personages, stemmen, kleding en locatie. Bedenk een nieuwe grappige situatie rondom DESIGNER. Houd mijn uitstraling rustig en zelfverzekerd. Gebruik passende reggaemuziek en eindig met ons drieën in de tuin.";
const FOLLOW = "Behoud alles, maar verander alleen de laatste zin van CHEFF en zet de muziek iets zachter.";

const GENERIC = [
  "Maak een reclamevideo voor mijn restaurant met mijn eigen foto's en stem.",
  "Maak een pratend cartoonpersonage van deze drie foto's en laat het mijn bedrijf voorstellen.",
  "Maak een luxe productvideo van mijn parfum met rustige camerabeweging en muziek.",
  "Maak een grappige video met twee personages die in mijn winkel een gesprek voeren.",
  "Maak een nieuwe aflevering met dezelfde personages als mijn vorige video.",
  "Combineer deze drie bestaande video's tot een korte promotiefilm.",
  "Laat mijzelf samen met mijn getekende mascotte in beeld verschijnen.",
  "Maak een professionele bedrijfsvideo zonder personages, met voice-over en ondertiteling.",
  "Maak een Nederlandstalige en Engelstalige versie met dezelfde beelden.",
  "Behoud mijn volledige video en verander uitsluitend de laatste scène en de muziek.",
];

describe("phase 5.1D customer production", () => {
  it("partitions every production rule once", () => {
    const inventory = inventoryProductionRules();
    const ids = inventory.rules.map((rule) => rule.id);
    assert.equal(new Set(ids).size, PRODUCTION_TECHNIQUES.length);
    assert.equal(inventory.found, 37);
    assert.equal(inventory.fullyConnected + inventory.partiallyConnected + inventory.blocked, 37);
    assert.equal(inventory.blocked, 7);
    assert.equal(inventory.liveProven, 27);
    assert.equal(inventory.fullyConnected, 29);
    assert.equal(inventory.partiallyConnected, 1);
    assert.equal(inventory.rules.find((rule) => rule.id === "voice-clone-catalog")?.className, "C");
    assert.equal(inventory.rules.find((rule) => rule.id === "replace-one-scene")?.className, "B");
    assert.equal(inventory.rules.filter((rule) => rule.className === "D").length, 0);
    assert.equal(inventory.rules.filter((rule) => rule.className === "E").every((rule) => techniqueIsBlocked(PRODUCTION_TECHNIQUES.find((item) => item.id === rule.id)!)), true);
    assert.equal(inventory.rules.filter((rule) => rule.className === "E").every((rule) => rule.executionReady === false), true);
  });

  it("does not turn a clothing rule into dialogue and does not execute a selected rule", () => {
    const proposal = buildCustomerProposal({
      messages: [SECOND],
      references: [
        { kind: "character", id: "cheff", name: "CHEFF" },
        { kind: "character", id: "rasta", name: "Rasta" },
        { kind: "character", id: "sergio", name: "Sergio" },
        { kind: "location", id: "tuin", name: "Tuin" },
        { kind: "audio", id: "reggae", name: "Reggae" },
      ],
    });
    const plan = planCustomerRun({ proposal, messages: [SECOND] });
    assert.equal(plan.kind, "simulation");
    assert.equal(plan.simulationReady, false);
    assert.equal(plan.executable, false);
    assert.equal(plan.executed, false);
    assert.equal(plan.providerCalls, 0);
    assert.equal(plan.hcReserved, 0);
    assert.equal(plan.shots.filter((shot) => shot.lipsync === "one-face").length, 0);
    assert.equal(plan.payloads.length, 0);
    assert.equal(proposal.episode?.script.some((line) => /broek|zool/i.test(line.text)), false);
    assert.equal(plan.payloads.every((item) => item.sent === false && item.simulated === true), true);
    assert.equal(plan.payloads.filter((item) => item.action === "motion").every((item) => item.audio === false && item.model === "viduq3-turbo"), true);
    assert.equal(plan.shots.some((shot) => shot.sources.some((source) => source.includes("4f19") || source.includes("definitief"))), false);
    assert.equal(plan.missingCustomerPrice, true);
    assert.equal(plan.commercialBlocked, true);
    assert.equal(plan.willApply.includes("one-face-lipsync"), true);
    assert.equal(plan.willApply.includes("multi-face-lipsync"), false);
    assert.equal(plan.willApply.includes("vidu-q2-720-customer-body"), false);
    const audit = auditProductionRules(readCustomerIntent(SECOND));
    assert.equal(audit.find((rule) => rule.id === "one-face-lipsync")?.execution, false);
    const finished = auditProductionRules(readCustomerIntent(SECOND), new Set(plan.willApply));
    assert.equal(finished.find((rule) => rule.id === "one-face-lipsync")?.execution, true);
    assert.equal(finished.find((rule) => rule.id === "multi-face-lipsync")?.execution, false);
    const quieter = planCustomerRun({ proposal, messages: [`${SECOND}\nMuziekvolume: 0.2`] });
    assert.notEqual(quieter.quoteHash, plan.quoteHash);
  });

  it("prepares only CHEFF's line and the music for the follow-up", () => {
    const episode = prepareLampEpisode(readCustomerIntent("Alles uit eigen tuin — Onder de lampen"));
    const partial = planPartialAgainst(episode, FOLLOW);
    assert.equal(partial.kind, "partial");
    assert.equal(partial.partial?.speaker, "CHEFF");
    assert.deepEqual(partial.partial?.prepare, ["speech", "lipsync"]);
    assert.deepEqual(partial.partial?.local, ["music"]);
    assert.equal(partial.partial?.keep.includes("close-cheff"), false);
    assert.equal(partial.partial?.keep.includes("close-rasta-count"), true);
    assert.equal(partial.partial?.keep.includes("close-sergio"), true);
    assert.equal(partial.partial?.keep.includes("group-garden"), true);
    assert.equal(partial.payloads.every((item) => item.shotId === "close-cheff" && item.sent === false), true);
    assert.equal(partial.musicVolume < 0.35, true);
    assert.equal(partial.executable, false);
    assert.equal(partial.hcReserved, 0);
  });

  it("reads ten different customer requests without using the comedy cast", () => {
    const expected = ["new_video", "new_character", "new_video", "new_video", "new_video", "combine_media", "new_video", "new_video", "language_version", "edit_video"];
    GENERIC.forEach((sentence, index) => {
      const proposal = buildCustomerProposal({ messages: [sentence] });
      const plan = planCustomerRun({ proposal, messages: [sentence] });
      assert.equal(proposal.workflow, expected[index], sentence);
      assert.equal(proposal.episode, null, sentence);
      assert.equal(proposal.executable, false, sentence);
      assert.equal(plan.executed, false, sentence);
      assert.equal(plan.providerCalls, 0, sentence);
      assert.equal(plan.hcReserved, 0, sentence);
      assert.equal(plan.willApply.includes("multi-face-lipsync"), false, sentence);
      assert.equal(plan.willApply.includes("vidu-q2-720-customer-body"), false, sentence);
      assert.equal(/CHEFF|Rasta|Sergio/.test(proposal.summary), false, sentence);
    });
    const restaurant = readCustomerIntent(GENERIC[0]);
    const cartoon = readCustomerIntent(GENERIC[1]);
    const perfume = readCustomerIntent(GENERIC[2]);
    const shop = readCustomerIntent(GENERIC[3]);
    const episode = readCustomerIntent(GENERIC[4]);
    const combine = readCustomerIntent(GENERIC[5]);
    const mascot = readCustomerIntent(GENERIC[6]);
    const company = readCustomerIntent(GENERIC[7]);
    const languages = readCustomerIntent(GENERIC[8]);
    const lastScene = readCustomerIntent(GENERIC[9]);
    assert.equal(restaurant.parts.includes("ad") && restaurant.parts.includes("voice") && restaurant.parts.includes("location"), true);
    assert.equal(cartoon.parts.includes("cartoon") && cartoon.workflow === "new_character", true);
    assert.equal(perfume.parts.includes("product") && perfume.parts.includes("luxury") && perfume.parts.includes("music"), true);
    assert.equal(shop.parts.includes("dialogue") && shop.parts.includes("characters") && shop.parts.includes("location"), true);
    assert.equal(episode.parts.includes("episode_reuse"), true);
    assert.equal(combine.workflow, "combine_media");
    assert.equal(mascot.parts.includes("characters") && mascot.parts.includes("stay_together"), true);
    assert.equal(company.parts.includes("voice_over") && company.parts.includes("subtitles") && company.parts.includes("characters"), false);
    assert.equal(languages.workflow, "language_version");
    assert.equal(lastScene.workflow === "edit_video" && lastScene.parts.includes("replace_scene") && lastScene.parts.includes("music"), true);
  });
});
