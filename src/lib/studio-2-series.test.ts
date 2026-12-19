import assert from "node:assert/strict";
import test from "node:test";
import { classifyCustomerRequest, classifyPreference, editabilityFromTracks, emptySeriesMemory, explainApprovedEndingGap, planSequel, type SeriesMemory } from "@/lib/studio-2-series";

const SERIES: SeriesMemory = {
  ...emptySeriesMemory(),
  title: "Wat mag er eigenlijk op HomeCheff?",
  characters: ["Rasta", "CHEFF", "Sergio"],
  voices: ["Donovan Wilson", "Victor", "Sergio"],
  place: "tuin",
  music: "reggae",
  branding: "HomeCheff-afsluiting",
  episode: 1,
  rejected: ["overdreven grijns"],
  usedJokes: ["GROWN, mon ami"],
  nextTitle: "Onder de lampen",
  nextLines: [
    { speaker: "DESIGNER", text: "Hé Rasta… ik verkoop ook boompjes op HomeCheff." },
    { speaker: "SERGIO", text: "Nee, broer." },
  ],
  estimateUsd: 2.9611,
};

test("the 7.8 seconds are the longer ending", () => {
  const gap = explainApprovedEndingGap({
    cleanSeconds: 27.916667,
    approvedSeconds: 35.733,
    removedEndingSeconds: 2.041667,
    closeSeconds: 9.856,
  });
  assert.ok(gap.gapSeconds > 7.8 && gap.gapSeconds < 7.9);
  assert.equal(gap.explained, true);
});

test("a sequel reuses the series and adds a new character", () => {
  const plan = planSequel("Maak een nieuwe aflevering in dezelfde tuin met dezelfde personages. Deze keer komt er een designer bij.", SERIES);
  assert.equal(plan.kind, "new-episode");
  assert.equal(plan.reused.some((item) => item.includes("3 personages")), true);
  assert.equal(plan.reused.some((item) => item.includes("tuin")), true);
  assert.equal(plan.needed.some((item) => item.includes("nieuw personage")), true);
  assert.equal(plan.lines.length, 0);
  assert.equal(plan.estimateUsd, 2.9611);
  const saved = planSequel("Gebruik het bestaande scenario van Onder de lampen.", SERIES);
  assert.equal(saved.lines[0]?.speaker, "DESIGNER");
});

test("a new version is not a new episode", () => {
  assert.equal(classifyCustomerRequest("Maak een nieuwe versie van dezelfde aflevering."), "new-version");
  assert.equal(classifyCustomerRequest("Dupliceer deze aflevering."), "new-version");
});

test("a short sequel does not paste the saved script", () => {
  const plan = planSequel("Maak een vervolg op mijn vorige filmpje. Deze keer met een leuke, aantrekkelijke vrouwelijke designer die ook boompjes verkoopt. Rasta begrijpt natuurlijk weer verkeerd wat voor boompjes ze bedoelt.", SERIES);
  assert.equal(plan.lines.length, 0);
  assert.match(plan.summary, /nieuw bedacht/);
  assert.equal(classifyPreference("Deze keer met een leuke designer.") , null);
});

test("a new series keeps the characters but starts apart", () => {
  assert.equal(classifyCustomerRequest("Maak een nieuwe serie met dezelfde personages."), "new-series");
});

test("one scene and one subtitle stay edits", () => {
  assert.equal(classifyCustomerRequest("Pas alleen scène drie aan."), "edit-episode");
  assert.equal(classifyCustomerRequest("Verander alleen de ondertitel."), "edit-episode");
});

test("a one-off outfit does not ask to overwrite the default", () => {
  const preference = classifyPreference("Laat hem deze keer juist een rood shirt dragen.");
  assert.equal(preference?.scope, "episode");
  assert.equal(preference?.confirm, false);
});

test("a lasting outfit waits for confirmation", () => {
  const preference = classifyPreference("Gebruik voortaan die donkerblauwe broek.");
  assert.equal(preference?.confirm, true);
});

test("a personal remark about being calmer waits for confirmation", () => {
  const preference = classifyPreference("Ik ben normaal veel rustiger en zelfverzekerder.");
  assert.equal(preference?.scope, "lasting");
});

test("a smile note stays on this scene", () => {
  assert.equal(classifyPreference("Die glimlach is hier te breed.")?.scope, "scene");
});

test("a rejected look is named and not applied", () => {
  const plan = planSequel("Maak een vervolg met een overdreven grijns.", SERIES);
  assert.deepEqual(plan.blocked, ["overdreven grijns"]);
});

test("an old joke is recognized", () => {
  const plan = planSequel("Maak een vervolg met GROWN, mon ami nog een keer.", SERIES);
  assert.match(plan.summary, /eerdere aflevering/);
});

test("without a series the sequel asks which video", () => {
  const plan = planSequel("Maak een vervolg.", emptySeriesMemory());
  assert.match(plan.summary, /welke video/i);
});

test("a mixed export is partial and a bare file is flat", () => {
  assert.equal(editabilityFromTracks([{ separate: true }, { separate: false }], true), "partial");
  assert.equal(editabilityFromTracks([], true), "flat");
  assert.equal(editabilityFromTracks([{ separate: true }, { separate: true }], true), "full");
});
