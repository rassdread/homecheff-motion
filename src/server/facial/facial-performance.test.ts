import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BASE_SPEAKING_CYCLE_STEP_SECONDS } from "@/lib/speaking-mouth-cycle";
import { RHUBARB_SHAPE_SPECS, jawOpenAmount } from "@/server/facial/rhubarb-shapes";
import { buildVisemeTimeline, samplesForShape } from "@/server/facial/viseme-timeline";
import {
  CHEFF_NEUTRAL_MOUTH_PROBE,
  CHEFF_PUNCHLINE,
  CHEFF_PUNCHLINE_EXPRESSIONS,
  CHEFF_PUNCHLINE_RHUBARB_CUES,
  CHEFF_PUNCHLINE_USED_SHAPES,
  assessDutchPunchlineTiming,
  cheffIsolateRig,
  mouthCoverIsPublishable,
} from "@/server/facial/cheff-punchline";
import { applyJawOpen, canCompositeMouth, faceSimilarity, followFaceBox, missingCalibrationAnchors, reviseReference } from "@/server/facial/facial-rig";
import { compositeMouthPatch } from "@/server/facial/mouth-compositor";
import { ceilingRetailEuro, cheffMouthPreparationQuote, spokenSecondComparison, volumeScenario } from "@/server/facial/preparation-cost";
import { decideSpeechPreparation, protectListenerMouth, selectiveRerenderPlan } from "@/server/facial/performance-plan";
import { selectedTechnique } from "@/server/facial/selected-technique";
import { FACIAL_WORKER_OBSERVATION, workerCanRunRhubarb, workerMatchesRepository } from "@/server/facial/worker-readiness";

describe("rhubarb shapes", () => {
  it("matches the official Preston Blair set", () => {
    assert.equal(RHUBARB_SHAPE_SPECS.A.lipClosure, true);
    assert.equal(RHUBARB_SHAPE_SPECS.A.summary.includes("P"), true);
    assert.equal(RHUBARB_SHAPE_SPECS.B.teeth, true);
    assert.equal(RHUBARB_SHAPE_SPECS.F.rounded, 1);
    assert.equal(RHUBARB_SHAPE_SPECS.G.extended, true);
    assert.equal(RHUBARB_SHAPE_SPECS.H.tongue, true);
    assert.equal(RHUBARB_SHAPE_SPECS.X.lipClosure, true);
    assert.equal(jawOpenAmount("D") > jawOpenAmount("B"), true);
    assert.equal(jawOpenAmount("A"), 0);
  });
});

describe("cheff punchline timeline", () => {
  const samples = buildVisemeTimeline({
    cues: CHEFF_PUNCHLINE_RHUBARB_CUES,
    durationSeconds: CHEFF_PUNCHLINE.audioSeconds,
    framesPerSecond: CHEFF_PUNCHLINE.framesPerSecond,
    expressions: CHEFF_PUNCHLINE_EXPRESSIONS,
  });

  it("keeps the short M closure and does not use the 350 ms cycle", () => {
    assert.equal(BASE_SPEAKING_CYCLE_STEP_SECONDS, 0.35);
    const closures = samplesForShape(samples, "A").filter((sample) => sample.timeSeconds >= 0.57 && sample.timeSeconds < 0.65);
    assert.ok(closures.length >= 1);
    assert.equal(closures.every((sample) => sample.lipClosure && sample.openness === 0 && sample.blendWeight === 0), true);
  });

  it("rests during the pause and keeps expression off the viseme", () => {
    const pause = samples.find((sample) => sample.timeSeconds >= 1.2 && sample.timeSeconds < 1.3);
    assert.equal(pause?.viseme, "X");
    assert.equal(pause?.listening, true);
    assert.equal(pause?.expressionId, "look-at-partner");
    const grown = samples.find((sample) => sample.timeSeconds >= 0.1 && sample.timeSeconds < 0.2);
    assert.equal(grown?.viseme, "D");
    assert.equal(grown?.expressionId, "warning");
  });

  it("covers the full recording, which is longer than the motion clip", () => {
    assert.ok(CHEFF_PUNCHLINE.audioSeconds > CHEFF_PUNCHLINE.videoSeconds);
    assert.ok((samples.at(-1)?.timeSeconds ?? 0) > 2.3);
    assert.equal(CHEFF_PUNCHLINE_USED_SHAPES.includes("G"), false);
  });

  it("records the Dutch recognizer gaps without inventing a new transcript", () => {
    const codes = assessDutchPunchlineTiming(CHEFF_PUNCHLINE_RHUBARB_CUES).map((issue) => issue.code);
    assert.deepEqual(codes, ["english-acoustic-model", "missed-bilabial", "unexpected-closure", "rest-too-short"]);
  });

  it("does not copy the speaker mouth onto the listener", () => {
    const listener = protectListenerMouth(samples);
    assert.equal(listener.every((sample) => sample.viseme === "X" && sample.jaw === 0), true);
    assert.equal(samples.some((sample) => sample.viseme === "D"), true);
  });
});

describe("facial rig", () => {
  it("keeps an older version when the reference changes", () => {
    const current = cheffIsolateRig();
    const next = reviseReference(current, { characterVersion: "v2", referenceId: "new-portrait" });
    assert.equal(current.characterVersion, "punchline-isolate-v1");
    assert.equal(current.anchors.mouthLeft?.x, 127);
    assert.equal(next.characterVersion, "v2");
    assert.equal(next.approvalStatus, "unapproved");
    assert.deepEqual(next.anchors, {});
    assert.equal(missingCalibrationAnchors(current).length, 0);
    assert.equal(current.generalTracking, false);
    assert.equal(current.calibration, "manual");
  });

  it("refuses to paste a frontal mouth onto a turned face", () => {
    const blocked = canCompositeMouth({
      assetPose: "frontal",
      targetPose: "threeQuarterLeft",
      perspectiveWarpReady: false,
    });
    assert.equal(blocked.ok, false);
    const same = canCompositeMouth({
      assetPose: "threeQuarterLeft",
      targetPose: "threeQuarterLeft",
      perspectiveWarpReady: false,
    });
    assert.equal(same.ok, true);
  });

  it("shifts anchors with a face box without calling that tracking", () => {
    const moved = followFaceBox(cheffIsolateRig().anchors, [115, 65, 313, 459], [125, 57, 315, 468]);
    assert.equal(moved.mouthLeft?.x, 137);
    assert.equal(moved.mouthLeft?.y, 319);
  });
});

describe("preparation boundaries", () => {
  it("rejects the local mouth cover", () => {
    assert.equal(mouthCoverIsPublishable(CHEFF_NEUTRAL_MOUTH_PROBE), false);
    assert.equal(CHEFF_NEUTRAL_MOUTH_PROBE.doubleMouth, true);
    assert.equal(CHEFF_NEUTRAL_MOUTH_PROBE.publish, false);
  });

  it("prices seven existing stills and does not add a tariff", () => {
    const quote = cheffMouthPreparationQuote();
    assert.equal(quote.perImageHc, 12);
    assert.equal(quote.shapesRequired, 7);
    assert.equal(quote.sheetAttemptHc, 12);
    assert.equal(quote.separateImageCeilingHc, 84);
    assert.equal(quote.newTariff, false);
    assert.equal(quote.existingClosedMouthReusable, false);
    assert.equal(quote.otherAnglesIncluded, false);
    assert.equal(ceilingRetailEuro(), 1.4);
  });

  it("compares providers without activating native billing", () => {
    const once = spokenSecondComparison();
    assert.equal(once.nativeCustomerHcActive, 0);
    assert.equal(once.nativeProviderUsd, 0);
    assert.equal(once.viduCustomerHc, 100);
    assert.equal(once.cpuEuro, "UNKNOWN");
    assert.equal(volumeScenario(10).viduCustomerHc, 1000);
    assert.equal(volumeScenario(1000).preparationHcCeiling, 84);
    assert.equal(volumeScenario(1000).nativeProviderUsd, 0);
  });

  it("hides the customer control and leaves native off", () => {
    const decision = decideSpeechPreparation({
      character: {
        characterId: "cheff",
        characterVersion: "punchline-isolate-v1",
        voiceId: "victor",
        approvedReference: true,
        mouthAssetsForPose: false,
        calibration: "manual",
      },
      preferredProvider: "native",
    });
    assert.equal(decision.nativeAvailable, false);
    assert.equal(decision.showCustomerControl, false);
    assert.equal(decision.provider, "blocked");
    assert.equal(decision.speechReady, false);
    assert.ok(decision.missing.includes("mouth-assets"));
  });

  it("changes only the last line when the rest of the video stays", () => {
    const plan = selectiveRerenderPlan("Laat CHEFF de laatste zin sarcastischer zeggen en houd de rest van de video hetzelfde.");
    assert.equal(plan.fullRegen, false);
    assert.deepEqual(plan.parts, ["voice-interval", "expression-interval"]);
  });

  it("selects pose-matched drawings and leaves the worker undeployed", () => {
    assert.equal(selectedTechnique().id, "pose-matched-viseme-composite");
    assert.equal(selectedTechnique().gpu, "none");
    assert.equal(workerMatchesRepository(FACIAL_WORKER_OBSERVATION.liveSha, FACIAL_WORKER_OBSERVATION.repositorySha), false);
    assert.equal(workerCanRunRhubarb({ rhubarbOnWorker: false, licenseNoticeIncluded: true }), false);
    assert.equal(FACIAL_WORKER_OBSERVATION.gpuRequired, false);
    assert.equal(FACIAL_WORKER_OBSERVATION.additionalSubscription, false);
  });

  it("tracks mouth scale and rotation and keeps the upper face still while the jaw opens", () => {
    const rig = cheffIsolateRig();
    const moved = faceSimilarity(
      { x: 10, y: 20 },
      { x: 30, y: 20 },
      { x: 12, y: 18 },
      { x: 52, y: 18 },
    );
    assert.equal(moved.scale, 2);
    assert.ok(Math.abs(moved.rotation) < 0.001);
    const opened = applyJawOpen(rig.anchors, 1, 8);
    assert.equal(opened.eyeLeft?.y, rig.anchors.eyeLeft?.y);
    assert.equal(opened.nose?.y, rig.anchors.nose?.y);
    assert.ok((opened.chin?.y ?? 0) > (rig.anchors.chin?.y ?? 0));
    assert.ok((opened.lowerLip?.y ?? 0) > (rig.anchors.lowerLip?.y ?? 0));
  });

  it("replaces only pixels inside the mouth ellipse", () => {
    const width = 6;
    const height = 6;
    const frame = new Uint8ClampedArray(width * height * 4);
    const patch = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < frame.length; i += 4) {
      frame[i] = 10;
      patch[i] = 200;
      frame[i + 3] = 255;
      patch[i + 3] = 255;
    }
    const outside = frame[0];
    const result = compositeMouthPatch({
      frame,
      width,
      height,
      patch,
      ellipse: { centerX: 3, centerY: 3, radiusX: 1.2, radiusY: 1.2, feather: 1 },
    });
    assert.equal(frame[0], outside);
    assert.ok(result.changedPixels > 0);
    assert.ok(result.preservedPixels > 0);
    assert.ok(frame[(3 * width + 3) * 4] > outside);
  });
});
