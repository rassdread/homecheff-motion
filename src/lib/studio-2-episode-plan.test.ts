import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readActingRemark } from "@/lib/studio-2-acting-profile";
import { missingPayloadReferences, referenceAssignments } from "@/lib/studio-2-character-preservation";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import { prepareSecondEpisode, separateStemsRequired } from "@/lib/studio-2-episode-plan";
import { buildCustomerProposal } from "@/lib/studio-2-customer-proposal";
import { auditProductionRules, productionKnowledgeCounts } from "@/lib/studio-2-production-knowledge";
import { COMEDY_SOURCE_LAYERS } from "@/lib/studio-source-layers";

const SECOND = "Maak een tweede aflevering van Alles uit eigen tuin met dezelfde personages, stemmen, kleding en locatie. Bedenk een nieuwe grappige situatie rondom DESIGNER. Houd mijn uitstraling rustig en zelfverzekerd. Gebruik passende reggaemuziek en eindig met ons drieën in de tuin.";

describe("phase 5.1C customer preparation", () => {
  it("prepares the second episode without sending a provider request", () => {
    const intent = readCustomerIntent(SECOND);
    assert.equal(intent.workflow, "new_video");
    assert.equal(intent.parts.includes("episode_reuse"), true);
    assert.equal(intent.parts.includes("voice"), true);
    assert.equal(intent.parts.includes("location"), true);
    assert.equal(intent.parts.includes("outfit"), true);
    assert.equal(intent.parts.includes("music"), true);
    assert.equal(intent.parts.includes("group_end"), true);
    assert.equal(intent.parts.includes("calm"), true);
    assert.ok(readActingRemark(SECOND)?.prompt.includes("Sergio"));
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
    assert.equal(proposal.executable, false);
    assert.equal(proposal.providerCalls, 0);
    assert.equal(proposal.hcReserved, 0);
    assert.equal(proposal.episode?.script.length, 0);
    assert.equal(proposal.episode?.script.some((line) => /broek|zool/i.test(line.text)), false);
    assert.equal(proposal.episode?.continuity.some((line) => /donkerblauw|dark blue/i.test(line)), true);
    assert.equal(proposal.questions.some((question) => question.includes("grap")), true);
    assert.equal(proposal.episode?.payloads.every((item) => item.sent === false), true);
    assert.equal(proposal.questions.some((question) => question.startsWith("Welke personages")), false);
    assert.equal(proposal.dryRun?.motion.audio, false);
    assert.equal(proposal.dryRun?.sent, false);
    const audit = auditProductionRules(intent);
    assert.equal(audit.find((rule) => rule.id === "reaction-shot")?.plan, true);
    assert.equal(audit.find((rule) => rule.id === "one-face-lipsync")?.execution, false);
    assert.equal(audit.find((rule) => rule.id === "multi-face-lipsync")?.plan, false);
    assert.equal(audit.find((rule) => rule.id === "vidu-q2-720-customer-body")?.plan, false);
    const counts = productionKnowledgeCounts();
    assert.equal(counts.found, 37);
    assert.equal(counts.blocked, 7);
    assert.ok(separateStemsRequired({ hasSpeech: true, hasMusic: true }));
  });

  it("keeps photo roles apart and does not start a character without a photo", () => {
    const sentence = "Gebruik mijn gezicht van foto één, mijn kapsel van foto twee en mijn kleding van foto drie.";
    const roles = referenceAssignments(sentence);
    assert.deepEqual(roles.map((role) => role.role), ["face", "hair", "clothing"]);
    const missing = missingPayloadReferences({ required: roles.map((role) => role.role), attached: ["face"] });
    assert.deepEqual(missing, ["hair", "clothing"]);
    const proposal = buildCustomerProposal({ messages: ["Maak een personage van mij."] });
    assert.equal(proposal.workflow, "new_character");
    assert.equal(proposal.executable, false);
    assert.equal(proposal.questions.some((question) => question.includes("foto")), true);
    const cook = buildCustomerProposal({ messages: ["Maak een grappige kok met een witte koksmuts."] });
    assert.equal(cook.workflow, "new_character");
    assert.equal(cook.providerCalls, 0);
  });

  it("lists separate comedy sources and does not treat the mixed master as the only layer", () => {
    assert.equal(COMEDY_SOURCE_LAYERS.some((layer) => layer.kind === "music" && layer.separateFromMix), true);
    assert.equal(COMEDY_SOURCE_LAYERS.some((layer) => layer.kind === "voice-clone"), true);
    assert.equal(COMEDY_SOURCE_LAYERS.find((layer) => layer.label === "4F.19")?.separateFromMix, false);
    const episode = prepareSecondEpisode(readCustomerIntent(SECOND), ["CHEFF", "Rasta", "Sergio", "Tuin"]);
    assert.equal(episode?.matched.includes("Reggae"), false);
    assert.equal(episode?.matched.includes("Tuin"), true);
  });
});
