import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { commercialProfileForOwner, customerCommercialProfile, homecheffSeriesVoiceLock, voiceOverGetsLipsync } from "./studio-commercial-roles";
import { commercialQc, commercialQcBlocksPublish } from "./studio-commercial-qc";
import { finalExportQc, customerDeliveryAllowed } from "./studio-live-qc";
import { HOMECHEFF_BRAND_VOICE_ID } from "./studio-homecheff-brand-voice";
import { RASTA_CURRENT_VOICE_ID } from "./studio-character-voice-binding";

describe("commercial roles and QC", () => {
  it("keeps HomeCheff commercial defaults off customer productions", () => {
    const series = commercialProfileForOwner("steve@homecheff.eu");
    assert.equal(series.commercialVoiceId, HOMECHEFF_BRAND_VOICE_ID);
    assert.equal(series.maxCommercialSeconds, 10);
    assert.equal(series.commercialLipsync, false);
    const customer = commercialProfileForOwner("bakker@example.test");
    assert.equal(customer.profile, "customer");
    assert.equal(customer.commercialVoiceId, null);
    assert.equal(customer.productPromotion, false);
    const chosen = customerCommercialProfile({ commercialVoiceId: "customer-voice", productPromotion: true, maxCommercialSeconds: 18 });
    assert.equal(chosen.commercialVoiceId, "customer-voice");
    assert.equal(chosen.maxCommercialSeconds, 18);
  });

  it("never lipsyncs an off-screen commercial and blocks HomeCheff voices for other customers", () => {
    assert.equal(voiceOverGetsLipsync({ role: "product-commercial", speaker: "Emma", offScreen: true, visibleSpeaker: false }), false);
    assert.equal(voiceOverGetsLipsync({ role: "character-dialogue", speaker: "Sergio", offScreen: false, visibleSpeaker: true }), true);
    assert.equal(homecheffSeriesVoiceLock({ ownerEmail: "bakker@example.test", voiceId: HOMECHEFF_BRAND_VOICE_ID }).ok, false);
    assert.equal(homecheffSeriesVoiceLock({ ownerEmail: "admin@homecheff.eu", speaker: "Emma", role: "studio-commercial", voiceId: "other" }).reason, "COMMERCIAL_VOICE_MISMATCH");
    assert.equal(homecheffSeriesVoiceLock({ ownerEmail: "admin@homecheff.eu", speaker: "Rasta", voiceId: RASTA_CURRENT_VOICE_ID }).ok, true);
  });

  it("fails stale Sergio commercials and does not pass an unmeasured check", () => {
    const stale = commercialQc({
      commercialSpeaker: "Sergio",
      commercialVoiceId: "sergio-voice",
      commercialLipsync: true,
      visibleCommercialSpeaker: true,
      reusedCommercialText: "Zelf gekookt, gemaakt of gekweekt?",
      approvedCommercialText: "Ook zo’n handgemaakt boompje?",
      spokenCommercialText: "Zelf gekookt, gemaakt of gekweekt?",
      rastaVoiceId: RASTA_CURRENT_VOICE_ID,
      commercialSeconds: 16,
      commercialMessageCount: 2,
      textOverlapCount: 0,
      voiceOverlapCount: 0,
      expectedProduct: "boompjes",
      promotedProduct: "marktplaats",
      endCardCount: 2,
      previousDuration: 52.388,
      nextDuration: 45.6,
      audioVideoDriftSeconds: 0.02,
      speakerLipsyncMismatch: false,
    });
    assert.equal(stale.find((item) => item.id === "COMMERCIAL_VOICE_MISMATCH")?.verdict, "FAIL");
    assert.equal(stale.find((item) => item.id === "UNEXPECTED_COMMERCIAL_LIPSYNC")?.verdict, "FAIL");
    assert.equal(stale.find((item) => item.id === "COMMERCIAL_DURATION_EXCEEDED")?.verdict, "FAIL");
    assert.equal(stale.find((item) => item.id === "WRONG_PRODUCT_PROMOTION")?.verdict, "FAIL");
    assert.equal(stale.find((item) => item.id === "ENDCARD_DUPLICATION")?.verdict, "FAIL");
    assert.equal(stale.find((item) => item.id === "UNEXPECTED_DURATION_CHANGE")?.verdict, "FAIL");
    assert.equal(commercialQcBlocksPublish(stale), true);

    const uncertain = commercialQc({ commercialVoiceId: HOMECHEFF_BRAND_VOICE_ID });
    assert.equal(uncertain.find((item) => item.id === "AUDIO_VIDEO_DRIFT")?.verdict, "NEEDS_REVIEW");
    assert.equal(commercialQcBlocksPublish(uncertain), true);

    const exported = finalExportQc({
      hasDialogue: true,
      hasMusic: true,
      hasSubtitles: true,
      hasBranding: true,
      hasEndCard: true,
      hasFinalPose: true,
      musicOverDialogue: false,
      commercial: {
        commercialVoiceId: "sergio-voice",
        commercialLipsync: true,
        visibleCommercialSpeaker: true,
        commercialSeconds: 16,
      },
    });
    assert.equal(exported.find((item) => item.id === "UNEXPECTED_COMMERCIAL_LIPSYNC")?.verdict, "fail");
    assert.equal(exported.find((item) => item.id === "COMMERCIAL_DURATION_EXCEEDED")?.verdict, "fail");
    assert.equal(customerDeliveryAllowed(exported), false);
    assert.equal(exported.find((item) => item.id === "AUDIO_VIDEO_DRIFT")?.verdict, "needs_human");
  });
});
