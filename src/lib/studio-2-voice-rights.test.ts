import assert from "node:assert/strict";
import test from "node:test";
import { LAMP_VOICE_RIGHTS, allLampVoicesVerified, voiceRightsNeedRefresh } from "@/lib/studio-2-voice-rights";

test("lamp voices stay unverified until subscription evidence is stored", () => {
  assert.equal(LAMP_VOICE_RIGHTS.length, 4);
  assert.equal(allLampVoicesVerified(), false);
  assert.equal(LAMP_VOICE_RIGHTS.every((row) => row.missingEvidence.length > 0), true);
});

test("a later episode reuses the stored rights until the subscription or terms change", () => {
  assert.equal(voiceRightsNeedRefresh({
    storedTier: "creator",
    currentTier: "creator",
    termsUpdatedAt: "2026-10-09",
    checkedTermsAt: "2026-10-09",
  }), false);
  assert.equal(voiceRightsNeedRefresh({
    storedTier: "creator",
    currentTier: "pro",
    termsUpdatedAt: "2026-10-09",
    checkedTermsAt: "2026-10-09",
  }), true);
});
