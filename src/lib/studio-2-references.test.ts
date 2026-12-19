import assert from "node:assert/strict";
import test from "node:test";
import { handleLine, sceneSvg, type Session } from "./studio-2-scene";
import { planObjectComposition } from "./studio-2-composition";
import { GENERIC_SCENARIOS, affectedOutputs, lampReferencePlan, planGenericScenario, sameFile, selectReferences, type ReferenceRecord } from "./studio-2-references";

const cast = [{ name: "Rasta" }, { name: "CHEFF" }, { name: "DESIGNER" }];
const opening = "Ze zijn nog steeds te klein. Zet vier grote planten naast elkaar en de vijfde iets ervoor. Rasta geeft alleen die ene water. Ze moeten echt ongeveer tot zijn schouders komen. Laat CHEFF er gewoon bij staan.";

function session(): Session {
  const current: Session = { scene: null, past: [], future: [] };
  handleLine(current, opening, cast);
  return current;
}

test("one approved product covers five identical copies and stays inside the owner", () => {
  const library: ReferenceRecord[] = [
    { assetId: "cake", ownerId: "bakker", projectId: null, assetType: "object", identityId: "taart", previewUrl: null, sourceFile: "taart.png", contentHash: "abc", approvalStatus: "approved", allowedUsage: ["object"], commercialUsage: "owner-library", reusable: true, status: "AVAILABLE_APPROVED", note: "" },
    { assetId: "foreign", ownerId: "andere", projectId: null, assetType: "character", identityId: "kok", previewUrl: null, sourceFile: "kok.png", contentHash: "zzz", approvalStatus: "approved", allowedUsage: ["character"], commercialUsage: "owner-library", reusable: true, status: "AVAILABLE_APPROVED", note: "" },
  ];
  const same = selectReferences({ ownerId: "bakker", library, needs: [{ identityId: "taart", assetType: "object", copies: 5, identical: true }] });
  assert.equal(same.newGenerations, 0);
  assert.equal(same.chosen.length, 1);
  const different = selectReferences({ ownerId: "bakker", library, needs: [{ identityId: "taart", assetType: "object", copies: 5, identical: false }] });
  assert.equal(different.newGenerations, 5);
  const stolen = selectReferences({ ownerId: "bakker", library, needs: [{ identityId: "kok", assetType: "character", copies: 1, identical: true }] });
  assert.equal(stolen.chosen.length, 0);
  assert.equal(sameFile(library[0], { ...library[0], assetId: "kopie" }), true);
});

test("the lamp plan reuses the two characters and asks for one plant, not five", () => {
  const plan = lampReferencePlan();
  assert.equal(plan.newImageRequests, 2);
  assert.equal(plan.selection.chosen.map((item) => item.identityId).sort().join(","), "cheff,rasta");
  assert.equal(plan.selection.missing.some((item) => item.identityId === "plant" && item.copies === 5), true);
  assert.equal(plan.route.route, "hybrid");
  assert.equal(plan.route.send, false);
  assert.match(plan.brief, /nog niets besteld/i);
});

test("fifteen edit lines change the picture except when the picture stays", () => {
  const lines = [
    "Zet er nog een plant bij.",
    "Haal die laatste weer weg.",
    "Maak alle vijf de planten groter.",
    "Zet de voorste iets naar links.",
    "Zet de andere vier dichter bij elkaar.",
    "Verplaats CHEFF naar rechts.",
    "Haal CHEFF even weg.",
    "Zet CHEFF terug.",
    "Laat DESIGNER erbij komen.",
    "Verwijder DESIGNER weer.",
    "Maak de achtergrond anders.",
    "Gebruik toch de vorige tuin.",
    "Laat alle personages hetzelfde.",
    "Maak alleen die ene plant kleiner.",
    "Zet alles terug zoals het eerst stond.",
  ];
  const current = session();
  const pictures: boolean[] = [];
  let before = sceneSvg(current.scene!, false);
  for (const line of lines) {
    const result = handleLine(current, line, cast);
    const after = sceneSvg(result.scene!, false);
    pictures.push(after !== before);
    assert.equal(result.visualChange, after !== before, line);
    before = after;
  }
  assert.equal(pictures.filter(Boolean).length, 14);
  assert.equal(current.scene!.objects.filter((item) => item.objectType === "plant").length, 5);
  assert.equal(affectedOutputs("music").join(","), "audiomix");
  assert.equal(affectedOutputs("price").includes("tekstlaag"), true);
});

test("only one plant changes size when the customer names one", () => {
  const current = session();
  const before = current.scene!.objects.filter((item) => item.objectType === "plant").map((item) => item.relativeHeight);
  const result = handleLine(current, "Maak alleen die ene plant kleiner.", cast);
  const after = result.scene!.objects.filter((item) => item.objectType === "plant").map((item) => item.relativeHeight);
  assert.equal(after.filter((height, index) => height !== before[index]).length, 1);
  assert.equal(after.some((height, index) => height < before[index]), true);
  assert.equal(result.visualChange, true);
});

test("five generic customers reuse one source and cannot see each other", () => {
  const library: ReferenceRecord[] = GENERIC_SCENARIOS.map((scenario) => {
    const planned = planObjectComposition(scenario.sentence);
    assert.equal(planned?.totalObjectCount, scenario.copies, scenario.id);
    return {
      assetId: scenario.id,
      ownerId: scenario.ownerId,
      projectId: scenario.id,
      assetType: "object" as const,
      identityId: planned!.objectIdentity,
      previewUrl: null,
      sourceFile: `${scenario.id}.png`,
      contentHash: scenario.id,
      approvalStatus: "approved" as const,
      allowedUsage: ["object"],
      commercialUsage: "project-only" as const,
      reusable: true,
      status: "AVAILABLE_APPROVED" as const,
      note: "",
    };
  });
  for (const scenario of GENERIC_SCENARIOS) {
    const planned = planGenericScenario(scenario, library.map((item) => ({ ...item, identityId: item.identityId })));
    const own = library.find((item) => item.ownerId === scenario.ownerId)!;
    const selection = selectReferences({
      ownerId: scenario.ownerId,
      library,
      needs: [{ identityId: own.identityId!, assetType: "object", copies: scenario.copies, identical: true }],
    });
    assert.equal(selection.newGenerations, 0, scenario.id);
    assert.equal(selection.chosen[0]?.ownerId, scenario.ownerId);
    assert.equal(planned.leaked, false);
  }
  const saved = JSON.parse(JSON.stringify(session().scene));
  assert.equal(saved.objects.filter((item: { objectType: string }) => item.objectType === "plant").length, 5);
  assert.equal(Array.isArray(saved.relations), true);
});
