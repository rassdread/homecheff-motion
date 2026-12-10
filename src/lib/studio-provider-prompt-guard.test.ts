import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assessProviderPrompt, resolveRequestedAspectRatio } from "@/lib/studio-provider-prompt-guard";
import { resolveProductionCopyLocale } from "@/lib/studio-production-copy-locale";
import { createProposalCopyResolver } from "@/lib/studio-proposal-copy";

describe("provider prompt guard", () => {
  it("rejects unresolved story architect keys", () => {
    const result = assessProviderPrompt(
      "Single cinematic still. studio.storyArchitect.beatTranslation.departure.title.0"
    );
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "PROMPT_UNRESOLVED_KEY");
  });

  it("rejects unresolved template variables", () => {
    const result = assessProviderPrompt("Show {character} arriving in {setting} with the local cook.");
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "PROMPT_UNRESOLVED_TEMPLATE");
  });

  it("accepts a resolved Dutch scene description", () => {
    const result = assessProviderPrompt(
      "Sergio staat met CHEFF op een Rotterdamse markt. Fotorealistische mens, levensgrote mascotte, verticale compositie."
    );
    assert.equal(result.ok, true);
  });

  it("reads an explicit 9:16 request", () => {
    assert.equal(resolveRequestedAspectRatio("Verticale video 9:16 voor Reels"), "9:16");
    assert.equal(resolveRequestedAspectRatio("widescreen 16:9 film"), "16:9");
    assert.equal(resolveRequestedAspectRatio("een markt in Rotterdam"), null);
  });
});

describe("production copy locale", () => {
  it("resolves Dutch and English beat templates into sentences", () => {
    const dutch = createProposalCopyResolver("nl")(
      "studio.storyArchitect.beatTranslation.departure.title.0",
      { subject: "de buurt" }
    );
    const english = createProposalCopyResolver("en")(
      "studio.storyArchitect.beatTranslation.departure.title.0",
      { subject: "the neighbourhood" }
    );
    assert.equal(dutch.includes("studio."), false);
    assert.equal(english.includes("studio."), false);
    assert.match(dutch, /de buurt/);
    assert.match(english, /the neighbourhood/);
    assert.notEqual(dutch, english);
  });

  it("detects the language of the customer's wish", () => {
    assert.equal(
      resolveProductionCopyLocale("Maak een film over wat jouw buurt te bieden heeft."),
      "nl"
    );
    assert.equal(
      resolveProductionCopyLocale("Make a film about what your neighbourhood has to offer."),
      "en"
    );
  });
});
