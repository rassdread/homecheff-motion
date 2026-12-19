import assert from "node:assert/strict";
import test from "node:test";
import { readContinuityRequest } from "./studio-2-continuity";
import { classifyDelivery, planObjectComposition, reviewMeasuredValue } from "./studio-2-composition";

const cast = [{ name: "Rasta", kind: "man" as const }, { name: "CHEFF", kind: "mascot" as const }];

const cases: Array<[string, number, number, number]> = [
  ["Ze zijn nog steeds te klein. Zet vier grote planten naast elkaar en de vijfde iets ervoor. Rasta geeft alleen die ene water.", 5, 1, 4],
  ["Laat vijf grote planten zien en laat hem er eentje water geven.", 5, 1, 4],
  ["Vijf taarten waarvan de bakker er eentje versiert.", 5, 1, 4],
  ["Vier stoelen waarvan iemand er eentje gebruikt.", 4, 1, 3],
  ["Drie medewerkers waarvan er eentje spreekt.", 3, 1, 2],
  ["Zes producten waarvan er eentje wordt uitgelicht.", 6, 1, 5],
  ["Twee auto's waarvan iemand er eentje schoonmaakt.", 2, 1, 1],
  ["Vijf bloemstukken waarvan iemand er eentje inpakt.", 5, 1, 4],
  ["Drie mensen aan tafel waarvan er één praat.", 3, 1, 2],
  ["Zes flessen waarvan iemand de voorste vasthoudt.", 6, 1, 5],
  ["Vier stoelen en één daarvan is bezet.", 4, 1, 3],
  ["Twee honden waarvan de linker een bal heeft.", 2, 1, 1],
  ["Vijf bloemstukken waarvan er vier achteraan staan.", 5, 1, 4],
  ["Drie pizza's waarvan er eentje aangesneden is.", 3, 1, 2],
  ["Zeven koekjes waarvan het middelste wordt versierd.", 7, 1, 6],
  ["Acht flessen in een rij.", 8, 0, 8],
  ["Eén taart op tafel.", 1, 1, 0],
  ["Tien bloemen waarvan twee vooraan staan.", 10, 2, 8],
  ["Zet vijf stoelen en nog een extra stoel neer.", 6, 0, 6],
  ["Vijf flessen waarvan er een wordt vastgehouden.", 5, 1, 4],
];

test("counts the active object inside the total across twenty requests", () => {
  assert.equal(cases.length, 20);
  for (const [line, total, active, supporting] of cases) {
    const plan = planObjectComposition(line);
    assert.ok(plan, line);
    assert.equal(plan.totalObjectCount, total, line);
    assert.equal(plan.activeObjectCount, active, line);
    assert.equal(plan.supportingObjectCount, supporting, line);
    assert.equal(plan.activeIncludedInTotal, true);
    assert.equal(plan.supportingObjectCount + plan.activeObjectCount, plan.totalObjectCount);
  }
  assert.equal(planObjectComposition("Maak de achterste iets groter."), null);
});

test("the garden remake is a new composition and the first plant sentence stays a layer", () => {
  const line = "Ze zijn nog steeds te klein. Zet vier grote planten naast elkaar en de vijfde iets ervoor. Rasta geeft alleen die ene water. Ze moeten echt ongeveer tot zijn schouders komen. Laat CHEFF er gewoon bij staan.";
  const reading = readContinuityRequest(line, cast, []);
  assert.equal(reading?.method, "full-regeneration");
  assert.match(reading?.summary ?? "", /naast elkaar/);
  assert.equal(reading?.customerPays, false);
  assert.equal(reading?.sent, false);
  const first = readContinuityRequest("Het moeten echt vijf grote wietplanten zijn, ongeveer tot zijn borst of schouders. Laat de rest hetzelfde.", cast, []);
  assert.equal(first?.method, "layer");
});

test("a prompt number is not reported as a measured pass", () => {
  assert.equal(reviewMeasuredValue({ expected: 5, detected: null, visuallyConfirmed: null, confidence: "none" }).status, "NOT_CHECKED");
  assert.equal(reviewMeasuredValue({ expected: 5, detected: 5, visuallyConfirmed: 5, confidence: "none" }).status, "NOT_CHECKED");
  assert.equal(reviewMeasuredValue({ expected: 5, detected: 5, visuallyConfirmed: 5, confidence: "low" }).status, "UNCERTAIN");
  assert.equal(reviewMeasuredValue({ expected: 5, detected: 5, visuallyConfirmed: 5, confidence: "high" }).status, "PASS");
  assert.equal(reviewMeasuredValue({ expected: 5, detected: 6, visuallyConfirmed: 6, confidence: "high" }).status, "FAIL");
  const missed = classifyDelivery({ expectedCount: 5, confirmedCount: 4, identityLost: false, customerAskedSomethingNew: false });
  assert.equal(missed.kind, "insufficient-delivery");
  assert.equal(missed.customerPays, false);
  assert.equal(missed.automaticRetry, false);
});
