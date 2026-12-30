import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { applyCaptionCorrection, existingCaptionCues, liveCaptionRenderArgs, parseLiveCaptionEdit } from "./studio-live-caption-revision";
import { measuredExportPeak, verifyLiveExport } from "./studio-live-export-verification";
import { planUniversalDirectorTurn } from "./studio-universal-director";
import { reuseLiveShot } from "./studio-live-shot-reuse";
import { quoteLiveCustomerProduction } from "./studio-live-customer-quote";
import { liveSubtitleAss, liveSubtitleSrt } from "./studio-live-subtitles";
import { runChatCapabilityTurn } from "./studio-chat-capability-client";
import { parseLiveTimelineEdit, planLiveTimelineEdit } from "./studio-live-timeline-edit";
import { studioTestMediaPath } from "./studio-test-media-root";
import type { LiveProductionState, LiveShotState } from "@/server/studio/live-montage-job";

test("a customer can scope an explicit correction to captions at 0 HC", () => {
  const message = "Vervang in de ondertiteling “persoonlijke affiliatelink” door “eigen affiliatelink”.";
  const plan = planUniversalDirectorTurn({ message, present: { project: true } });
  assert.equal(plan.capability?.id, "text_layers_local");
  assert.deepEqual(plan.missing, []);
  assert.equal(plan.hc, 0);
  assert.equal(plan.requiresApproval, true);
  assert.equal(plan.paidGenerationAllowed, false);
  assert.deepEqual(planUniversalDirectorTurn({ message }).missing, ["project"]);
  const edit = parseLiveCaptionEdit(message);
  assert(edit && "from" in edit);
  const source = existingCaptionCues("1\n00:00:24,200 --> 00:00:26,900\nJe persoonlijke\naffiliatelink gaat mee.\n", 41.79);
  const [changed] = applyCaptionCorrection(source, edit) ?? [];
  assert.equal(changed?.text.replace("\n", " "), "Je eigen affiliatelink gaat mee.");
  assert.deepEqual([changed?.start, changed?.end], [24.2, 26.9]);
  assert.equal(applyCaptionCorrection([...source, ...source], edit), null);
});

test("a caption-only edit refuses ambiguous, combined or unrenderable changes", () => {
  assert.deepEqual(parseLiveCaptionEdit("Maak alleen de ondertiteling groter."), { scale: 1.12 });
  assert.deepEqual(parseLiveCaptionEdit("Maak de ondertitels kleiner"), { scale: 0.9 });
  assert.equal(parseLiveCaptionEdit("Pas de ondertiteling aan"), null);
  assert.equal(parseLiveCaptionEdit("Maak de ondertiteling groter en pas de muziek aan"), null);
  assert.throws(() => existingCaptionCues("1\n00:00:00,000 --> 00:00:03,000\nTe lang", 2));
  assert.throws(() => existingCaptionCues("1\n00:00:00,000 --> 00:00:01,000\n{\\pos(100,100)}", 2));
  const cues = existingCaptionCues("1\n00:00:00,000 --> 00:00:01,000\nHallo", 2);
  assert.equal(applyCaptionCorrection(cues, { from: "Hallo", to: "{\\pos(0,0)}" }), null);
  assert.throws(() => applyCaptionCorrection(cues, { from: "Hallo", to: "nieuwe heel lange tekst ".repeat(9).trim() }));
});

test("caption exports carry rounded timestamps into the next minute", () => {
  const cues = [{ start: 59.9998, end: 61, text: "Hallo" }];
  assert.match(liveSubtitleSrt(cues), /00:01:00,000 --> 00:01:01,000/);
  assert.match(liveSubtitleAss(cues), /0:01:00\.00,0:01:01\.00/);
  assert.equal(existingCaptionCues(liveSubtitleSrt(cues), 61)[0]?.start, 60);
});

test("the chat confirmation forwards the originally proposed version even if the latest version changes", async (t) => {
  const message = "Maak alleen de ondertiteling groter.";
  const requests: Record<string, unknown>[] = [];
  let latest = 11;
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    requests.push(body);
    if (body.capabilityId) return Response.json({ ok: false, reply: "Vraag de wijziging opnieuw aan." }, { status: 409 });
    return Response.json({ sourceVersion: latest, plan: planUniversalDirectorTurn({ message, present: { project: true } }) });
  });
  const first = await runChatCapabilityTurn({ message, projectId: "private-fixture" });
  assert.equal(first?.pending?.hc, 0);
  assert.equal(first?.pending?.sourceVersion, 11);
  assert.equal(requests.length, 1);
  assert(first?.pending);
  latest = 12;
  const confirmation = await runChatCapabilityTurn({ ...first.pending, confirmed: true });
  assert.equal(requests.length, 2, "Approval submits the original offer without replanning");
  assert.equal(requests[1]?.projectId, "private-fixture");
  assert.equal(requests[1]?.sourceVersion, 11);
  assert.equal(requests[1]?.confirmed, true);
  assert.equal(confirmation?.reply, "Vraag de wijziging opnieuw aan.");
});

test("a caption revision of a nonzero-start export preserves frames and encoded audio and passes QC", (t) => {
  const require = createRequire(import.meta.url);
  const ffmpeg = require("ffmpeg-static") as string | null;
  const ffprobe = (require("ffprobe-static") as { path: string }).path;
  if (!ffmpeg) return t.skip("No bundled FFmpeg binary on this platform");
  if (!execFileSync(ffmpeg, ["-hide_banner", "-filters"], { encoding: "utf8" }).includes("Render ASS subtitles")) {
    return t.skip("FFmpeg was built without libass");
  }
  const dir = mkdtempSync(join(tmpdir(), "hc-577-fixture-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = (args: string[]) => execFileSync(ffmpeg, ["-hide_banner", "-nostdin", ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  run(["-v", "error", "-f", "lavfi", "-i", "color=c=black:s=1080x1920:r=24", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
    "-t", "1", "-threads", "2", "-c:v", "libx264", "-c:a", "aac", "-output_ts_offset", "0.083", "clean.mp4"]);
  const start = (file: string) => JSON.parse(execFileSync(ffprobe, ["-v", "error", "-show_entries", "stream=codec_type,start_time", "-of", "json", file],
    { cwd: dir, encoding: "utf8" })).streams as { codec_type: string; start_time: string }[];
  const delta = (streams: ReturnType<typeof start>) => Number(streams.find(s => s.codec_type === "video")?.start_time)
    - Number(streams.find(s => s.codec_type === "audio")?.start_time);
  const inputStart = start("clean.mp4");
  assert(Number(inputStart.find(s => s.codec_type === "video")?.start_time) > 0.05);
  const cues = applyCaptionCorrection([{ start: 0.1, end: 0.9, text: "Hallo oude versie" }], { from: "oude", to: "nieuwe" });
  assert(cues);
  writeFileSync(join(dir, "dialogue.ass"), liveSubtitleAss(cues), "utf8");
  run(["-v", "error", ...liveCaptionRenderArgs("clean.mp4", "dialogue.ass", "revision.mp4")]);
  assert(Math.abs(delta(inputStart) - delta(start("revision.mp4"))) < 0.003, "caption burn keeps the relative track start");
  const hash = (file: string) => run(["-v", "error", "-i", file, "-map", "0:a", "-c", "copy", "-f", "hash", "-"]);
  assert.equal(hash("clean.mp4"), hash("revision.mp4"));
  const luma = (file: string) => Number(run(["-v", "error", "-ss", "0.5", "-i", file, "-an", "-frames:v", "1",
    "-vf", "signalstats,metadata=print:key=lavfi.signalstats.YMAX:file=-", "-f", "null", "-"]).match(/YMAX=(\d+)/)?.[1]);
  assert.equal(luma("clean.mp4"), 16);
  assert(luma("revision.mp4") > 100, "subtitle pixels should be visible on a black source");
  const probe = JSON.parse(execFileSync(ffprobe, ["-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json", join(dir, "revision.mp4")], { encoding: "utf8" }));
  assert.equal(verifyLiveExport({ probe, expectedSeconds: 1, expectedFrameCount: 24 }).some((finding) => finding.verdict === "fail"), false);
});

test("measured export rejects missing frames, wrong shape, drift or clipping without implying creative approval", () => {
  const probe = { streams: [
    { codec_type: "video", width: 1080, height: 1920, duration: "41.792", nb_read_frames: "1003" },
    { codec_type: "audio", duration: "41.791" },
  ], format: { duration: "41.792" } };
  const input = { probe, expectedSeconds: 1003/24, expectedFrameCount: 1003, peakDbTp: measuredExportPeak("  True peak:\n Peak: -1.5 dBFS") };
  assert.equal(verifyLiveExport(input).filter((finding) => finding.verdict === "pass").length, 4);
  assert(verifyLiveExport(input).some((finding) => finding.verdict === "needs_human"));
  const altered = structuredClone(probe);
  Object.assign(altered.streams[0]!, { width: 960, nb_read_frames: "784" });
  Object.assign(altered.streams[1]!, { duration: "40.00" });
  assert.equal(verifyLiveExport({ ...input, probe: altered, peakDbTp: 0 }).filter((finding) => finding.verdict === "fail").length, 4);
  assert.equal(measuredExportPeak("unknown"), undefined);
  assert.equal(measuredExportPeak("Peak: -inf dBFS"), -120);
});

const startEnd: LiveShotState = {
  id: "scene-3", seconds: 5, speaker: "CHEFF", speech: "Kom mee.", subtitle: "Kom mee.", lipsync: true, offScreen: false,
  prompt: "Walk toward the light", endPrompt: "Cloud of smoke", motionMode: "start_end", characters: ["CHEFF"],
  characterReferenceIds: ["approved-CHEFF"], locationId: "garden", locationReferenceIds: ["garden-v2"],
  plateUrl: "private.start", plateApproved: true, endPlateUrl: "private.end", endPlateApproved: true,
  motionUrl: "private.motion", speechUrl: "private.voice", lipsyncUrl: "private.lipsync",
};

test("costless reuse retains both approved plates and sound for an unchanged shot", () => {
  const { motionUrl, speechUrl, plateUrl, endPlateUrl, lipsyncUrl, ...proposed } = startEnd;
  const reused = reuseLiveShot({ proposed, prior: startEnd, voiceMatches: true });
  assert.deepEqual([reused.motionUrl, reused.speechUrl, reused.plateUrl, reused.endPlateUrl, reused.lipsyncUrl],
    [motionUrl, speechUrl, plateUrl, endPlateUrl, lipsyncUrl]);
  const livePricing = { STUDIO_INTRO_PRICING_V567C: "on" };
  assert.equal(quoteLiveCustomerProduction([reused], {}, livePricing).totalHc, 0);
  assert(quoteLiveCustomerProduction([proposed], {}, livePricing).totalHc > 0);
});

test("changing a voice or visual reference invalidates only dependent media", () => {
  const { motionUrl, speechUrl, plateUrl, endPlateUrl, lipsyncUrl, ...proposed } = startEnd;
  assert(plateUrl && endPlateUrl && motionUrl && speechUrl && lipsyncUrl);
  const voice = reuseLiveShot({ proposed: { ...proposed, speech: "Daar gaan we." }, prior: startEnd, voiceMatches: true });
  assert.equal(voice.motionUrl, motionUrl);
  assert.equal(voice.speechUrl, undefined);
  assert.equal(voice.lipsyncUrl, undefined);
  const identity = reuseLiveShot({ proposed: { ...proposed, characterReferenceIds: ["different-CHEFF"] }, prior: startEnd, voiceMatches: false });
  assert.equal(identity.plateUrl, undefined);
  assert.equal(identity.motionUrl, undefined);
  assert.equal(identity.speechUrl, undefined);
  const end = reuseLiveShot({ proposed: { ...proposed, endPrompt: "Other ending" }, prior: startEnd, voiceMatches: true });
  assert.equal(end.plateUrl, plateUrl);
  assert.equal(end.endPlateUrl, undefined);
  assert.equal(end.motionUrl, undefined);
  assert.equal(end.speechUrl, speechUrl);
});

function timelineFixture(): LiveProductionState {
  const silent = { ...startEnd, speech: null, subtitle: null, speaker: null, lipsync: false, lipsyncUrl: undefined,
    speechUrl: undefined, seconds: 5, motionMode: "img2video" as const };
  const spoken = { ...silent, speaker: "CHEFF", subtitle: "Kom mee.", speech: "Kom mee.", offScreen: true,
    speechSeconds: 2, voiceId: "approved-voice" };
  return {
    status: "completed", previewVersion: 4, title: "Testproject", quoteHash: "fixture", messages: [], mode: "customer",
    chargeHc: false, hcReserved: 0, hcConsumed: 0, cursor: 4, providers: [],
    brandedUrl: "private.master", standaloneMusicUrl: "private.music", sfxCues: [], startedAt: "2026-12-29T00:00:00Z",
    shots: [{ ...silent, id: "opening" }, { ...silent, id: "close", motionUrl: "private.close" },
      { ...spoken, id: "say-one", speechUrl: "private.voice-1" }, { ...spoken, id: "say-two", speechUrl: "private.voice-2" }],
  };
}

test("regular Director commands edit the owned timeline at zero HC without mutating its source", () => {
  const commands = [
    "Zet de achtergrondmuziek zachter.", "Verwijder de achtergrondmuziek.", "Verwijder de geluidseffecten uit scène 2.",
    "Hergebruik de stemopname uit scène 3 in scène 4.", "Vervang alleen scène 2 door bestaande scène 1.",
    "Kort scène 2 in tot 3,5 seconden.", "Verplaats scène 3 vóór scène 1.", "Laat de eindkaart 5 seconden staan.",
    "Monteer deze productie opnieuw.",
  ];
  const source = timelineFixture();
  const original = structuredClone(source);
  const plans = commands.map((message) => {
    const edit = parseLiveTimelineEdit(message);
    assert(edit, message);
    const offered = planUniversalDirectorTurn({ message, present: { project: true } });
    assert.equal(offered.capability?.id, "montage_local", message);
    assert.equal(offered.hc, 0, message);
    assert.equal(offered.requiresApproval, true, message);
    const next = planLiveTimelineEdit(source, edit);
    assert(next.ok, message);
    return next.state;
  });
  assert.deepEqual(source, original);
  assert.equal(plans[0]?.audioLayers?.standaloneMusicVolume, 0.126);
  assert.equal(plans[1]?.musicIntent, "REMOVE_MUSIC");
  assert.equal(plans[1]?.standaloneMusicUrl, undefined);
  assert.equal(plans[3]?.shots[3]?.speechUrl, source.shots[2]?.speechUrl);
  assert.equal(plans[4]?.shots[1]?.motionUrl, source.shots[0]?.motionUrl);
  assert.equal(plans[5]?.shots[1]?.seconds, 3.5);
  assert.deepEqual(plans[6]?.shots.map((shot) => shot.id), ["say-one", "opening", "close", "say-two"]);
  assert.equal(plans[7]?.localEndCardSeconds, 5);
});

test("missing rights and unreconstructable edits are not presented as orders", () => {
  const source = timelineFixture();
  const trim = parseLiveTimelineEdit("Kort scène 3 in tot 2 seconden.");
  assert(trim);
  assert.equal(planLiveTimelineEdit(source, trim).ok, false);
  const remount = parseLiveTimelineEdit("Monteer deze productie opnieuw.");
  assert(remount);
  assert.equal(planLiveTimelineEdit({ ...source, captionOnlyRevision: true }, remount).ok, false);
  assert.equal(planLiveTimelineEdit({ ...source, sfxCues: undefined }, remount).ok, false);
  const blocked = planUniversalDirectorTurn({ message: "Monteer deze productie opnieuw.", present: { project: true, timelineUnavailable: "Oude bron ontbreekt." } });
  assert.equal(blocked.executionAvailable, false);
  assert.equal(blocked.paidGenerationAllowed, false);
  assert.equal(blocked.hc, null);
});

test("the existing montage engine exports a shortened revision using original media without changing it", async (t) => {
  const require = createRequire(import.meta.url);
  const ffmpeg = require("ffmpeg-static") as string;
  const { path: ffprobe } = require("ffprobe-static") as { path: string };
  t.mock.method(globalThis, "fetch", async () => { throw new Error("Timeline rendering must not need a network call in this fixture"); });
  const oldFfmpeg = process.env.FFMPEG_PATH;
  const oldFfprobe = process.env.FFPROBE_PATH;
  process.env.FFMPEG_PATH = ffmpeg;
  process.env.FFPROBE_PATH = ffprobe;
  t.after(() => {
    if (oldFfmpeg) process.env.FFMPEG_PATH = oldFfmpeg; else delete process.env.FFMPEG_PATH;
    if (oldFfprobe) process.env.FFPROBE_PATH = oldFfprobe; else delete process.env.FFPROBE_PATH;
  });
  const dir = mkdtempSync(join(tmpdir(), "hc-577b-real-render-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const original = studioTestMediaPath("public/fixtures/phase4f2a-clip.mp4");
  const originalAudio = studioTestMediaPath("public/fixtures/phase4f2a-tone.wav");
  const fingerprint = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
  const before = [fingerprint(original), fingerprint(originalAudio)];
  const audio = join(dir, "test-voice.wav");
  execFileSync(ffmpeg, ["-v", "error", "-i", originalAudio, "-t", "0.5", audio]);
  const source = timelineFixture();
  source.standaloneMusicUrl = undefined;
  source.musicIntent = "REMOVE_MUSIC";
  source.shots = [{ ...source.shots[0]!, seconds: 2, motionUrl: original },
    { ...source.shots[2]!, seconds: 1, motionUrl: original, speechUrl: audio, speechSeconds: 0.5 }];
  const edit = parseLiveTimelineEdit("Kort scène 1 in tot 1 seconde.");
  assert(edit);
  const candidate = planLiveTimelineEdit(source, edit);
  assert(candidate.ok && candidate.changed);
  const { assembleLiveMontage } = await import("@/server/studio/live-montage-job");
  const montage = await assembleLiveMontage(candidate.state, dir, "final", { reuseOnly: true, preserveExactSeconds: true });
  assert.equal(montage.durationSeconds, 5);
  assert.match(montage.srt, /Kom mee\./);
  const probe = JSON.parse(execFileSync(ffprobe, ["-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json", montage.full], { encoding: "utf8" }));
  assert.equal(Number(probe.streams[0]?.nb_read_frames), 120,
    `Export: ${probe.streams[0]?.nb_read_frames} frames at ${probe.streams[0]?.avg_frame_rate}; duration ${probe.format?.duration} s`);
  const findings = verifyLiveExport({ probe, expectedSeconds: 5, expectedFrameCount: 120 });
  assert.deepEqual(findings.filter((finding) => finding.verdict === "fail"), []);
  assert.deepEqual([fingerprint(original), fingerprint(originalAudio)], before);
});
