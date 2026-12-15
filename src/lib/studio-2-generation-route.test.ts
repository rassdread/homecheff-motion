import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { routeStudioGeneration } from "@/lib/studio-motion-route";
import {
  buildViduReferenceToVideoRequest,
  documentedCreditUsd,
  documentedQ2Reference720Credits,
  documentedQ2Turbo720Credits,
  reference2VideoLiveEnabled,
} from "@/lib/vidu-reference-request";

describe("studio generation route", () => {
  it("animates one photograph without a new portrait", () => {
    const plan = routeStudioGeneration({
      requestText: "Laat deze foto tot leven komen.",
      characterCount: 1,
      startFrame: "http://127.0.0.1/portrait.png",
    });
    assert.equal(plan.method, "img2video");
    assert.equal(plan.estimatedHc, 80);
    assert.equal(plan.execute, false);
  });

  it("prepares a plate for a person in a new place", () => {
    const plan = routeStudioGeneration({
      requestText: "Laat mij over de rode loper lopen terwijl fotografen mijn naam roepen.",
      characterCount: 1,
      hasLocation: true,
    });
    assert.equal(plan.method, "prepare_then_img2video");
    assert.equal(plan.estimatedHc, 92);
    assert.equal(plan.nativeReferenceAvailable, true);
    assert.equal(plan.execute, false);
  });

  it("keeps two characters on one prepared plate", () => {
    const plan = routeStudioGeneration({
      requestText: "Maak een nieuwe comedy met Rasta en CHEFF in dezelfde tuin.",
      characterCount: 2,
      hasLocation: true,
    });
    assert.equal(plan.method, "prepare_then_img2video");
    assert.match(plan.reason, /not called/);
  });

  it("reuses an approved plate", () => {
    const plan = routeStudioGeneration({
      requestText: "Maak een nieuwe video met mijn vaste presentator.",
      characterCount: 1,
      hasLocation: true,
      hasPreparedPlate: true,
    });
    assert.equal(plan.method, "img2video");
    assert.equal(plan.estimatedHc, 80);
  });

  it("uses start and end frames for a walk across the room", () => {
    const plan = routeStudioGeneration({
      requestText: "Laat hem opstaan en naar de andere kant van de kamer lopen.",
      characterCount: 1,
      startFrame: "http://127.0.0.1/start.png",
      endFrame: "http://127.0.0.1/end.png",
    });
    assert.equal(plan.method, "start_end");
    assert.equal(plan.execute, false);
  });

  it("does not send a product and a person as two keyframes", () => {
    const plan = routeStudioGeneration({
      requestText: "Laat mijn product zien in een luxe reclamevideo.",
      characterCount: 1,
      hasProduct: true,
    });
    assert.equal(plan.method, "prepare_then_img2video");
  });
});

describe("offline reference request", () => {
  it("puts each reference in the image array and stays offline", () => {
    const request = buildViduReferenceToVideoRequest({
      action: "The player kicks the ball into the goal.",
      references: [
        { url: "http://127.0.0.1/rasta.png", role: "identity", characterId: "rasta" },
        { url: "http://127.0.0.1/shirt.png", role: "clothing", characterId: "rasta" },
        { url: "http://127.0.0.1/cheff.png", role: "identity", characterId: "cheff" },
      ],
    });
    assert.equal(reference2VideoLiveEnabled(), false);
    assert.equal(request.live, false);
    assert.equal(request.body.model, "viduq2");
    assert.deepEqual(request.body.images, [
      "http://127.0.0.1/rasta.png",
      "http://127.0.0.1/shirt.png",
      "http://127.0.0.1/cheff.png",
    ]);
    assert.match(request.body.prompt, /@1/);
    assert.match(request.body.prompt, /@3/);
    assert.equal(request.body.audio, false);
    assert.equal(documentedQ2Turbo720Credits(5), 48);
    assert.equal(documentedQ2Reference720Credits(5), 45);
    assert.equal(documentedCreditUsd(48), 0.24);
    assert.equal(documentedQ2Turbo720Credits(30), null);
  });
});
