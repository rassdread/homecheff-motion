import assert from "node:assert/strict";
import test from "node:test";
import { emptyDraft, undoProductionDraft } from "@/lib/studio-2-customer-draft";
import { planTrackEdit, recoverTracks } from "@/lib/studio-2-production-tracks";

const LAYERS = [
  { kind: "final-mixed", present: true, separateFromMix: false },
  { kind: "picture", present: true, separateFromMix: false },
  { kind: "music", present: true, separateFromMix: true },
  { kind: "voice-line", present: true, separateFromMix: true },
  { kind: "timeline", present: true, separateFromMix: true },
  { kind: "logo", present: true, separateFromMix: true },
  { kind: "end-card", present: true, separateFromMix: true },
];

test("a mixed export with separate stems is a partial recovery", () => {
  const recovered = recoverTracks(LAYERS);
  assert.equal(recovered.recovery, "partial");
  assert.equal(recovered.tracks.find((track) => track.kind === "video")?.separate, false);
  assert.equal(recovered.tracks.find((track) => track.kind === "music")?.separate, true);
  assert.equal(recovered.tracks.find((track) => track.kind === "voice")?.separate, true);
});

test("an export without stems is export-only", () => {
  assert.equal(recoverTracks([{ kind: "final-mixed", present: true, separateFromMix: false }]).recovery, "export-only");
});

test("a subtitle sentence does not touch the voice", () => {
  const plan = planTrackEdit("Verander tomaatjes in tomaten in de ondertiteling.");
  assert.deepEqual(plan.changed, ["ondertitel"]);
  assert.equal(plan.reused.includes("stem"), true);
  assert.equal(plan.external, "none");
});

test("a spoken replacement needs a new voice and lipsync", () => {
  const plan = planTrackEdit("Laat Rasta paprika's zeggen in plaats van tomaten.");
  assert.equal(plan.changed.includes("stem"), true);
  assert.equal(plan.external, "lipsync");
  assert.equal(plan.confirm, true);
});

test("softer music leaves the subtitle", () => {
  const plan = planTrackEdit("Maak de achtergrondmuziek zachter.");
  assert.deepEqual(plan.changed, ["muziek"]);
  assert.equal(plan.reused.includes("ondertitel"), true);
});

test("undo does not name a new track", () => {
  assert.deepEqual(planTrackEdit("Maak mijn laatste wijziging ongedaan.").changed, []);
});

test("typing an undo sentence does not hide the subtitle change", () => {
  const original = { ...emptyDraft("p", "v", 3), subtitle: "Tomaatjes" };
  const changed = { ...original, subtitle: "Tomaten" };
  const typed = { ...changed, prompt: "Maak mijn laatste wijziging ongedaan." };
  const undone = undoProductionDraft([original, changed], typed);
  assert.equal(undone?.current.subtitle, "Tomaatjes");
  assert.notEqual(undone?.current.subtitle, "Tomaten");
});

test("undoing music keeps the subtitle change", () => {
  const original = { ...emptyDraft("p", "v", 3), subtitle: "Tomaatjes", musicVolume: 1 };
  const subtitled = { ...original, subtitle: "Tomaten" };
  const quieter = { ...subtitled, musicVolume: 0.8 };
  const undone = undoProductionDraft([original, subtitled], quieter);
  assert.equal(undone?.current.subtitle, "Tomaten");
  assert.equal(undone?.current.musicVolume, 1);
});
