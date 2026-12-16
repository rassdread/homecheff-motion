import assert from "node:assert/strict";
import test from "node:test";
import { characterMotionInstruction } from "@/lib/studio-2-character-motion";
import { planCustomerProduction } from "@/lib/studio-2-customer-plan";
import {
  animationReadyImageLines,
  assessAnimationSource,
  cheffNeutralMasterRequest,
  imageEditCommercialDecision,
  inferForwardRequirements,
  lipsyncAwareMotionLines,
  sheetCellPixels,
} from "@/lib/forward-production-plan";

const character = {
  id: "cheff",
  name: "CHEFF",
  referenceImageUrl: "https://example.test/cheff.png",
};

test("a silent character does not prepare speech", () => {
  const plan = inferForwardRequirements("Maak een stil personage dat alleen in beeld staat.");
  assert.equal(plan.speak, false);
  assert.equal(animationReadyImageLines(plan), "");
  assert.equal(assessAnimationSource(plan).motionAllowed, true);
});

test("an explanation prepares speaking before the image", () => {
  const text = "Laat CHEFF uitleggen hoe HomeCheff werkt.";
  const plan = planCustomerProduction({ presetId: "red_carpet_moment", requestText: text, hasPortrait: true });
  assert.equal(plan.forward.speak, true);
  assert.equal(plan.forward.speaker, "CHEFF");
  assert.equal(plan.forward.facialAnimationAfterMotion, true);
  assert.match(animationReadyImageLines(plan.forward), /neutral reference/);
  assert.match(characterMotionInstruction({ characters: [character], requestText: text }), /not required for every technique/);
});

test("an open smile stays unverified and does not pretend to be a proven block", () => {
  const plan = inferForwardRequirements("Laat CHEFF uitleggen hoe HomeCheff werkt.");
  const blocked = assessAnimationSource(plan, { mouth: "open_smile" });
  assert.equal(blocked.checks.find((check) => check.id === "mouth")?.status, "unverified");
  assert.equal(blocked.motionAllowed, true);
  const request = cheffNeutralMasterRequest();
  assert.equal(request.replacesIdentity, false);
  assert.equal(request.executable, false);
});

test("a prepared speaking character can continue", () => {
  const plan = inferForwardRequirements("Laat CHEFF uitleggen hoe HomeCheff werkt.");
  const ready = assessAnimationSource(plan, { mouth: "neutral_closed", neutralMasterApproved: true, angle: "compatible" });
  assert.equal(ready.motionAllowed, true);
});

test("a conversation keeps the listener separate", () => {
  const plan = inferForwardRequirements("CHEFF en Rasta in de tuin. CHEFF praat. Rasta luistert.");
  assert.equal(plan.otherCharacter, true);
  assert.equal(plan.speaker, "CHEFF");
  assert.equal(plan.listener, "Rasta");
  assert.match(lipsyncAwareMotionLines(plan), /listener reacts/);
});

test("walking and speaking keeps the mouth available", () => {
  const plan = inferForwardRequirements("CHEFF loopt en legt uit.");
  assert.equal(plan.walk, true);
  assert.equal(plan.speak, true);
  assert.match(lipsyncAwareMotionLines(plan), /Walking continues/);
});

test("turning during speech asks for a visible jaw", () => {
  const plan = inferForwardRequirements("CHEFF draait naar Rasta en zegt hallo.");
  assert.equal(plan.headTurn, true);
  assert.equal(plan.speak, true);
  assert.match(lipsyncAwareMotionLines(plan), /mouth and jaw visible/);
});

test("a listener does not receive speech preparation", () => {
  const plan = inferForwardRequirements("Rasta luistert in de tuin.");
  assert.equal(plan.listen, true);
  assert.equal(plan.speak, false);
  assert.equal(plan.listener, "Rasta");
});

test("a clothing change stays separate from the face plan", () => {
  const plan = inferForwardRequirements("CHEFF in andere kleding.");
  assert.equal(plan.clothingChange, true);
  assert.equal(plan.speak, false);
});

test("a recurring episode is marked for reuse", () => {
  const plan = inferForwardRequirements("dezelfde CHEFF in een nieuwe aflevering");
  assert.equal(plan.reuseEpisode, true);
});

test("subtitles and separate languages stay editable", () => {
  const plan = inferForwardRequirements("Engelse tekst en Nederlandse ondertiteling");
  assert.equal(plan.laterText, true);
  assert.equal(plan.subtitles, true);
  assert.deepEqual(plan.languages, ["nl", "en"]);
  assert.match(animationReadyImageLines({ ...plan, speak: true, facialAnimationAfterMotion: true }), /separate layers/);
});

test("missing visual proof stays unverified and does not pretend to pass", () => {
  const plan = inferForwardRequirements("Laat CHEFF uitleggen hoe HomeCheff werkt.");
  const unknown = assessAnimationSource(plan, {});
  assert.equal(unknown.checks.find((check) => check.id === "mouth")?.status, "unverified");
  assert.equal(unknown.motionAllowed, true);
});

test("an incompatible head angle blocks later speech motion", () => {
  const plan = inferForwardRequirements("Laat CHEFF uitleggen hoe HomeCheff werkt.");
  const blocked = assessAnimationSource(plan, { angle: "incompatible", neutralMasterApproved: true });
  assert.equal(blocked.motionAllowed, false);
});

test("image editing still has no HC price", () => {
  const decision = imageEditCommercialDecision();
  assert.equal(decision.executable, false);
  assert.equal(decision.hc, null);
  assert.match(decision.minimumDecision, /image_edit/);
});

test("a 5 by 9 sheet at the current edit size is too small for this close-up", () => {
  const cells = sheetCellPixels({
    sheetWidth: 1024,
    sheetHeight: 1536,
    cols: 5,
    rows: 9,
    targetWidth: 362,
    targetHeight: 520,
  });
  assert.equal(cells.enoughForTarget, false);
  assert.equal(cells.cellWidth < 362, true);
});
