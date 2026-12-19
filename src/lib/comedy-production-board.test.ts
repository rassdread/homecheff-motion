import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CUSTOMER_VOICE_CLONE_HC,
  MEASURED_CHARACTER_USD,
  RASTA_CLOSEUP,
  cheffLipsyncPaidUsd,
  comedyLineTtsUsd,
  comedyShotList,
  PHASE_4F5F_LEDGER,
  RASTA_REPLY_LINE,
  measuredCharacterCostUsd,
  phaseTtsListUsd,
  recommendedCheffLipsyncMethod,
} from "@/lib/comedy-production-board";
import { trainingScriptContainsPunchline, SERGIO_DUTCH_TRAINING_SCRIPT } from "@/lib/comedy-sergio-dutch-script";

describe("comedy production board", () => {
  it("keeps the stated character spend and the 250 HC clone price", () => {
    assert.equal(measuredCharacterCostUsd(), 0.831229);
    assert.equal(CUSTOMER_VOICE_CLONE_HC, 250);
    assert.equal(MEASURED_CHARACTER_USD.sergio, 0.302649);
  });

  it("prices one spoken line from the published character rate", () => {
    assert.ok(comedyLineTtsUsd() > 0);
    assert.ok(comedyLineTtsUsd() < 0.01);
    assert.ok(cheffLipsyncPaidUsd() > 0.3);
    assert.equal(trainingScriptContainsPunchline(SERGIO_DUTCH_TRAINING_SCRIPT), false);
  });

  it("does not ask for a new Rasta portrait and names the still-image lipsync path", () => {
    assert.equal(RASTA_CLOSEUP.additionalPortraitRequired, false);
    assert.match(recommendedCheffLipsyncMethod(), /sync-3/);
    assert.ok(comedyShotList().some((shot) => shot.missing != null));
    assert.equal(PHASE_4F5F_LEDGER.voiceCloneInvoiceUsd, 0);
    assert.equal(PHASE_4F5F_LEDGER.ttsCharacterCostHeader, 40);
    assert.equal(PHASE_4F5F_LEDGER.lipsyncCashUsd, 0);
    assert.equal(phaseTtsListUsd(), 0.0032);
    assert.equal(RASTA_REPLY_LINE.startsWith("Broer"), true);
    assert.equal(RASTA_REPLY_LINE.includes("Brother"), false);
  });
});
