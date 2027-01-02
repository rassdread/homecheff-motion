import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultAudioLayers } from "./studio-audio-layers";
import { OWNED_MONTAGE_FORMAT, liveMontageTimelineSnapshot, ownedMontageCaptionCues, ownedMontageSource } from "./studio-owned-montage";
import { selectedProductionEditorUrl, applyEditorCaptionChanges, parseEditorWork, planEditorTimeline, prepareEditorTimeline, studioEditorUrl } from "./studio-production-editor";
import type { LiveProductionState, LiveShotState } from "@/server/studio/live-montage-job";
import { editorHc, editorQuoteHash } from "@/server/studio/production-editor";
import { privateVersionPlate } from "@/server/studio/owned-media";

const pinned = (name: string) => ownedMontageSource(name, "f".repeat(64));
const shot = (id: string): LiveShotState => ({
  id, motionUrl: pinned(id), seconds: 4, prompt: "", characters: [], continuityGroup: "kitchen",
  speaker: null, subtitle: null, speech: null, lipsync: false, offScreen: false, transitionType: "cut",
});
const source = (): LiveProductionState => ({
  ownedMontage: OWNED_MONTAGE_FORMAT, status: "awaiting_final_approval", previewVersion: 4, title: "Testmontage",
  quoteHash: "request", messages: [], mode: "customer", chargeHc: false, hcReserved: 0, hcConsumed: 0, providers: [], cursor: 3,
  brandedUrl: "https://demo.private.blob.vercel-storage.com/studio/owner/live/project/branded.mp4",
  standaloneMusicUrl: pinned("music"), musicIntent: "KEEP_EXISTING_MUSIC", audioLayers: defaultAudioLayers(), sfxCues: [],
  startedAt: "2026-12-30T00:00:00Z", localEndCardSeconds: 3, endCard: true,
  shots: [shot("open"), shot("alternate"), { ...shot("speaker"), speechUrl: pinned("dialogue"),
    captionCues: [{ start: 0.1, end: 1.5, text: "Hoi CHEF" }] }],
});

test("the editor uses the chosen historical snapshot, not the current shot list, audio level or end card", () => {
  const selected = source();
  const newer = { ...selected, previewVersion: 5, localEndCardText: "Nieuwe CTA", srt: "different",
    shots: [shot("different")], scaled: true };
  const restored = prepareEditorTimeline(newer, 4, {
    brandedUrl: selected.brandedUrl, editableTimeline: liveMontageTimelineSnapshot(selected),
  });
  assert.equal(restored.previewVersion, 4);
  assert.deepEqual(restored.shots, selected.shots);
  assert.equal(restored.localEndCardText, undefined);
  assert.equal(studioEditorUrl("project-a", 4), "/studio/app/projects/project-a/edit/4");
  assert.throws(() => prepareEditorTimeline(newer, 3, { brandedUrl: selected.brandedUrl }), /TIMELINE_SOURCE_UNAVAILABLE/);
});

test("picture, captions, text and music prepare together without mutating pinned sources or other tracks", () => {
  const original = source();
  const unchanged = structuredClone(original);
  const work = parseEditorWork({ sourceVersion: 4, activeVersion: 5, changes: [
    { kind: "replace", scene: 1, source: 2 },
    { kind: "caption", cue: 0, text: "Hoi CHEFF" },
    { kind: "endText", text: "Ontdek HomeCheff" },
    { kind: "music", change: "zachter" },
    { kind: "subtitleScale", scale: 1.12 },
  ] });
  const prepared = planEditorTimeline(original, work);
  assert.equal(prepared.shots[0]?.motionUrl, pinned("alternate"));
  assert.equal(prepared.shots[2]?.speechUrl, pinned("dialogue"));
  assert.deepEqual(ownedMontageCaptionCues(prepared.shots), [{ start: 8.1, end: 9.5, text: "Hoi CHEFF" }]);
  assert.equal(prepared.audioLayers?.standaloneMusicVolume, 0.126);
  assert.equal(prepared.standaloneMusicUrl, pinned("music"));
  const snapshot = liveMontageTimelineSnapshot(prepared);
  assert.equal(snapshot.endCardText, "Ontdek HomeCheff");
  assert.equal(snapshot.styleEdit?.subtitleScale, 1.12);
  assert.equal(snapshot.srt.includes("Hoi CHEFF"), true);
  assert.deepEqual(original, unchanged);
});

test("quote identity is independent of request order, scoped to version and uses the central rates", () => {
  const first = { kind: "music", change: "zachter" };
  const second = { kind: "caption", cue: 0, text: "Hoi CHEFF" };
  const one = parseEditorWork({ sourceVersion: 4, activeVersion: 5, changes: [first, second] });
  const two = parseEditorWork({ sourceVersion: 4, activeVersion: 5, changes: [second, first] });
  assert.deepEqual(one, two);
  assert.equal(editorHc("timeline"), 0);
  assert.equal(editorHc("captions"), 0);
  const hash = editorQuoteHash("project", one, editorHc("timeline"));
  assert.equal(editorQuoteHash("project", two, 0), hash);
  assert.notEqual(editorQuoteHash("project", { ...two, activeVersion: 6 }, 0), hash);
  assert.notEqual(editorQuoteHash("other-project", two, 0), hash);
  assert.notEqual(editorQuoteHash("project", two, 8), hash);
});

test("new generations, duplicate changes and an unavailable replacement cannot sneak into a local editor batch", () => {
  const initial = { sourceVersion: 4, activeVersion: 4 };
  assert.throws(() => parseEditorWork({ ...initial, changes: [{ kind: "generate", scene: 1 }] }), /INVALID_MONTAGE_INPUT/);
  assert.throws(() => parseEditorWork({ ...initial, changes: [
    { kind: "caption", cue: 0, text: "Hoi" }, { kind: "caption", cue: 0, text: "Hallo" },
  ] }), /INVALID_MONTAGE_INPUT/);
  assert.throws(() => parseEditorWork({ ...initial, changes: [{ kind: "subtitleScale", scale: 100 }] }), /INVALID_MONTAGE_INPUT/);
  const work = parseEditorWork({ ...initial, changes: [{ kind: "replace", scene: 1, source: 3 }] });
  assert.throws(() => planEditorTimeline(source(), work), /TIMELINE_SOURCE_UNAVAILABLE/);
});

test("caption corrections address a specific timed cue and never modify the speech or repeated neighboring subtitle", () => {
  const input = [{ start: 0, end: 1, text: "Ja" }, { start: 2, end: 4, text: "Ja" }];
  const change = applyEditorCaptionChanges(input, [{ kind: "caption", cue: 1, text: "Ja hoor" }]);
  assert.deepEqual(change.cues, [{ start: 0, end: 1, text: "Ja" }, { start: 2, end: 4, text: "Ja hoor" }]);
  assert.equal(input[1]?.text, "Ja");
  assert.throws(() => applyEditorCaptionChanges(input, [{ kind: "caption", cue: 2, text: "Nee" }]), /CAPTIONS_SOURCE_MISSING/);
});

test("source photo URLs cannot disclose a different owner's media or resolve outside the private store", () => {
  const url = "https://example.private.blob.vercel-storage.com/studio/owner/live/project/still.png";
  assert.equal(privateVersionPlate("owner", url), url);
  assert.equal(privateVersionPlate("other-owner", url), null);
  assert.equal(privateVersionPlate("owner", "https://example.public.blob.vercel-storage.com/studio/owner/still.png"), null);
});

test("edit again opens the selected family version directly, including full previews", () => {
  const active = "/api/studio/creative-production/media?projectId=earlier&version=2";
  assert.equal(selectedProductionEditorUrl(active + "&asset=full"), studioEditorUrl("earlier", 2));
  assert.equal(selectedProductionEditorUrl(active), studioEditorUrl("earlier", 2));
  for (const bad of ["", "https://example.org" + active, active + ".1", active.replace("earlier", "../")])
    assert.equal(selectedProductionEditorUrl(bad), null);
});
