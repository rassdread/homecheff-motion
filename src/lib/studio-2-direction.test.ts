import assert from "node:assert/strict";
import test from "node:test";
import {
  applyEditCommand,
  applyOwnLines,
  chooseTextPosition,
  duckedMusicVolume,
  fixtureTranslation,
  subtitlesToSrt,
  timeCustomerLines,
  visibleWording,
} from "@/lib/studio-2-direction";
import { emptyMediaEdit } from "@/lib/studio-2-media-edit";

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
