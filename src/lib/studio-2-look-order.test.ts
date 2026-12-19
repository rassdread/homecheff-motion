import assert from "node:assert/strict";
import test from "node:test";
import { interpretationRoute, planCustomerTurn } from "@/lib/studio-2-customer-ai";
import { currentProposalMessages } from "@/lib/studio-2-customer-intent";
import { lookOrderDecision, nextPlateAllowed, twoLookPlateQuote } from "@/lib/studio-2-look-order";

test("two prepared stills stay inside the ceiling and a customer cannot order them unpaid", () => {
  const quote = twoLookPlateQuote();
  assert.equal(quote.expectedUsd, 0.5797);
  assert.equal(quote.maximumUsd, 0.8);
  assert.equal(lookOrderDecision({
    fixture: true,
    localDatabase: true,
    owner: true,
    confirmed: true,
    simulate: true,
    executeLive: false,
    released: false,
    expectedUsd: quote.expectedUsd,
    maximumUsd: quote.maximumUsd,
  }).action, "simulate");
  assert.equal(lookOrderDecision({
    fixture: false,
    localDatabase: true,
    owner: false,
    confirmed: true,
    simulate: false,
    executeLive: true,
    released: true,
    expectedUsd: quote.expectedUsd,
    maximumUsd: quote.maximumUsd,
  }).code, "UNPRICED_PROVIDER_BLOCKED");
  assert.equal(lookOrderDecision({
    fixture: true,
    localDatabase: true,
    owner: true,
    confirmed: true,
    simulate: false,
    executeLive: true,
    released: false,
    expectedUsd: quote.expectedUsd,
    maximumUsd: quote.maximumUsd,
  }).code, "LIVE_NOT_RELEASED");
  assert.equal(lookOrderDecision({
    fixture: true,
    localDatabase: true,
    owner: true,
    confirmed: true,
    simulate: false,
    executeLive: true,
    released: true,
    expectedUsd: 1.2,
    maximumUsd: 0.8,
  }).code, "BUDGET_EXCEEDED");
  assert.equal(nextPlateAllowed(0.2771, 0.302649, 0.8), true);
  assert.equal(nextPlateAllowed(0.55, 0.302649, 0.8), false);
});

test("a changed spoken line is not the recorded take", async () => {
  const { recordedSpeechDrift, voiceTakeLine } = await import("@/lib/studio-2-customer-draft");
  assert.equal(recordedSpeechDrift("Verse oogst. Tot morgen.", "Verse oogst. Tot vanavond."), true);
  assert.equal(recordedSpeechDrift("Verse oogst. Tot vanavond.", "Verse oogst. Tot vanavond."), false);
  const take = voiceTakeLine({
    recordedSpoken: "",
    voiceMtimeMs: Date.parse("2026-12-18T00:52:43Z"),
    versions: [
      { spoken: "Verse oogst. Tot vanavond.", createdAtMs: Date.parse("2026-12-18T00:52:44Z") },
      { spoken: "Verse oogst. Tot morgen.", createdAtMs: Date.parse("2026-12-18T03:24:01Z") },
    ],
  });
  assert.equal(take, "Verse oogst. Tot vanavond.");
});

test("the open proposal keeps the latest instruction in each area", () => {
  const current = currentProposalMessages([
    "Maak haar charmanter.",
    "Geef haar blonde highlights.",
    "Laat haar baret staan.",
    "Nee laat de rest gewoon zoals het was.",
    "Maak van €19,95 €14,95.",
  ]);
  assert.deepEqual(current, ["Laat haar baret staan.", "Maak van €19,95 €14,95."]);
});

test("a move to another place keeps the photographic series look and orders nothing", () => {
  const sentence = "Laat mijn cartoonmascotte door mijn echte winkel lopen.";
  const turn = planCustomerTurn({ message: sentence });
  assert.match(turn.summary, /fotorealistisch/);
  assert.equal(turn.patches.some((patch) => patch.setting === "outfit"), false);
  assert.equal(interpretationRoute(sentence, turn), "local");
  const film = "Laat Rasta in het begin vrolijk zijn plantjes water geven. Dan hoor je de hakken van Designer steeds dichterbij komen. Hij draait zich om en dan begint het gesprek. Laat Designer na hun gesprek zeggen kom loop maar mee. Rasta en Cheff lopen achter haar aan naar haar eigen atelier. Daar zien ze die handgemaakte boompjes onder de lampen. Daar eindigt ook de hele film met mij erbij en onze reclame.";
  const directed = planCustomerTurn({ message: film });
  assert.match(directed.summary, /buiten beeld/);
  assert.match(directed.summary, /atelier/);
  assert.equal(directed.patches.some((patch) => patch.setting === "outfit"), false);
  assert.equal(interpretationRoute(film, directed), "local");
});
