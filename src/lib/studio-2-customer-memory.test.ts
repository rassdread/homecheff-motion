import assert from "node:assert/strict";
import test from "node:test";
import { planCustomerTurn } from "@/lib/studio-2-customer-ai";
import { attachmentFromName, fileSupport, inferFileRole } from "@/lib/studio-2-customer-files";
import { listShortEpisodeRequests } from "@/lib/studio-2-lamp-episode";
import {
  comicMechanism,
  emptyCustomerMemory,
  isAdviceOnly,
  planRepairs,
  resolveCustomerReference,
  scenariosVary,
  storeScenarios,
} from "@/lib/studio-2-customer-memory";

const two = storeScenarios(emptyCustomerMemory(), [
  { title: "Eerste", lines: [{ speaker: "A", text: "De eerste grap." }] },
  { title: "Tweede", lines: [{ speaker: "B", text: "De tweede grap." }] },
]);

test("an earlier proposal is restored into the concept", () => {
  const turn = planCustomerTurn({ message: "Nee die vorige was leuker.", memory: two });
  assert.equal(turn.patches.some((patch) => patch.value === "A"), true);
  assert.equal(turn.patches.some((patch) => String(patch.value).includes("De eerste grap.")), true);
  assert.equal(/aangepast/.test(turn.summary), false);
  const missing = resolveCustomerReference("Nee die vorige was leuker.", emptyCustomerMemory());
  assert.equal(missing.applied, false);
  assert.equal(missing.patches.length, 0);
  assert.ok(missing.question);
});

test("a question does not change the concept and three jokes must differ", () => {
  assert.equal(isAdviceOnly("Wat kost het als ik dat verander?"), true);
  const advice = planCustomerTurn({ message: "Wat kost het als ik dat verander?", memory: two });
  assert.equal(advice.patches.length, 0);
  const same = scenariosVary([
    { title: "1", lines: [{ speaker: "A", text: "Die boom is te groot om te tillen, het is een kopje." }] },
    { title: "2", lines: [{ speaker: "A", text: "De boom past niet door de schutting, hij staat naast de koffie." }] },
    { title: "3", lines: [{ speaker: "A", text: "Een boom met de bus, maar het is een bonnetje." }] },
  ]);
  assert.equal(same.distinct, false);
  assert.equal(comicMechanism({ title: "x", lines: [{ speaker: "A", text: "Wacht even, ik onderbreek je." }] }), "interruption");
});

test("one message can name three repairs and a file keeps its role", () => {
  const turn = planCustomerTurn({ message: "De broek verandert, de muziek staat te hard en die tomaatjes worden afgesneden." });
  assert.equal(turn.patches.some((patch) => patch.setting === "musicVolume"), true);
  assert.equal(turn.patches.some((patch) => patch.setting === "outfit"), true);
  assert.equal(turn.patches.some((patch) => patch.value === "product-volledig"), true);
  assert.equal(planRepairs("De broek verandert, de muziek staat te hard en die tomaatjes worden afgesneden.").length >= 3, true);
  assert.equal(fileSupport("brochure.pdf").upload, "refused");
  assert.equal(fileSupport("notities.txt").readable, true);
  assert.equal(inferFileRole("Voorbeelden boompjes wat ze me had gestuurd.", "foto.jpg").role, "product");
  const attached = attachmentFromName("logo.png", "bewaar dit logo");
  assert.equal(attached.role, "logo");
  assert.equal(attached.support, "library");
});

test("the short episode lists every provider request", () => {
  const requests = listShortEpisodeRequests();
  assert.equal(requests.filter((item) => item.fn.startsWith("Beweging") || item.fn.startsWith("Groepsbeweging")).length, 9);
  assert.equal(requests.filter((item) => item.fn.startsWith("Lipsync")).length, 8);
  assert.equal(requests.filter((item) => item.fn === "Spraak").length, 8);
  assert.equal(requests.filter((item) => item.usd > 0 && item.seconds === 0).length, 2);
  assert.equal(requests.length, 27);
  assert.ok(requests.every((item) => item.approval.length > 0));
});
