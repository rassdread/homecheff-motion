import assert from "node:assert/strict";
import test from "node:test";
import { parseCustomerMemory } from "@/lib/studio-2-customer-memory";
import { planCustomerTurn } from "@/lib/studio-2-customer-ai";
import { listShortEpisodeRequests, prepareShortLampEpisode } from "@/lib/studio-2-lamp-episode";
import { auditProductionRules, PRODUCTION_TECHNIQUES } from "@/lib/studio-2-production-knowledge";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import { lampProductionBudgets, subscriptionCapacity } from "@/lib/studio-2-production-cost";
import {
  addProductToCampaign,
  chooseReuseProject,
  classifyChangeWork,
  classifyReuseIntent,
  commercialLanes,
  editBlocked,
  emptyBusinessProfile,
  musicVolumeFor,
  planRecurringBrief,
  recallConfirmed,
  sourceGaps,
  studioPromoTerms,
  voiceForEpisode,
} from "@/lib/studio-2-reuse";

test("edit, sequel and template stay different", () => {
  assert.equal(classifyReuseIntent("Laat alles hetzelfde behalve de prijs."), "edit");
  assert.equal(classifyReuseIntent("Maak de volgende aflevering."), "sequel");
  assert.equal(classifyReuseIntent("Gebruik de reclame van vorige week maar deze keer voor mijn nieuwe aanbieding."), "template");
  assert.equal(classifyReuseIntent("Bedenk iets nieuws voor mijn socials."), "brainstorm");
  assert.equal(classifyReuseIntent("Wat kost het wanneer ik alleen de prijs verander?"), "cost");
  assert.equal(classifyReuseIntent("Deze keer wil ik iets heel anders."), "independent");
  assert.equal(classifyReuseIntent("Start een nieuwe campagne voor de lente."), "campaign");
});

test("a vague earlier video asks which one", () => {
  const projects = [{ id: "a", title: "Roti vrijdag" }, { id: "b", title: "Lunch maandag" }];
  assert.match(chooseReuseProject("Maak weer zo'n filmpje als die van afgelopen vrijdag.", projects, null).question ?? "", /Welke eerdere video/);
  assert.equal(chooseReuseProject("Maak weer zo'n filmpje als die van afgelopen vrijdag.", projects, "Lunch maandag").title, "Lunch maandag");
});

test("a daily offer uses the new price and does not invent a time", () => {
  const profile = emptyBusinessProfile();
  profile.name = "De keuken";
  profile.presentation.presenter = "Noor";
  profile.brand.cta = "Reserveer";
  const offer = planRecurringBrief("Vandaag hebben we nasi in plaats van roti voor €12,50. Maak even een filmpje voor vanavond.", profile);
  assert.ok(offer);
  assert.match(offer.summary, /€12,50/);
  assert.match(offer.summary, /niet automatisch actueel/);
  assert.equal(offer.reused.includes("presentatie: Noor"), true);
  const story = planRecurringBrief("Ik heb morgen nog drie plekjes vrij. Maak daar een leuke story van.", profile);
  assert.ok(story);
  assert.match(story.summary, /3 plekken/);
  assert.match(story.summary, /geen afspraakmomenten/);
  assert.equal(story.aspect, "9:16");
  const shop = planRecurringBrief("Zelfde stijl als vorige week, deze keer met deze producten.", profile);
  assert.ok(shop);
  assert.equal(shop.work, "local-edit");
});

test("one episode can use another voice without replacing the default", () => {
  const choice = voiceForEpisode("Donovan Wilson", "Lucy");
  assert.equal(choice.voice, "Lucy");
  assert.equal(choice.defaultVoice, "Donovan Wilson");
  assert.equal(choice.scope, "episode");
  assert.equal(voiceForEpisode("Victor", null).scope, "default");
});

test("a confirmed preference is still there after the memory is read again", () => {
  const saved = parseCustomerMemory(JSON.stringify({
    preferences: [{ key: "outfit", value: "donkerblauwe broek", scope: "character", character: "Sergio", confirmed: true }],
  }));
  const again = parseCustomerMemory(JSON.stringify(saved));
  assert.equal(recallConfirmed(again.preferences, "outfit", "Sergio")?.value, "donkerblauwe broek");
  assert.equal(recallConfirmed(again.preferences, "outfit", "Rasta"), null);
});

test("a new product stays inside the campaign and keeps the presenter", () => {
  const profile = emptyBusinessProfile();
  profile.presentation.presenter = "Noor";
  const next = addProductToCampaign(profile, "Avondkaart", "nasi");
  assert.deepEqual(next.campaigns[0]?.products, ["nasi"]);
  assert.equal(next.presentation.presenter, "Noor");
  const turn = planCustomerTurn({
    message: "Zelfde stijl als vorige week, deze keer met deze producten.",
    memory: { ...parseCustomerMemory(null), business: next },
    projects: [{ id: "1", title: "Avondkaart" }],
    selectedTitle: "Avondkaart",
  });
  assert.match(turn.summary, /Noor|huisstijl|basis|Avondkaart/);
  assert.equal(turn.patches.some((patch) => patch.setting === "Personages" && patch.value === "Noor"), true);
});

test("mixed audio cannot quietly lower only the music", () => {
  assert.match(editBlocked("Zet de muziek 20 procent zachter.", false) ?? "", /stem/);
  assert.equal(editBlocked("Zet de muziek 20 procent zachter.", true), null);
  assert.equal(musicVolumeFor("Zet de muziek 20 procent zachter.", 1), 0.8);
  const turn = planCustomerTurn({ message: "Zet de muziek 20 procent zachter.", separateAudio: true });
  assert.equal(turn.patches[0]?.value, 0.8);
  const blocked = planCustomerTurn({ message: "Zet de muziek 20 procent zachter.", separateAudio: false });
  assert.equal(blocked.patches.length, 0);
});

test("a price on screen is a local edit and a spoken price is new speech", () => {
  assert.equal(classifyChangeWork("Verander de prijs in beeld van €24,95 naar €19,95.").work, "local-edit");
  assert.equal(classifyChangeWork("Zeg de nieuwe prijs van €19,95.").work, "speech");
  assert.equal(classifyChangeWork("Zet een andere website op de eindkaart.").external, null);
});

test("missing stems stay missing and the promo discount stays off", () => {
  const gaps = sourceGaps(["spraak", "muziek", "ondertitel", "logo", "eindkaart"]);
  assert.equal(gaps.editable.includes("muziek"), true);
  assert.equal(gaps.missing.includes("lipsync"), true);
  assert.equal(studioPromoTerms().active, false);
  assert.equal(studioPromoTerms().discountPercent, 0);
});

test("the short lamp plan includes the designer and does not order the bead tree", () => {
  const requests = listShortEpisodeRequests();
  assert.equal(requests.length, 27);
  assert.equal(requests.some((item) => item.id === "designer-character"), true);
  assert.equal(requests.some((item) => item.id === "group-plate"), true);
  const episode = prepareShortLampEpisode({ requestText: "Onder de lampen", locale: "nl" });
  const reveal = episode.shots.find((shot) => shot.id === "product-reveal");
  assert.equal(reveal?.reuse, true);
  assert.equal(episode.payloads.some((item) => item.shotId === "product-reveal"), false);
  assert.equal(episode.shots.find((shot) => shot.id === "group-garden")?.lipsync, "none");
});

test("the lamp budget keeps unknown costs unknown", () => {
  const budget = lampProductionBudgets();
  assert.equal(budget.normal.status, "ESTIMATED");
  assert.equal(budget.normal.usd, 2.9611);
  assert.ok((budget.oneRepair.usd ?? 0) > 0.2);
  assert.ok(budget.unknown.includes("opslag"));
  const plans = subscriptionCapacity();
  assert.equal(plans[0]?.storageGb, 5);
  assert.equal(plans.every((plan) => plan.motion1080Priced === false), true);
});

test("edit, sequel and template each receive production rules without the blocked ones", () => {
  for (const sentence of ["Verander alleen de prijs.", "Maak de volgende aflevering met dezelfde personages.", "Gebruik dezelfde presentatrice en huisstijl."]) {
    const audit = auditProductionRules(readCustomerIntent(sentence, "nl"));
    assert.equal(audit.length, PRODUCTION_TECHNIQUES.length);
    assert.equal(audit.filter((rule) => rule.id === "multi-face-lipsync" && rule.prompt).length, 0);
  }
  assert.equal(commercialLanes().length, 6);
});
