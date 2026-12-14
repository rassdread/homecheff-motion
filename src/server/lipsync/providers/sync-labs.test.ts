import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SYNC3_MODEL,
  SYNC3_PUNCHLINE_SELECTION,
  buildSync3BoxRequest,
  buildSync3VideoRequest,
  freeGenerationsRemaining,
  listedGenerationCount,
  listedModelIds,
  sync3BoxRequestIsLocked,
  sync3RequestIsLocked,
  syncAccountView,
  syncCompletedMayBeUnchanged,
  syncGenerationRecord,
  syncStatusProvesLipsync,
} from "@/server/lipsync/providers/sync-labs";
import { CHEFF_ISOLATE_TRACK } from "@/server/lipsync/fixtures/cheff-isolate-track";
import { faceTrackInside } from "@/server/lipsync/face-box";
import { estimateSync3Usd, estimateViduLipsyncUsd, proposeSync3Hc } from "@/lib/lipsync/sync3-pricing";

describe("sync-3 request", () => {
  it("locks the model, the speaker, and leaves expressiveness to sync-3", () => {
    const body = buildSync3VideoRequest({
      videoUrl: "https://example.com/garden.mp4",
      audioUrl: "https://example.com/punchline.mp3",
      frameNumber: SYNC3_PUNCHLINE_SELECTION.frameNumber,
      coordinates: SYNC3_PUNCHLINE_SELECTION.coordinates,
    });
    assert.equal(body.model, SYNC3_MODEL);
    assert.equal(body.options.active_speaker_detection.auto_detect, false);
    assert.equal(body.options.active_speaker_detection.frame_number, 10);
    assert.deepEqual(body.options.active_speaker_detection.coordinates, [611, 277]);
    assert.equal(body.options.sync_mode, "cut_off");
    assert.equal(sync3RequestIsLocked(body), true);
    assert.equal(JSON.stringify(body).includes("lipsync-2"), false);
    assert.equal(JSON.stringify(body).includes("react-1"), false);
  });

  it("reads model ids and generation counts without treating another model as sync-3", () => {
    assert.deepEqual(listedModelIds([{ id: "lipsync-2" }, { name: "sync-3" }]), ["lipsync-2", "sync-3"]);
    assert.deepEqual(listedModelIds({ data: [{ id: "sync-3" }] }), ["sync-3"]);
    assert.equal(
      listedModelIds([{ id: "ad6ff05f-1343-43f4-b457-432beb7f8f78", name: "sync-3" }]).includes(SYNC3_MODEL),
      true,
    );
    assert.equal(listedModelIds([{ id: "lipsync-2-pro" }]).includes(SYNC3_MODEL), false);
    assert.equal(listedGenerationCount([{ id: "a" }]), 1);
    assert.equal(listedGenerationCount({ total: 3, data: [] }), 3);
    assert.equal(listedGenerationCount({ unexpected: true }), null);
  });

  it("sends one integer box per frame and does not repeat the rejected point", () => {
    assert.equal(CHEFF_ISOLATE_TRACK.length, 57);
    assert.equal(faceTrackInside(CHEFF_ISOLATE_TRACK, 362, 520), true);
    const body = buildSync3BoxRequest({
      videoUrl: "https://example.com/isolate.mp4",
      audioUrl: "https://example.com/punchline.mp3",
      boundingBoxes: CHEFF_ISOLATE_TRACK,
    });
    const text = JSON.stringify(body);
    assert.equal(sync3BoxRequestIsLocked(body), true);
    assert.equal(body.options.sync_mode, "silence");
    assert.equal(text.includes("frame_number"), false);
    assert.equal(text.includes("coordinates"), false);
    assert.equal(text.includes("611"), false);
    assert.equal(text.includes("cut_off"), false);
  });

  it("reads a free allowance and hides account identity", () => {
    const view = syncAccountView({
      account: { email: "dev@example.com", name: "Dev" },
      credentialType: "api_key",
      billingModel: "free",
      plan: { id: "free", name: "Free" },
      freeAllowance: { generations: { used: 1, max: 3 } },
      limits: { concurrency: 1, watermark: true },
      activeJobs: { generations: 0, total: 0 },
      billingUrl: "https://sync.so/billing",
      apiKey: { id: "secret" },
    });
    assert.equal(view?.billingModel, "free");
    assert.equal(view?.plan?.name, "Free");
    assert.equal(freeGenerationsRemaining(view?.freeAllowance), 2);
    assert.equal(JSON.stringify(view).includes("dev@example.com"), false);
    assert.equal(JSON.stringify(view).includes("sync.so"), false);
    assert.equal(freeGenerationsRemaining(null), null);
    assert.equal(freeGenerationsRemaining({ credits: { used: 1, max: 9 } }), null);
  });
});

describe("sync-3 generation record", () => {
  it("keeps warnings and does not treat COMPLETED before 17 December 2026 as lipsync", () => {
    const record = syncGenerationRecord({
      status: "COMPLETED",
      error: null,
      errorCode: null,
      outputDuration: 2.375,
      warnings: [{ message: "Face selection was adjusted https://api.sync.so/secret" }],
    }, 201);
    assert.equal(record.httpStatus, 201);
    assert.deepEqual(record.warnings, ["Face selection was adjusted"]);
    assert.equal(record.outputDuration, 2.375);
    assert.equal(syncCompletedMayBeUnchanged(Date.parse("2026-12-14T16:00:00Z")), true);
    assert.equal(syncCompletedMayBeUnchanged(Date.parse("2026-12-18T00:00:00Z")), false);
    assert.equal(syncStatusProvesLipsync("COMPLETED", null, Date.parse("2026-12-14T16:00:00Z")), false);
    assert.equal(syncStatusProvesLipsync("COMPLETED", null, Date.parse("2026-12-18T00:00:00Z")), false);
    assert.equal(syncStatusProvesLipsync("NO_OP", null), false);
  });
});

describe("sync-3 commercial estimate", () => {
  it("prices the measured 24 fps source and the published 25 fps card", () => {
    assert.equal(estimateSync3Usd({ durationSeconds: 2.4, framesPerSecond: 25 }), 0.3192);
    assert.equal(estimateSync3Usd({ durationSeconds: 2.4, framesPerSecond: 24 }), 0.3064);
    assert.equal(proposeSync3Hc({ durationSeconds: 2.4, framesPerSecond: 25 }), 160);
    assert.equal(estimateViduLipsyncUsd(2.4), 0.1);
    assert.equal(estimateViduLipsyncUsd(60), 1.2);
  });
});
