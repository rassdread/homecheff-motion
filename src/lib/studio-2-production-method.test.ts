import assert from "node:assert/strict";
import test from "node:test";
import { readContinuityRequest } from "./studio-2-continuity";
import { estimateFullSceneUsd, factsFromCustomerLine, readCornerAddition, selectProductionMethod } from "./studio-2-production-method";

const cast = [
  { name: "Rasta", kind: "man" as const },
  { name: "CHEFF", kind: "mascot" as const },
  { name: "DESIGNER", kind: "woman" as const },
];

test("chooses a method from the shape of the change", () => {
  const cases: Array<[string, string]> = [
    ["Verwijder die oorbel.", "masked-edit"],
    ["Maak de achtergrondmuziek zachter.", "local-admin"],
    ["Verander de prijs naar €14,95.", "local-admin"],
    ["Zet dit product op de lege tafel.", "object-layer"],
    ["Maak die kleine planten vijf keer zo groot terwijl hij ze water blijft geven.", "full-regeneration"],
    ["Laat hem nu achter de toonbank staan en een taart aan een klant overhandigen.", "full-regeneration"],
    ["De bakker wil een veel grotere taart.", "object-layer"],
    ["De kapper wil alleen een andere haarkleur.", "masked-edit"],
    ["Zet een extra tafel in het restaurant.", "object-layer"],
    ["Toon hetzelfde product in een andere omgeving.", "partial-regeneration"],
    ["De ondernemer wil een compleet andere houding.", "full-regeneration"],
    ["Haal alleen dat kleine logo weg.", "masked-edit"],
    ["Verwijder de bloempot tussen zijn benen.", "masked-edit"],
    ["Maak rechtsonder een klein stenen terrasje waar zij straks overheen komt aanlopen. Laat de rest hetzelfde.", "masked-edit"],
  ];
  for (const [line, method] of cases) {
    const choice = selectProductionMethod(factsFromCustomerLine(line));
    assert.equal(choice.method, method, line);
    assert.equal(choice.maySend, false);
  }
});

test("a corner terrace stays a masked edit and names the later footsteps", () => {
  const line = "Maak rechtsonder een klein stenen terrasje waar zij straks overheen komt aanlopen. Laat de rest hetzelfde.";
  const reading = readCornerAddition(line);
  assert.equal(reading?.method, "masked-edit");
  assert.equal(reading?.corner, "bottom-right");
  assert.equal(reading?.material, "stone-paving");
  assert.equal(reading?.keepExisting, true);
  assert.equal(reading?.futureAction, "someone-walks-across");
  assert.equal(reading?.audioImpact, "later-footsteps-on-this-surface");
  assert.equal(reading?.maySend, false);
});

test("the rejected plant layer is not chosen again for the garden remake", () => {
  const line = "Nee dit ziet er niet goed uit. Maak die tuin opnieuw. Rasta staat vrolijk zijn vijf grote wietplanten water te geven, ongeveer tot zijn borst of schouders. CHEFF staat erbij. Laat ze er verder hetzelfde uitzien.";
  const reading = readContinuityRequest(line, cast, []);
  assert.equal(reading?.method, "full-regeneration");
  assert.equal(reading?.sent, false);
  assert.equal(reading?.customerPays, false);
  assert.match(reading?.summary ?? "", /opnieuw gemaakt/);
  assert.equal(reading?.question, null);
  const first = readContinuityRequest("Het moeten echt vijf grote wietplanten zijn, ongeveer tot zijn borst of schouders. Laat de rest hetzelfde.", cast, []);
  assert.equal(first?.method, "layer");
});

test("a 2K full scene stays inside the approved ceiling and 4K is not selected", () => {
  const estimate = estimateFullSceneUsd(4);
  assert.equal(estimate.imageSize, "2K");
  assert.equal(estimate.ceilingUsd, 0.15);
  assert.equal(estimate.withinCeiling, true);
  assert.ok(estimate.highUsd <= 0.15);
  assert.ok(estimate.lowUsd < estimate.highUsd);
});
