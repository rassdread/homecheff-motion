import assert from "node:assert/strict";
import test from "node:test";
import { planCustomerTurn } from "@/lib/studio-2-customer-ai";
import { planAppearance } from "@/lib/studio-2-appearance";
import { episodeVoiceChange, planDirection } from "@/lib/studio-2-direction";
import { brandingDiscountRoom, lampBudgets, subscriptionCapacity, sumKnown } from "@/lib/studio-2-offer-math";

test("crossed arms stay an episode pose and ask for a plate", () => {
  const plan = planDirection("Ik wil deze keer wat strakker en zelfverzekerder staan, met mijn armen over elkaar en rustig nee schudden als ik zeg nee broer.");
  assert.equal(plan?.kind, "acting");
  assert.equal(plan?.scope, "episode");
  assert.equal(plan?.needsNewPlate, true);
  assert.match(plan?.summary ?? "", /niet besteld/);
  const turn = planCustomerTurn({ message: "Ik wil deze keer wat strakker en zelfverzekerder staan, met mijn armen over elkaar en rustig nee schudden." });
  assert.equal(turn.patches.some((patch) => patch.setting === "acting"), true);
  assert.equal(turn.patches.some((patch) => patch.setting === "outfit"), false);
});

test("a spoken ending waits for the exact line and can sync to words", () => {
  const open = planDirection("Laat mij aan het einde nog even vertellen waar mensen kunnen bestellen.");
  assert.equal(open?.kind, "spoken-close");
  assert.equal(open?.questions.length, 1);
  const synced = planDirection('Laat de eindteksten alvast verschijnen terwijl ik ze vertel. "Je vindt het op HomeCheff."');
  assert.equal(synced?.kind, "synced-close");
  assert.equal(synced?.spoken, "Je vindt het op HomeCheff.");
  assert.equal(synced?.holdSeconds, 2.5);
});

test("another voice for one episode keeps the default", () => {
  assert.equal(episodeVoiceChange("Alleen deze keer een andere stem.")?.keepsDefault, true);
  const turn = planCustomerTurn({ message: "Alleen deze keer een andere stem." });
  assert.equal(turn.patches[0]?.setting, "voice");
  assert.equal(turn.patches[0]?.value, "episode-only");
});

test("a one-off outfit does not replace the default and a never-worn item waits", () => {
  const sentence = "Doe mij deze keer een mooie lichte polo, donkerblauwe broek en witte sneakers. Kapsel wat strakker. Geen horloge, draag ik nooit. Beetje die baas-uitstraling.";
  const plan = planAppearance(sentence);
  assert.match(plan?.episodeLook ?? "", /lichte polo/);
  assert.match(plan?.episodeLook ?? "", /donkerblauwe broek/);
  assert.match(plan?.episodeLook ?? "", /witte sneakers/);
  assert.equal(plan?.hair, "strakker, gezicht blijft");
  assert.deepEqual(plan?.excluded, ["horloge", "sieraden"]);
  assert.equal(plan?.onePlate, true);
  assert.match(plan?.questions[0] ?? "", /bevestigt/);
  assert.match(plan?.summary ?? "", /oorspronkelijke look blijft/);
  const turn = planCustomerTurn({ message: sentence });
  assert.equal(turn.patches.some((patch) => patch.setting === "outfit" && String(patch.value).includes("lichte polo")), true);
  assert.equal(turn.patches.some((patch) => patch.value === "episode"), false);
  assert.match(turn.questions[0] ?? "", /dit personage/);
});

test("the fifteen ordinary look sentences stay on the right scope", () => {
  assert.match(planAppearance("Doe mij deze keer een lichte polo aan.")?.summary ?? "", /deze aflevering/);
  assert.match(planAppearance("Mijn broek moet wel donkerblauw blijven.")?.summary ?? "", /blijft/);
  assert.match(planAppearance("Geen horloge, draag ik nooit.")?.questions[0] ?? "", /bevestigt/);
  assert.equal(planAppearance("Doe mijn haar wat strakker.")?.hair, "strakker, gezicht blijft");
  assert.equal(planAppearance("Zelfde gezicht natuurlijk.")?.keepIdentity, true);
  assert.match(planAppearance("Laat mij wat zelfverzekerder overkomen.")?.acting ?? "", /zelfverzekerd/);
  assert.equal(planDirection("Mijn armen over elkaar.")?.needsNewPlate, true);
  assert.equal(planAppearance("Doe mij weer de outfit van vorige keer.")?.namedLook?.action, "restore");
  assert.equal(planAppearance("Bewaar deze outfit als De Baas.")?.namedLook?.name, "de baas");
  assert.equal(planAppearance("Gebruik De Baas voor mijn volgende filmpje.")?.namedLook?.action, "use");
  assert.match(planAppearance("Alleen vandaag witte schoenen.")?.episodeLook ?? "", /witte sneakers/);
  assert.equal(planAppearance("Laat de anderen gewoon hetzelfde.")?.othersUnchanged, true);
  assert.equal(planAppearance("Nee, die vorige outfit was beter.")?.namedLook?.action, "restore");
  assert.equal(planDirection("Laat mij aan het einde zelf vertellen waar ze kunnen bestellen.")?.kind, "spoken-close");
  assert.equal(planDirection("Gebruik dezelfde afsluiting als vorige keer.")?.kind, "spoken-close");
  const typo = planAppearance("doe me deze keer een lichte polo en donker blauw broek met witte sneackers");
  assert.match(typo?.episodeLook ?? "", /donkerblauwe broek/);
});

test("a named look stays on that character and keeps the original", () => {
  const sentence = "Maak die Designer wat vrouwelijker en aantrekkelijker. Beetje sexy maar wel beschaafd. Lange bruine haren met blonde highlights, mooie aansluitende lila blouse met een leuk decolleté, donkere broek en hakken. Haar baret mag blijven.";
  const plan = planAppearance(sentence);
  assert.equal(plan?.characterName, "designer");
  assert.match(plan?.episodeLook ?? "", /lila blouse/);
  assert.match(plan?.episodeLook ?? "", /donkere broek/);
  assert.match(plan?.episodeLook ?? "", /hakken/);
  assert.deepEqual(plan?.kept, ["baret"]);
  assert.match(plan?.summary ?? "", /geen tweede/);
  assert.match(plan?.summary ?? "", /gesloten mond/);
  const turn = planCustomerTurn({ message: sentence });
  assert.equal(turn.patches.find((patch) => patch.setting === "personage")?.value, "designer");
  assert.equal(turn.scenarios.length, 0);
});

test("the designer sentence keeps the same character and one plate", () => {
  const sentence = "Maak die Designer wat vrouwelijker en aantrekkelijker. Beetje sexy maar wel beschaafd. Lange bruine haren met blonde highlights, mooie aansluitende lila blouse met een leuk decolleté, donkere broek en hakken. Haar baret mag blijven.";
  const plan = planAppearance(sentence);
  assert.equal(plan?.characterName, "designer");
  assert.match(plan?.episodeLook ?? "", /lila blouse/);
  assert.match(plan?.episodeLook ?? "", /donkere broek/);
  assert.match(plan?.episodeLook ?? "", /hakken/);
  assert.match(plan?.hair ?? "", /highlights/);
  assert.deepEqual(plan?.kept, ["baret"]);
  assert.equal(plan?.onePlate, true);
  assert.match(plan?.summary ?? "", /geen tweede/);
  const turn = planCustomerTurn({ message: sentence });
  assert.equal(turn.patches.some((patch) => patch.setting === "outfit"), true);
  assert.equal(turn.patches.some((patch) => patch.value === "episode"), false);
});

test("a word change stays on the text layer until the customer says to speak it", () => {
  const ask = planCustomerTurn({ message: "Verander alleen het woord vandaag in morgen." });
  assert.match(ask.questions[0] ?? "", /uitspreken/);
  assert.equal(ask.patches.length, 0);
  const subtitle = planCustomerTurn({ message: "Vervang dat woord alleen in de ondertiteling. Verander vandaag in morgen." });
  assert.equal(subtitle.patches[0]?.setting, "subtitle");
  assert.match(subtitle.summary, /geen nieuwe stem/);
});

test("a shorter close keeps the overlap and does not speed the voice", () => {
  const plan = planDirection("Maak mijn afsluiting iets korter zodat het filmpje ongeveer 35 seconden blijft. De teksten mogen tegelijk verschijnen.");
  assert.equal(plan?.kind, "overlapping-close");
  assert.match(plan?.summary ?? "", /niet versneld/);
  assert.match(plan?.summary ?? "", /tegelijk/);
});

test("one sentence overlaps the brand close and drops the separate ending", () => {
  const sentence = "Laat na nee broer de eindtekst meteen verschijnen. Ik vertel ondertussen nog wat over HomeCheff. Laat mij tussendoor even sprekend in beeld komen en eindig met ons allemaal samen, terwijl die teksten gewoon blijven staan.";
  const plan = planDirection(sentence);
  assert.equal(plan?.kind, "overlapping-close");
  assert.equal(plan?.questions.length, 0);
  assert.equal(plan?.holdSeconds, null);
  assert.match(plan?.summary ?? "", /niet de som van de lagen/);
  const turn = planCustomerTurn({ message: sentence });
  assert.equal(turn.patches.find((patch) => patch.setting === "timelineCue")?.value, "spoken-close-overlap");
  assert.equal(turn.patches.some((patch) => patch.setting === "spoken"), false);
});

test("a later close sentence keeps the earlier look", () => {
  const packet = "Kapsel wat strakker. Geen horloge, draag ik nooit. Laat na nee broer de eindtekst meteen verschijnen. Ik vertel ondertussen nog wat over HomeCheff. Laat mij tussendoor even sprekend in beeld komen en eindig met ons allemaal samen, terwijl die teksten gewoon blijven staan.";
  const turn = planCustomerTurn({ message: packet });
  assert.match(turn.summary, /samenbeeld/);
  assert.equal(turn.patches.find((patch) => patch.setting === "timelineCue")?.value, "spoken-close-overlap");
  assert.equal(turn.patches.find((patch) => patch.setting === "kapsel")?.value, "strakker, gezicht blijft");
});

test("the lamp budgets keep unknown costs unknown and do not use a 720p price", () => {
  const budgets = lampBudgets();
  assert.ok(budgets.withCloseUsd > budgets.baseUsd);
  assert.ok(budgets.withCloseUsd < budgets.comparedWithStackedUsd);
  assert.ok(budgets.durationSeconds < budgets.stackedDurationSeconds);
  assert.equal(budgets.presenterSeconds, 3);
  assert.equal(budgets.replacedSeconds, 5);
  assert.equal(budgets.fits35, true);
  assert.ok(budgets.withTwoRepairsUsd > budgets.withOneRepairUsd);
  assert.equal(budgets.outfitPlateUsd, 0.302649);
  assert.ok(budgets.reuseSavingUsd(5) > budgets.outfitPlateUsd);
  const background = budgets.tracks.find((track) => track.id === "background");
  const group = budgets.tracks.find((track) => track.id === "group");
  const speech = budgets.tracks.find((track) => track.id === "speech");
  assert.ok(background && group && speech);
  assert.equal(background.end, group.start);
  assert.ok(speech.start < speech.end);
  assert.ok(speech.end <= budgets.durationSeconds);
  assert.equal(budgets.storage, null);
  assert.equal(budgets.musicRights, null);
  const plans = subscriptionCapacity();
  assert.equal(plans[0]?.grossEur, 15);
  assert.equal(plans[0]?.legacyGrossEur, 7.99);
  assert.equal(plans[0]?.motion1080pHc, null);
  assert.equal(plans.find((plan) => plan.plan === "studio")?.hc, 5000);
  assert.ok(budgets.withExistingDesignerUsd < budgets.withPartialDesignerUsd);
  assert.equal(budgets.withPartialDesignerUsd, budgets.withNewDesignerUsd);
  assert.ok(budgets.withTwoRepairsUsd <= budgets.proposedCeilingUsd);
  assert.equal(budgets.closeSeconds, 8);
  assert.ok(budgets.twoLookPlatesUsd <= budgets.lookPlateCeilingUsd);
  assert.ok(budgets.episodeAfterLookPlatesUsd < budgets.withPartialDesignerUsd + budgets.twoLookPlatesUsd);
  const known = sumKnown([{ id: "a", label: "spraak", usd: 0.02, status: "CALCULATED", hc: null }, { id: "b", label: "opslag", usd: null, status: "UNKNOWN", hc: null }]);
  assert.equal(known.knownUsd, 0.02);
  assert.deepEqual(known.unknown, ["opslag"]);
  const room = brandingDiscountRoom({ priceUsd: 10, costUsd: 6, discount: 0.2 });
  assert.equal(room.leftUsd, 8);
  assert.equal(room.margin, 0.2);
});
