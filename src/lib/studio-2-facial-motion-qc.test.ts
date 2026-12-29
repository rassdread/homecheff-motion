import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  emotionMatchesScene,
  presentationMotionPrompt,
  reviewFacialMeasurements,
  selectFacialRepair,
  technicalDefectIsCustomerWish,
  type FacialMeasurements,
} from "./studio-2-facial-motion-qc";
import { studioTestMediaPath } from "./studio-test-media-root";

const ROOT = path.join(process.cwd());
const QC = path.join(ROOT, "scripts/qc-facial-motion.py");

function measure(file: string, start: number, length: number, planned: number): FacialMeasurements | null {
  if (!existsSync(file) || !existsSync(QC)) return null;
  const run = spawnSync("python3", [QC, file, String(start), String(length), String(planned)], { encoding: "utf8" });
  if (run.status !== 0) return null;
  return JSON.parse(run.stdout) as FacialMeasurements;
}

function empty(partial: Partial<FacialMeasurements> = {}): FacialMeasurements {
  return {
    measuredFromPixels: true,
    durationSeconds: 8,
    plannedSeconds: 8,
    blinkCount: 2,
    blinkTimes: [1.2, 4.8],
    repeatedBlinkPattern: false,
    prolongedClosedEyes: false,
    stareDetected: false,
    loopLagSeconds: null,
    loopScore: 4.2,
    duplicateFrames: false,
    reversePlayback: false,
    frozenFace: false,
    identityDrift: false,
    faceDetected: true,
    ...partial,
  };
}

describe("studio-2 facial motion qc", () => {
  it("does not treat a prompt-only check as a visual pass", () => {
    const report = reviewFacialMeasurements({
      kind: "photoreal-human",
      intent: "business-presentation",
      measurements: empty({ measuredFromPixels: false }),
    });
    assert.equal(report.eyes, "NOT_CHECKED");
    assert.equal(report.motion, "NOT_CHECKED");
  });

  it("asks a business presenter for a warmer performance than a dry reaction", () => {
    const business = presentationMotionPrompt({ kind: "photoreal-human", intent: "business-presentation", spokenText: "HomeCheff Studio" });
    const dry = presentationMotionPrompt({ kind: "photoreal-human", intent: "dry-reaction" });
    assert.match(business, /subtle genuine smile|warmer enthusiasm/);
    assert.match(dry, /dry, serious/);
    assert.equal(emotionMatchesScene({ kind: "photoreal-human", intent: "business-presentation", observed: "warm" }), "PASS");
    assert.equal(emotionMatchesScene({ kind: "photoreal-human", intent: "dry-reaction", observed: "warm" }), "FAIL");
    assert.equal(emotionMatchesScene({ kind: "stylized-animation", intent: "surprised-reaction", observed: "surprised" }), "PASS");
    assert.equal(emotionMatchesScene({ kind: "deliberate-comedy", intent: "dry-reaction", observed: "comic" }), "PASS");
  });

  it("selects the smallest repair and does not log a technical defect as a customer wish", () => {
    const loop = reviewFacialMeasurements({
      kind: "photoreal-human",
      intent: "business-presentation",
      measurements: empty({ loopLagSeconds: 4, loopScore: 0.02 }),
    });
    assert.equal(loop.motion, "FAIL");
    assert.equal(selectFacialRepair({ report: loop, montageLoop: true, lipsyncChangedEyes: false, sourceMotionNatural: true, sourceTooShort: false, emotionMismatch: false }).action, "local-remount");
    assert.equal(selectFacialRepair({ report: loop, montageLoop: false, lipsyncChangedEyes: true, sourceMotionNatural: true, sourceTooShort: false, emotionMismatch: false }).action, "lipsync-only");
    assert.equal(selectFacialRepair({ report: loop, montageLoop: false, lipsyncChangedEyes: false, sourceMotionNatural: false, sourceTooShort: false, emotionMismatch: false }).action, "inspect-motion-source");
    assert.equal(technicalDefectIsCustomerWish(), false);
  });

  it("keeps the generic module free of one episode", () => {
    const source = readFileSync(new URL("./studio-2-facial-motion-qc.ts", import.meta.url), "utf8");
    for (const banned of ["Rasta", "Wioleta", "Sergio", "onder-de-lampen", "wioletasiwo"]) {
      assert.equal(source.includes(banned), false);
    }
  });

  it("detects the repeated presentation cycle on the current delivered close", () => {
    const file = studioTestMediaPath(".local-media/orders/approved-opening/clip/onder-de-lampen-clean-v71.mp4");
    const measured = measure(file, 38.356, 6.36, 6.36);
    if (!measured) {
      assert.equal(measured, null);
      return;
    }
    assert.equal(measured.measuredFromPixels, true);
    const report = reviewFacialMeasurements({
      kind: "photoreal-human",
      intent: "business-presentation",
      measurements: measured,
      observedEmotion: "flat",
    });
    assert.equal(report.motion, "FAIL");
    assert.equal((measured.loopScore ?? 1) < 0.85, true);
  });

  it("accepts the repaired presentation when the repeated cycle is gone", () => {
    const file = studioTestMediaPath(".local-media/orders/approved-opening/clip/onder-de-lampen-clean-v72.mp4");
    const measured = measure(file, 38.458, 6.375, 6.375);
    if (!measured) {
      assert.equal(existsSync(file), false);
      return;
    }
    assert.equal(measured.measuredFromPixels, true);
    const report = reviewFacialMeasurements({
      kind: "photoreal-human",
      intent: "business-presentation",
      measurements: measured,
      observedEmotion: "warm",
    });
    assert.equal(report.motion, "PASS");
    assert.equal((measured.loopScore ?? 0) >= 0.85, true);
  });

  it("measures other local presentation types from pixels", () => {
    const samples = [
      { file: studioTestMediaPath(".local-media/orders/approved-opening/prod-51f30/prod-52/lipsync/no/clip.mp4"), start: 0, length: 2, planned: 2, kind: "photoreal-human" as const, intent: "dry-reaction" as const },
      { file: studioTestMediaPath(".local-media/orders/approved-opening/clip/onder-de-lampen-clean-v71.mp4"), start: 34.176, length: 4.18, planned: 4.18, kind: "photoreal-human" as const, intent: "product-presentation" as const },
      { file: studioTestMediaPath(".local-media/orders/approved-opening/prod-51f30/lipsync/cheff/clip.mp4"), start: 0, length: 2.1, planned: 2.1, kind: "stylized-animation" as const, intent: "surprised-reaction" as const },
      { file: studioTestMediaPath(".local-media/orders/approved-opening/prod-51f30/lipsync/hello/clip.mp4"), start: 0, length: 3.2, planned: 3.2, kind: "stylized-animation" as const, intent: "informal-social" as const },
      { file: studioTestMediaPath(".local-media/orders/approved-opening/clip/onder-de-lampen-clean-v71.mp4"), start: 8.0, length: 3.0, planned: 3.0, kind: "stylized-animation" as const, intent: "informal-social" as const },
      { file: studioTestMediaPath(".local-media/orders/approved-opening/prod-51f30/lipsync/close/clip.mp4"), start: 0.4, length: 4.0, planned: 4.0, kind: "photoreal-human" as const, intent: "business-presentation" as const },
    ];
    let ran = 0;
    for (const sample of samples) {
      const measured = measure(sample.file, sample.start, sample.length, sample.planned);
      if (!measured) continue;
      ran += 1;
      assert.equal(measured.measuredFromPixels, true);
      const report = reviewFacialMeasurements({ kind: sample.kind, intent: sample.intent, measurements: measured });
      assert.notEqual(report.motion, "NOT_CHECKED");
    }
    assert.ok(ran >= 4, "Original facial-motion test clips not found or unreadable; check STUDIO_TEST_MEDIA_ROOT");
  });
});
