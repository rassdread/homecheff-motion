import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DUTCH_COMEDY_LINES } from "@/lib/studio-generative-chat";
import { RASTA_REPLY_LINE, SERGIO_COMEDY_LINE } from "@/lib/comedy-production-board";
import { finalBudget, finalComedyScript, finalComedyShots, finalStoryboard } from "@/lib/comedy-final-cut";
import { publicConceptBrief } from "@/lib/studio-film-concept";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import { auditProductionRules } from "@/lib/studio-2-production-knowledge";
import { buildCustomerProposal } from "@/lib/studio-2-customer-proposal";

describe("final comedy cut", () => {
  it("keeps the approved Dutch lines and the two ending lines", () => {
    const script = finalComedyScript();
    for (const line of DUTCH_COMEDY_LINES) {
      assert.ok(script.some((item) => item.subtitle === line.text));
    }
    const punch = script.find((item) => item.subtitle.includes("blowen"));
    assert.equal(punch?.spoken, "GROWN, mon ami. Niet blown!");
    assert.equal(script.some((item) => item.spoken === RASTA_REPLY_LINE), true);
    assert.equal(script.some((item) => item.spoken.startsWith("Brother")), false);
    assert.equal(script.some((item) => item.spoken === SERGIO_COMEDY_LINE), true);
    assert.equal(script.filter((item) => item.audio === "ontbreekt").length, 6);
  });

  it("prices every new motion once and does not order the spent Vidu test again", () => {
    const shots = finalComedyShots();
    const budget = finalBudget();
    const credits = shots.reduce((sum, shot) => sum + shot.motionCredits + shot.lipsyncCredits, 0);
    assert.equal(credits, budget.motionCredits + budget.lipsyncCredits);
    assert.equal(budget.spentVidu, 0.425);
    assert.ok(budget.recommendedMaxUsd > budget.remaining);
    assert.equal(shots.filter((shot) => shot.lipsyncCredits > 0).length, 8);
    assert.equal(shots.some((shot) => /sync-3|sonic/i.test(`${shot.description} ${shot.motionNote}`)), false);
  });

  it("keeps the public concept free of private names and files", () => {
    const brief = publicConceptBrief("multi-character-promo") ?? "";
    assert.match(brief, /Eén sprekend gezicht/);
    assert.equal(/sergio|cheff|rasta|victor|donovan|blowen/i.test(brief), false);
    assert.equal(publicConceptBrief("not-a-concept"), null);
    const proposal = buildCustomerProposal({
      messages: [brief, "Ik heb een kapsalon en wil een grappig filmpje met mijn collega."],
      references: [],
      locale: "nl",
    });
    assert.equal(proposal.production.choice, "cinematic_dialogue");
    assert.equal(proposal.production.experimental, false);
    const board = finalStoryboard();
    assert.equal(board.some((frame) => frame.media === null), true);
    assert.equal(board.find((frame) => frame.scene === 6)?.note.includes("niet in de film"), true);
    const rules = auditProductionRules(readCustomerIntent(brief));
    assert.equal(rules.length, 37);
    assert.equal(rules.every((rule) => rule.execution === false && rule.qualityCheck === false), true);
    assert.equal(rules.find((rule) => rule.id === "one-face-lipsync")?.prompt, true);
    assert.equal(rules.find((rule) => rule.id === "multi-face-lipsync")?.chat, false);
    assert.equal(rules.filter((rule) => rule.prompt).length, 2);
  });
});