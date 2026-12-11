import assert from "node:assert/strict";
import test from "node:test";
import { buildComedyProductionQuote, quoteIdFor } from "@/lib/studio-generative-chat";
import {
  buildComedyStillOffer,
  comedyLipsyncPlate,
  COMEDY_STILL_HC,
  ownedProductionUpload,
  parseComedyStillId,
} from "@/lib/studio-comedy-sources";
import { getActionCost } from "@/server/studio-account/studio-action-cost-registry";

test("the extra still offer uses the locked image catalog and leaves the comedy quote unchanged", () => {
  const previous = process.env.OPENAI_IMAGE_MODEL;
  process.env.OPENAI_IMAGE_MODEL = "gpt-image-1";
  delete process.env.STUDIO_SCENE_IMAGE_MODEL;
  try {
    const offer = buildComedyStillOffer();
    const quote = buildComedyProductionQuote("nl");
    assert.equal(quoteIdFor(quote.lines), "653920f734ec8c81");
    assert.equal(quote.totalHc, 990);
    assert.equal(offer.action, "image_generation");
    assert.equal(offer.provider, "openai");
    assert.equal(offer.model, "gpt-image-1");
    assert.equal(offer.route, "/v1/images/edits");
    assert.equal(offer.hcEach, 12);
    assert.equal(COMEDY_STILL_HC, 12);
    assert.equal(offer.providerUsdEach, getActionCost("image_generation")?.reservedCostUsd);
    assert.equal(offer.extraHc, 24);
    assert.equal(offer.unchangedHc, 990);
    assert.equal(offer.combinedHc, 1014);
    assert.equal(offer.started, false);
    assert.match(offer.garden.description, /cannabisplanten/);
    assert.match(offer.garden.providerPrompt, /approved Rasta portrait/);
    assert.match(offer.basket.description, /mand/);
    assert.match(offer.continuityNote, /CHEFF/);
  } finally {
    if (previous == null) delete process.env.OPENAI_IMAGE_MODEL;
    else process.env.OPENAI_IMAGE_MODEL = previous;
  }
});

test("Rasta's speaking shots use the garden or basket still and CHEFF keeps the portrait", () => {
  assert.equal(
    comedyLipsyncPlate({
      stepId: "nl-lipsync-rasta-discovery",
      portraitUrl: "https://portrait/rasta.png",
      gardenUrl: "https://plate/garden.png",
      basketUrl: "https://plate/basket.png",
    }),
    "https://plate/garden.png"
  );
  assert.equal(
    comedyLipsyncPlate({
      stepId: "nl-lipsync-rasta-basket",
      portraitUrl: "https://portrait/rasta.png",
      gardenUrl: "https://plate/garden.png",
      basketUrl: "https://plate/basket.png",
    }),
    "https://plate/basket.png"
  );
  assert.equal(
    comedyLipsyncPlate({
      stepId: "nl-lipsync-cheff-punchline",
      portraitUrl: "https://portrait/cheff.png",
      gardenUrl: "https://plate/garden.png",
      basketUrl: "https://plate/basket.png",
    }),
    "https://portrait/cheff.png"
  );
});

test("a plate choice only accepts an owned still id or this account's upload", () => {
  assert.deepEqual(parseComedyStillId("scene:cmxgs7q14002hkw08t5y9bhuz"), {
    kind: "scene",
    id: "cmxgs7q14002hkw08t5y9bhuz",
  });
  assert.equal(parseComedyStillId("../secret"), null);
  assert.equal(parseComedyStillId("other:abc"), null);
  const userId = "cmszybweq0000jl046b7qqvt5";
  const key = `production/${userId}/plate.png`;
  assert.equal(
    ownedProductionUpload(userId, key, `https://blob.example/${key}`),
    true
  );
  assert.equal(
    ownedProductionUpload(userId, "production/someone-else/plate.png", "https://blob.example/production/someone-else/plate.png"),
    false
  );
});
