import assert from "node:assert/strict";
import test from "node:test";
import {
  applyEditCommand,
  applyOwnLines,
  chooseTextPosition,
  duckedMusicVolume,
  fixtureTranslation,
  subjectsFromDetections,
  subtitlesToSrt,
  timeCustomerLines,
  visibleWording,
  visionSampleTimes,
} from "@/lib/studio-2-direction";
import { emptyMediaEdit, parseMediaEdit } from "@/lib/studio-2-media-edit";

test("text avoids a subject that moves into the first candidate", () => {
  const early = chooseTextPosition({
    start: 0,
    end: 4,
    blocked: [{ x: 0.7, y: 0.1, w: 0.25, h: 0.25, start: 0, end: 8 }],
  });
  assert.equal(early.x < 0.5, true);
  const later = chooseTextPosition({
    start: 8,
    end: 12,
    blocked: [{ x: 0.7, y: 0.1, w: 0.25, h: 0.25, start: 0, end: 8 }],
  });
  assert.equal(later.clear, true);
  const stable = chooseTextPosition({
    start: 0,
    end: 4,
    blocked: [{ x: 0.7, y: 0.1, w: 0.25, h: 0.25, start: 0, end: 8 }],
  });
  assert.equal(stable.x, early.x);
  assert.equal(stable.y, early.y);
});

test("four customer lines share a short video by reading time", () => {
  const lines = timeCustomerLines(8, ["Ontdek HomeCheff", "Rechtstreeks uit jouw buurt", "Zelfgemaakt met liefde", "Meld je vandaag nog aan"]);
  assert.equal(lines.length, 4);
  assert.equal(lines[0]?.start, 0);
  assert.equal(lines[3]?.end, 8);
  assert.ok(lines[1]!.start >= lines[0]!.end - 0.01);
  const long = timeCustomerLines(60, ["Kort", "Een veel langere zin voor hetzelfde scherm"]);
  assert.ok(long[1]!.end - long[1]!.start > long[0]!.end - long[0]!.start);
});

test("a manual text stays put when automatic placement runs again", () => {
  const edit = emptyMediaEdit();
  edit.layers = [{ id: "hand", kind: "text", text: "Blijf hier", x: 0.8, y: 0.4, start: 1, end: 3, size: 4, locked: true }];
  const next = applyOwnLines({ edit, lines: ["Ontdek HomeCheff"], duration: 10, blocked: [] });
  const kept = next.layers.find((layer) => layer.id === "hand");
  assert.equal(kept?.x, 0.8);
  assert.equal(next.layers.some((layer) => layer.text === "Ontdek HomeCheff"), true);
});

test("languages, pronunciation and ducking stay independent", () => {
  assert.equal(fixtureTranslation("Ontdek HomeCheff", "en").text, "Discover HomeCheff");
  assert.equal(fixtureTranslation("HomeCheff", "en").translated, false);
  assert.equal(visibleWording("GROWN {spoken:blown} [excited]"), "GROWN");
  assert.ok(duckedMusicVolume(0.4, true) < 0.4);
  assert.equal(duckedMusicVolume(0.4, false), 0.4);
  const edit = applyEditCommand(emptyMediaEdit(), "Zet Engelse teksten in beeld en laat de ondertiteling Nederlands.", 12);
  assert.equal(edit.overlayLanguage, "en");
  assert.equal(edit.subtitleLanguage, "nl");
  const srt = subtitlesToSrt([
    { id: "s", kind: "subtitle", text: "Ontdek wat jouw buren maken", x: 0.5, y: 0.8, start: 1, end: 3, size: 3, language: "nl" },
  ]);
  assert.match(srt, /00:00:01,000 --> 00:00:03,000/);
  assert.match(srt, /Ontdek wat jouw buren maken/);
});

test("a long line keeps its full rectangle off a person and inside the frame", () => {
  const person = { x: 0.62, y: 0.12, w: 0.34, h: 0.75, start: 0, end: 10 };
  const place = chooseTextPosition({
    start: 0,
    end: 8,
    blocked: [person],
    text: "Ontdek wat jouw buren vandaag zelf maken en haal het verse aanbod in huis",
    frameW: 320,
    frameH: 180,
  });
  assert.equal(place.clear, true);
  assert.equal(overlaps(place.box, person), false);
  assert.ok(place.box.x >= 0.07);
  assert.ok(place.box.x + place.box.w <= 0.93);
  assert.ok(place.size >= 2);
});

test("text stays in one place while a person crosses the frame", () => {
  const blocked = [
    { x: 0.68, y: 0.4, w: 0.28, h: 0.5, start: 0, end: 4 },
    { x: 0.04, y: 0.4, w: 0.28, h: 0.5, start: 4, end: 8 },
  ];
  const first = chooseTextPosition({ start: 0, end: 8, blocked, text: "Ontdek HomeCheff", frameW: 1280, frameH: 720 });
  const second = chooseTextPosition({ start: 0, end: 8, blocked, text: "Ontdek HomeCheff", frameW: 1280, frameH: 720 });
  assert.equal(first.clear, true);
  assert.equal(first.x, second.x);
  assert.equal(first.y, second.y);
  assert.ok(first.y < 0.35);
});

test("a position command does not change language or wording", () => {
  const edit = emptyMediaEdit();
  edit.overlayLanguage = "en";
  edit.layers = [
    { id: "promo", kind: "text", text: "Discover HomeCheff", x: 0.4, y: 0.2, start: 0, end: 4, size: 4, language: "en" },
    { id: "sub", kind: "subtitle", text: "Ontdek wat jouw buren maken", x: 0.5, y: 0.82, start: 0, end: 4, size: 3, language: "nl" },
  ];
  const moved = applyEditCommand(edit, "Zet de tekst rechtsboven.", 8);
  assert.equal(moved.layers[0]?.text, "Discover HomeCheff");
  assert.equal(moved.layers[0]?.language, "en");
  assert.equal(moved.overlayLanguage, "en");
  assert.equal(moved.layers[0]?.x, 0.78);
  assert.equal(moved.layers[0]?.y, 0.18);
  assert.equal(moved.layers[1]?.text, "Ontdek wat jouw buren maken");
  const grown = applyEditCommand({
    ...edit,
    layers: [
      edit.layers[0]!,
      { id: "two", kind: "text", text: "From your neighbourhood", x: 0.5, y: 0.3, start: 4, end: 8, size: 4, language: "en" },
      edit.layers[1]!,
    ],
  }, "Maak de tweede tekst groter.", 8);
  assert.equal(grown.layers[0]?.size, 4);
  assert.equal(grown.layers[0]?.text, "Discover HomeCheff");
  assert.equal(grown.layers[1]?.size, 5);
  assert.equal(grown.layers[1]?.language, "en");
  const subtitle = applyEditCommand(edit, "Maak de ondertiteling iets groter.", 8);
  assert.equal(subtitle.layers[0]?.text, "Discover HomeCheff");
  assert.equal(subtitle.layers[1]?.size, 4);
});

test("semantic timing is not invented when the event was not detected", () => {
  const lines = timeCustomerLines(12, ["De aanbieding"], { instruction: "Laat de aanbieding zien wanneer het product verschijnt." });
  assert.equal(lines[0]?.basis, "unavailable_semantic");
  const shots = timeCustomerLines(10, ["Eerst", "Daarna"], { shots: [{ start: 0, end: 4 }, { start: 4, end: 10 }] });
  assert.equal(shots[0]?.basis, "shot_boundary");
  assert.equal(shots[1]?.start, 4);
  const ending = timeCustomerLines(12, ["Ontdek HomeCheff", "Bekijk het aanbod op HomeCheff.eu"], { instruction: "Laat de website de laatste drie seconden zien." });
  assert.equal(ending[1]?.basis, "customer_instruction");
  assert.ok((ending[1]?.start ?? 0) >= 9);
});

test("detected boxes are reused and a face label is not invented", () => {
  const detected = subjectsFromDetections([
    { label: "person", confidence: 0.8, x: 0.7, y: 0.2, w: 0.2, h: 0.6, time: 0 },
    { label: "face", confidence: 0.9, x: 0.1, y: 0.1, w: 0.2, h: 0.2, time: 0 },
  ], 8);
  assert.equal(detected.source, "detected");
  assert.deepEqual(detected.labels, ["person"]);
  assert.ok(detected.unsupported.includes("face"));
  const edit = emptyMediaEdit();
  edit.subjects = detected.subjects;
  edit.analysisSource = "detected";
  edit.analysisKey = "abc:technical:v1";
  const next = applyOwnLines({ edit, lines: ["Andere tekst"], duration: 8 });
  assert.equal(next.analysisKey, "abc:technical:v1");
  assert.equal(next.analysisSource, "detected");
  assert.equal(next.subjects.length, 1);
  assert.equal(next.layers.find((layer) => layer.kind === "text")?.text, "Andere tekst");
  const stored = parseMediaEdit(next);
  assert.equal(stored.analysisKey, "abc:technical:v1");
  assert.equal(stored.analysisSource, "detected");
});

test("a locked line is not copied when automatic placement runs", () => {
  const edit = emptyMediaEdit();
  edit.layers = [
    { id: "locked", kind: "text", text: "Ontdek HomeCheff", x: 0.78, y: 0.18, start: 0, end: 4, size: 4, locked: true },
    { id: "open", kind: "text", text: "Zelfgemaakt door jouw buren", x: 0.5, y: 0.4, start: 4, end: 8, size: 4 },
  ];
  const next = applyOwnLines({ edit, lines: ["Ontdek HomeCheff", "Zelfgemaakt door jouw buren"], duration: 8, frameW: 320, frameH: 180 });
  const copies = next.layers.filter((layer) => layer.text === "Ontdek HomeCheff");
  assert.equal(copies.length, 1);
  assert.equal(copies[0]?.locked, true);
  assert.equal(copies[0]?.x, 0.78);
});

test("a moving person blocks the whole path between samples", () => {
  assert.ok(visionSampleTimes(16, true).length >= 6);
  assert.deepEqual(visionSampleTimes(0, false), [0]);
  const moving = subjectsFromDetections([
    { label: "person", confidence: 0.8, x: 0.1, y: 0.2, w: 0.2, h: 0.5, time: 0 },
    { label: "person", confidence: 0.82, x: 0.68, y: 0.22, w: 0.2, h: 0.5, time: 4 },
  ], 8);
  const path = moving.subjects[0]!;
  assert.ok(path.w > 0.78);
  assert.ok(path.x < 0.1);
  assert.equal(path.end, 4);
  const placed = chooseTextPosition({
    start: 0,
    end: 4,
    blocked: moving.subjects,
    text: "Ontdek HomeCheff",
    frameW: 320,
    frameH: 180,
  });
  assert.equal(overlaps(placed.box, path), false);
});

function overlaps(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
