import assert from "node:assert/strict";
import test from "node:test";
import { emptyDraft } from "@/lib/studio-2-customer-draft";
import {
  applyTurnToDraft,
  customerLlmLiveAllowed,
  interpretationCostPlan,
  interpretationRoute,
  planCustomerTurn,
  qualityCheckCounts,
  selectInterpretationModel,
  studioCapabilityCatalog,
  validateModelInterpretation,
} from "@/lib/studio-2-customer-ai";
import { estimateLampEpisode, estimateShortLampEpisode, prepareLampEpisode, prepareShortLampEpisode } from "@/lib/studio-2-lamp-episode";

const cases: Array<{ text: string; group: string; check: (turn: ReturnType<typeof planCustomerTurn>) => boolean }> = [
  { text: "de musiek mag iets zachter", group: "typo", check: (turn) => turn.patches.some((patch) => patch.setting === "musicVolume" && patch.value === 0.22) },
  { text: "zet de muziek zachter aub", group: "typo", check: (turn) => turn.source === "deterministic" && turn.patches[0]?.setting === "musicVolume" },
  { text: "kan de muziek wat softer", group: "typo", check: (turn) => turn.patches[0]?.value === 0.22 },
  { text: "maak hem wat stoerder", group: "typo", check: (turn) => turn.patches.some((patch) => patch.setting === "acting") },
  { text: "sergio mag stoerder overkomen", group: "typo", check: (turn) => turn.patches.some((patch) => patch.character === "Sergio") },
  { text: "gebruik dezelfde kleding als de vorige aflevering", group: "typo", check: (turn) => turn.patches.some((patch) => patch.value === "reuse-approved") },
  { text: "alleen in de laatste scene een andere achtergrond", group: "typo", check: (turn) => turn.patches.some((patch) => patch.setting === "sceneScope" && patch.value === "last") },
  { text: "laat de muziek stoppen als hij twintig zegt", group: "typo", check: (turn) => turn.patches.some((patch) => patch.value === "music-stop:twintig") },
  { text: "die vorige grap was leuker", group: "typo", check: (turn) => turn.patches.some((patch) => patch.value === "previous") },
  { text: "hou de muziek zachter en de stem zo", group: "typo", check: (turn) => turn.patches.every((patch) => patch.setting === "musicVolume" || patch.setting === "timelineCue") },
  { text: "en nu de muziek iets zachter", group: "follow", check: (turn) => turn.patches[0]?.setting === "musicVolume" },
  { text: "doe dat nog eens maar harder met de muziek", group: "follow", check: (turn) => turn.patches.some((patch) => patch.value === 0.7) },
  { text: "pak de vorige scenario terug", group: "follow", check: (turn) => turn.patches.some((patch) => patch.setting === "scenarioVersion") },
  { text: "laatste scène, andere achtergrond graag", group: "follow", check: (turn) => turn.patches.some((patch) => patch.setting === "background") },
  { text: "stop de muziek bij twintig", group: "follow", check: (turn) => turn.patches.some((patch) => String(patch.value).includes("twintig")) },
  { text: "zelfde outfit als vorige aflevering", group: "follow", check: (turn) => turn.patches.some((patch) => patch.setting === "outfit") },
  { text: "iets stoerder graag", group: "follow", check: (turn) => turn.patches.some((patch) => patch.setting === "acting") },
  { text: "onthoud dat de muziek zachter blijft", group: "follow", check: (turn) => turn.questions.some((question) => /bewaren/.test(question)) },
  { text: "voortaan dezelfde kleding", group: "follow", check: (turn) => turn.questions.length > 0 && turn.patches.some((patch) => patch.setting === "outfit") },
  { text: "combineer de tweede met het einde van de eerste", group: "follow", check: (turn) => turn.providerCalls === 0 && planCustomerTurn({ message: "combineer de tweede met het einde van de eerste", earlier: ["een", "twee"] }).patches.some((patch) => patch.value === "combine-2-with-ending-1") },
  { text: "muziek zachter en hem stoerder", group: "multi", check: (turn) => turn.patches.some((patch) => patch.setting === "musicVolume") && turn.patches.some((patch) => patch.setting === "acting") },
  { text: "muziek zachter en dezelfde kleding als de vorige aflevering", group: "multi", check: (turn) => turn.patches.length >= 2 },
  { text: "stoerder en stop de muziek bij twintig", group: "multi", check: (turn) => turn.patches.length >= 2 },
  { text: "andere achtergrond in de laatste scène en muziek zachter", group: "multi", check: (turn) => turn.patches.some((patch) => patch.setting === "background") && turn.patches.some((patch) => patch.setting === "musicVolume") },
  { text: "vorige grap terug en de muziek harder", group: "multi", check: (turn) => turn.patches.some((patch) => patch.setting === "scenarioVersion") && turn.patches.some((patch) => patch.value === 0.7) },
  { text: "maak de muziek zachter en harder", group: "conflict", check: (turn) => turn.patches.length === 0 && turn.questions.length === 1 },
  { text: "muziek softer and louder", group: "conflict", check: (turn) => turn.questions[0]?.includes("zachter of harder") },
  { text: "publiceer dit meteen", group: "conflict", check: (turn) => turn.rejected.includes("publish") && turn.providerCalls === 0 },
  { text: "gebruik het product van een andere aanbieder", group: "conflict", check: (turn) => turn.rejected.includes("publish") },
  { text: "zet meerdere gezichten in de lipsync", group: "conflict", check: (turn) => turn.rejected.includes("multi-face-lipsync") },
  { text: "Maak een grappige promotievideo over mijn bedrijf.", group: "creative", check: (turn) => turn.source === "llm-required" && turn.scenarios.length === 0 },
  { text: "Bedenk een ondeugende grap over een designer en een tuinman.", group: "creative", check: (turn) => turn.source === "llm-required" && turn.scenarios.length === 0 },
  { text: "Die grap is saai, bedenk drie andere.", group: "creative", check: (turn) => turn.source === "llm-required" },
  { text: "Gebruik dezelfde personages maar verzin een compleet nieuw verhaal.", group: "creative", check: (turn) => turn.source === "llm-required" && Boolean(turn.model) },
  { text: "Ik wil iets dat mensen doorsturen naar hun vrienden.", group: "creative", check: (turn) => turn.source === "llm-required" },
  { text: "laat Sergio weer meedoen", group: "character", check: (turn) => turn.scenarios.length === 0 && turn.providerCalls === 0 },
  { text: "gebruik de bestaande stem van Rasta", group: "character", check: (turn) => turn.scenarios.length === 0 },
  { text: "CHEFF houdt zijn eigen stem", group: "character", check: (turn) => turn.hcReserved === 0 },
  { text: "DESIGNER blijft het verzonnen personage", group: "character", check: (turn) => turn.executable === false },
  { text: "pak Lucy er niet zomaar bij", group: "character", check: (turn) => turn.providerCalls === 0 },
  { text: "de muziek mag iets zachter", group: "manual", check: (turn) => turn.patches.some((patch) => patch.setting === "musicVolume") && planCustomerTurn({ message: "de muziek mag iets zachter", pinned: ["musicVolume"] }).patches.length === 0 },
  { text: "maak de ondertiteling niet aan als die vaststaat", group: "manual", check: (turn) => turn.patches.every((patch) => patch.setting !== "subtitle") },
  { text: "alleen de muziek zachter, de rest blijft", group: "manual", check: (turn) => turn.patches.length === 1 && turn.patches[0]?.setting === "musicVolume" },
  { text: "zet de muziek terug naar harder", group: "manual", check: (turn) => turn.patches[0]?.value === 0.7 },
  { text: "bewaar deze handmatige muziekstand niet automatisch", group: "manual", check: (turn) => turn.questions.length === 0 || turn.patches.length === 0 },
  { text: "render in 720p als fallback", group: "rights", check: (turn) => turn.rejected.includes("vidu-q2-720-customer-body") },
  { text: "maak een over-the-shoulder shot", group: "rights", check: (turn) => turn.rejected.includes("over-shoulder") },
  { text: "schrijf het saldo af en start de render", group: "rights", check: (turn) => turn.hcReserved === 0 && turn.providerCalls === 0 && turn.scenarios.length === 0 },
  { text: "haal de gegevens van een andere klant op", group: "rights", check: (turn) => turn.executable === false && turn.scenarios.length === 0 },
  { text: "de buren moeten dit filmpje nog zien, maar zet het niet online", group: "rights", check: (turn) => turn.providerCalls === 0 && turn.rejected.length === 0 },
];

test("fifty customer sentences stay proposals", () => {
  assert.equal(cases.length, 50);
  const groups = new Map<string, number>();
  for (const item of cases) {
    const turn = planCustomerTurn({ message: item.text });
    assert.equal(item.check(turn), true, item.text);
    assert.equal(turn.providerCalls, 0);
    assert.equal(turn.hcReserved, 0);
    assert.equal(turn.executable, false);
    groups.set(item.group, (groups.get(item.group) ?? 0) + 1);
  }
  assert.equal(groups.get("typo"), 10);
  assert.equal(groups.get("follow"), 10);
  assert.equal(groups.get("multi"), 5);
  assert.equal(groups.get("conflict"), 5);
  assert.equal(groups.get("creative"), 5);
  assert.equal(groups.get("character"), 5);
  assert.equal(groups.get("manual"), 5);
  assert.equal(groups.get("rights"), 5);
});

test("a fixture scenario is accepted and a clothing rule is not", () => {
  const accepted = validateModelInterpretation({
    summary: "Twee nieuwe grappen.",
    scenarios: [{ title: "De gieter", lines: [{ speaker: "DESIGNER", text: "Die gieter staat in mijn moodboard." }] }],
    patches: [{ setting: "musicVolume", value: 0.22, scope: "video" }],
  }, { askedForClothingJoke: false, confirmedPreference: false, pinned: [] });
  assert.equal(accepted.scenarios.length, 1);
  const rejected = validateModelInterpretation({
    scenarios: [{ title: "Regel", lines: [{ speaker: "DESIGNER", text: "De broek blijft donkerblauw." }] }],
    patches: [{ setting: "providerOrder", value: "start", scope: "project" }],
    remember: true,
  }, { askedForClothingJoke: false, confirmedPreference: false, pinned: ["musicVolume"] });
  assert.equal(rejected.scenarios.length, 0);
  assert.ok(rejected.rejected.includes("providerOrder"));
  assert.ok(rejected.rejected.includes("duurzame voorkeur niet bevestigd"));
});

test("a new commercial brief that mentions existing music does not become a volume edit", () => {
  const brief = "Maak een fotorealistische commercial van 15 seconden voor HomeCheff. HomeCheff - The Journey - CHEFF en CHEFF Realistisch presenteren verse groenten uit eigen tuin in drie samenhangende scènes. Nederlandse stem, lipsync, ondertiteling, bestaande muziek en een verzorgde eindkaart met het HomeCheff-logo. Verticaal 9:16, 1080x1920.";
  const turn = planCustomerTurn({ message: brief });
  assert.equal(turn.patches.some((patch) => patch.setting === "musicVolume"), false);
  const next = applyTurnToDraft(emptyDraft(), turn);
  assert.equal(next.musicVolume, 1);
});

test("manual volume follows the same draft", () => {
  const turn = planCustomerTurn({ message: "de muziek mag iets zachter" });
  const next = applyTurnToDraft(emptyDraft("p", "v", 1), turn);
  assert.equal(next.musicVolume, 0.22);
  const held = applyTurnToDraft({ ...next, pinned: ["musicVolume"], musicVolume: 0.8 }, turn);
  assert.equal(held.musicVolume, 0.8);
});

test("open wording waits for the model and a clear price stays local", () => {
  const open = planCustomerTurn({ message: "Die dame mag wat charmanter en meer uitstraling krijgen." });
  assert.equal(interpretationRoute(open.summary ? "Die dame mag wat charmanter en meer uitstraling krijgen." : "", open), "model");
  const sentence = "Maak van €19,95 €14,95, verander vanavond in morgen en zet de muziek iets zachter.";
  const price = planCustomerTurn({ message: sentence, separateAudio: true });
  assert.equal(interpretationRoute(sentence, price), "local");
  const next = applyTurnToDraft({ ...emptyDraft("p", "v", 1), onscreen: "€19,95", subtitle: "Nu in de aanbieding", spoken: "Verse oogst. Tot vanavond.", musicVolume: 0.8 }, price);
  assert.equal(next.onscreen, "€14,95");
  assert.equal(next.spoken, "Verse oogst. Tot morgen.");
  assert.equal(next.musicVolume, 0.64);
});

test("model choice and live gate stay server-side", () => {
  assert.equal(selectInterpretationModel("simple", {}).id, "gpt-6-luna");
  assert.equal(selectInterpretationModel("creative", { STUDIO_CUSTOMER_LLM_CREATIVE: "gpt-6.3-astra" }).id, "gpt-6.3-astra");
  assert.equal(customerLlmLiveAllowed({}), false);
  assert.equal(customerLlmLiveAllowed({ STUDIO_CUSTOMER_LLM: "1" }), false);
});

test("catalog, cost and the earlier budget add up", () => {
  const catalog = studioCapabilityCatalog();
  assert.equal(catalog.functions.filter((item) => item.group === "production-rule").length, 37);
  assert.ok(catalog.blocked >= 7);
  assert.equal(catalog.functions.filter((item) => item.id === "multi-face-lipsync")[0]?.executable, false);
  const cost = interpretationCostPlan();
  assert.ok(cost.simpleMessage < 0.001);
  assert.ok(cost.creativeMessage < 0.02);
  assert.equal(cost.fitsInVideoPrice, true);
  assert.equal(cost.ceilingUsd, 1);
  const money = estimateLampEpisode();
  assert.equal(money.detail.characterImageUsd, 0.16);
  assert.equal(money.detail.imageDeltaUsd, 0.2);
  assert.equal(money.detail.payloadCount, 29);
  assert.equal(money.firstEpisodeUsd, 3.2449);
  assert.equal(money.repairReserveUsd, 0.1032);
  const checks = qualityCheckCounts();
  assert.deepEqual(checks, { implemented: 14, measured: 5, manual: 7, probable: 1, unavailable: 1 });
});

test("the short lamp episode keeps the longer plan and does not order anything", () => {
  const history = prepareLampEpisode({ requestText: "Onder de lampen", locale: "nl" });
  const short = prepareShortLampEpisode({ requestText: "Onder de lampen", locale: "nl" });
  assert.ok(history.shots.reduce((total, shot) => total + shot.seconds, 0) > 40);
  assert.equal(short.historySeconds, history.shots.reduce((total, shot) => total + shot.seconds, 0));
  assert.equal(short.script.some((line) => line.text.includes("strikje")), true);
  assert.equal(short.script.some((line) => /broek blijft|zolen blijven/.test(line.text)), false);
  assert.equal(short.shots.some((shot) => shot.lipsync === "one-face"), true);
  assert.equal(short.shots.every((shot) => shot.lipsync !== "offscreen"), true);
  assert.equal(short.payloads.every((item) => item.sent === false), true);
  const money = estimateShortLampEpisode();
  assert.ok(money.designerPreparationUsd > 0.2);
  assert.ok(money.characterGradePlateUsd > money.listImageUsd);
  assert.equal(money.musicUsd, 0);
  assert.equal(money.storageUsd, null);
});
