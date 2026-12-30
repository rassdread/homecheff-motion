import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { applyCaptionCorrection, existingCaptionCues } from "./studio-live-caption-revision";
import { parseLiveTimelineEdit, planLiveTimelineEdit } from "./studio-live-timeline-edit";
import { liveSubtitleSrt } from "./studio-live-subtitles";
import { verifyLiveExport } from "./studio-live-export-verification";
import { studioTestMediaPath } from "./studio-test-media-root";
import {
  OWNED_MONTAGE_FORMAT, liveMontageTimelineSnapshot, ownedMontageCaptionCues, ownedMontageSource,
  parseOwnedMontageSource, planOwnedMontage, restoreOwnedVersionTimeline, withOwnedMontageCaptionCorrection,
} from "./studio-owned-montage";
import type { LiveProductionState, LiveShotState } from "@/server/studio/live-montage-job";

const reference = (id: string) => ownedMontageSource(id, "a".repeat(64));
const shot = (id: string): LiveShotState => ({
  id, motionUrl: reference(id), seconds: 4, prompt: "", characters: [], continuityGroup: "kitchen",
  speaker: null, subtitle: null, speech: null, lipsync: false, offScreen: false, transitionType: "cut",
});
const source = (): LiveProductionState => ({
  ownedMontage: OWNED_MONTAGE_FORMAT, status: "awaiting_final_approval", previewVersion: 1, title: "Testmontage",
  ownerId: "owner", projectId: "project", quoteHash: "request",
  messages: [], mode: "customer", chargeHc: false, hcReserved: 0, hcConsumed: 0, providers: [], cursor: 3,
  brandedUrl: "private.render", standaloneMusicUrl: reference("music"), musicIntent: "KEEP_EXISTING_MUSIC",
  startedAt: "2026-12-30T00:00:00Z", localEndCardSeconds: 3, endCard: true,
  sfxCues: [], shots: [shot("open"), shot("alternate"), { ...shot("speaker"), speechUrl: reference("dialogue"),
    captionCues: [{ start: 0.1, end: 1.5, text: "Hoi CHEF" }] }],
});

test("chat attachments preserve order, explicit audio roles, timing and edit context", () => {
  const input = {
    videoAssetIds: ["open", "alternate", "speaker"], audioAssetIds: ["music", "voice", "effect"],
    message: "Maak een montage van deze clips\nAudio 1: muziek\nAudio 2: dialoog scène 3 (CHEFF)\n" +
      "Audio 3: effect scène 1\nOndertiteling scène 3 0,2-2: Hallo!\nContinuïteit 1, 2: Keuken",
  };
  const plan = planOwnedMontage(input);
  assert.deepEqual(plan.scenes.map((item) => item.video), input.videoAssetIds);
  assert.deepEqual(plan.scenes[0]?.effects, ["effect"]);
  assert.equal(plan.music, "music");
  assert.equal(plan.scenes[2]?.dialogue, "voice");
  assert.equal(plan.scenes[2]?.dialogueSpeaker, "CHEFF");
  assert.deepEqual(plan.scenes[2]?.subtitles, [{ start: 0.2, end: 2, text: "Hallo!" }]);
  assert.equal(plan.scenes[0]?.continuityGroup, plan.scenes[1]?.continuityGroup);
  assert.throws(() => planOwnedMontage({ ...input, message: "Geen rollen" }), /AUDIO_ASSIGNMENT/);
  assert.throws(() => planOwnedMontage({ ...input, message: input.message + "\nAudio 1: effect scène 2" }), /AUDIO_ASSIGNMENT/);
  assert.throws(() => planOwnedMontage({ ...input, message: input.message + "\nOndertiteling scène 3 1-3: Dubbel" }), /CAPTION/);
  assert.throws(() => planOwnedMontage({ ...input, videoAssetIds: ["https://example.test/a"] }), /INPUT/);
});

test("persisted versions keep the source IDs and exact time ranges, never reconstructing an older export", () => {
  const state = source();
  const snapshot = JSON.parse(JSON.stringify(liveMontageTimelineSnapshot(state)));
  assert.deepEqual(snapshot.shots.map(({ startSeconds, endSeconds }: { startSeconds: number; endSeconds: number }) =>
    [startSeconds, endSeconds]), [[0, 4], [4, 8], [8, 12]]);
  assert.deepEqual(parseOwnedMontageSource(snapshot.shots[0].motionUrl), { assetId: "open", version: "a".repeat(64) });
  assert.equal(parseOwnedMontageSource("https://example.test/clip.mp4"), null);
  assert.deepEqual(restoreOwnedVersionTimeline({ ...state, shots: [] }, snapshot).shots, state.shots);
  assert.throws(() => restoreOwnedVersionTimeline(state, undefined), /TIMELINE_SOURCE_UNAVAILABLE/);
  assert.throws(() => restoreOwnedVersionTimeline({ ...state, ownedMontage: undefined }, snapshot), /TIMELINE_SOURCE_UNAVAILABLE/);
});

test("trim, music, captions and compatible scene reuse keep unaffected sources and earlier versions", () => {
  const original = source();
  const apply = (state: LiveProductionState, text: string) => {
    const edit = parseLiveTimelineEdit(text);
    assert(edit);
    const result = planLiveTimelineEdit(state, edit);
    assert(result.ok, result.ok ? undefined : result.reason);
    return result.state;
  };
  const shorter = apply(original, "Kort scène 1 in tot 2,5 seconden");
  assert.equal(shorter.shots[0]?.seconds, 2.5);
  assert.equal(original.shots[0]?.seconds, 4);
  assert.equal(ownedMontageCaptionCues(shorter.shots)[0]?.start, 6.6);
  const quieter = apply(shorter, "Zet de achtergrondmuziek zachter");
  assert.equal(quieter.standaloneMusicUrl, original.standaloneMusicUrl);
  assert.equal(quieter.audioLayers?.standaloneMusicVolume, 0.126);
  const cues = applyCaptionCorrection(existingCaptionCues(liveSubtitleSrt(ownedMontageCaptionCues(quieter.shots)), 14), { from: "CHEF", to: "CHEFF" });
  assert(cues);
  const corrected = { ...quieter, shots: withOwnedMontageCaptionCorrection(quieter.shots, cues) };
  const reused = apply(corrected, "Vervang scène 1 door bestaande scène 2");
  assert.equal(reused.shots[0]?.motionUrl, original.shots[1]?.motionUrl);
  assert.equal(reused.shots[2]?.speechUrl, original.shots[2]?.speechUrl);
  assert.equal(ownedMontageCaptionCues(reused.shots)[0]?.text, "Hoi CHEFF");
  const replace = parseLiveTimelineEdit("Vervang scène 1 door bestaande scène 2")!;
  assert.equal(planLiveTimelineEdit({ ...original, shots: [shot("open"), { ...shot("other"), continuityGroup: "other" }] }, replace).ok, false);
  assert.equal(planLiveTimelineEdit({ ...original, shots: [{ ...shot("open"), embeddedAudio: true }, shot("other")] }, replace).ok, false);
});

test("the existing FFmpeg renderer consumes pinned clips and separate audio without copying or changing sources in the library", async (t) => {
  const require = createRequire(import.meta.url);
  const ffmpeg = require("ffmpeg-static") as string;
  const { path: ffprobe } = require("ffprobe-static") as { path: string };
  const oldFfmpeg = process.env.FFMPEG_PATH;
  const oldFfprobe = process.env.FFPROBE_PATH;
  process.env.FFMPEG_PATH = ffmpeg;
  process.env.FFPROBE_PATH = ffprobe;
  t.after(() => {
    if (oldFfmpeg) process.env.FFMPEG_PATH = oldFfmpeg; else delete process.env.FFMPEG_PATH;
    if (oldFfprobe) process.env.FFPROBE_PATH = oldFfprobe; else delete process.env.FFPROBE_PATH;
  });
  t.mock.method(globalThis, "fetch", async () => { throw new Error("Unplanned network call"); });
  const dir = mkdtempSync(join(tmpdir(), "hc-578a-render-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const picture = studioTestMediaPath("public/fixtures/phase4f2a-clip.mp4");
  const dialogue = studioTestMediaPath("public/fixtures/phase4f2a-tone.wav");
  const fingerprint = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
  const before = [fingerprint(picture), fingerprint(dialogue)];
  const state = source();
  state.musicIntent = "REMOVE_MUSIC";
  state.standaloneMusicUrl = undefined;
  state.localEndCardSeconds = 2;
  state.localEndCardText = "Bekijk HomeCheff: 100% echt";
  state.shots = [{ ...shot("open"), seconds: 1, speechUrl: reference("dialogue"), captionCues: [{ start: 0.1, end: 0.5, text: "Hallo!" }] }];
  const { assembleLiveMontage } = await import("@/server/studio/live-montage-job");
  const exported = await assembleLiveMontage(state, dir, "final", {
    preserveExactSeconds: true, reuseOnly: true,
    sourceFiles: new Map([[reference("open"), picture], [reference("dialogue"), dialogue]]),
  });
  const probe = JSON.parse(execFileSync(ffprobe, ["-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json", exported.full], { encoding: "utf8" }));
  const findings = verifyLiveExport({ probe, expectedSeconds: 3, expectedFrameCount: 72 });
  assert.deepEqual(findings.filter((check) => check.verdict === "fail"), []);
  assert.match(exported.srt, /Hallo!/);
  assert.deepEqual(exported.subtitleCues, [{ start: 0.1, end: 0.5, text: "Hallo!" }]);
  assert.deepEqual([fingerprint(picture), fingerprint(dialogue)], before);
});
