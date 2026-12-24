import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildCustomerProposal } from "./studio-2-customer-proposal";
import { buildChatPriceInsight } from "./studio-chat-price-insight";
import { classifyChatDirectorIntent, planChatDirectorTurn } from "./studio-chat-director";
import { planCharacterStyleConversion } from "./studio-character-style-conversion";
import { buildDirectorConversation } from "./studio-director-conversation";
import { customerLlmLiveAllowed } from "./studio-2-customer-ai";
import { studioPresetCards } from "./studio-preset-catalog";
import { liveCatalogStillActive } from "./studio-production-price-catalog";

test("director asks only unknown questions and keeps paid generation off", () => {
  const open = planChatDirectorTurn({ message: "Ik wil een video voor mijn restaurant." });
  assert.equal(open.followUpQuestion, "Wil je een realistische video of een animatie?");
  const known = planChatDirectorTurn({
    message: "Maak een fotorealistische video vanuit een foto.",
  });
  assert.equal(known.followUpQuestion?.includes("uploaden"), true);
  const styled = planChatDirectorTurn({
    message: "Maak een realistische commercial van 15 seconden.",
  });
  assert.equal(styled.followUpQuestion, null);
  const remembered = planChatDirectorTurn({
    message: "Maak de video voor mijn restaurant.",
    earlier: ["Ik wil een animatie."],
  });
  assert.equal(remembered.followUpQuestion, null);
  assert.equal(open.paidGenerationAllowed, false);
});

test("follow-up commands stay local or reuse existing material", () => {
  assert.equal(classifyChatDirectorIntent("Maak de muziek zachter."), "music_volume");
  assert.equal(classifyChatDirectorIntent("Pas de ondertiteling aan."), "subtitles");
  assert.equal(classifyChatDirectorIntent("Voeg mijn logo toe."), "logo");
  assert.equal(classifyChatDirectorIntent("Maak een andere taalversie."), "language_version");
  assert.equal(classifyChatDirectorIntent("Verander alleen scène 3."), "scene_scope");
  assert.equal(classifyChatDirectorIntent("Gebruik dezelfde stem als in de vorige aflevering."), "reuse_voice");
  assert.equal(classifyChatDirectorIntent("Maak een vervolg op mijn vorige film."), "sequel");
  const language = buildCustomerProposal({ messages: ["Maak een andere taalversie."] });
  assert.equal(language.workflow, "language_version");
  assert.equal(language.totalHc, 0);
  assert.match(language.summary, /taalversie/);
  const sceneThree = buildCustomerProposal({ messages: ["Verander alleen scène 3."], locale: "nl" });
  assert.match(sceneThree.summary, /scène 3/);
  const sequel = buildCustomerProposal({ messages: ["Maak een vervolg op mijn vorige film."] });
  assert.equal(sequel.parts.includes("episode_reuse"), true);
  const quieter = buildCustomerProposal({ messages: ["Maak de muziek zachter."] });
  assert.equal(quieter.totalHc, 0);
  assert.equal(quieter.hcConsumed, 0);
  assert.equal(quieter.executable, false);
});

test("style conversion preserves identity and blocks protected series characters", () => {
  const customer = planCharacterStyleConversion({
    message: "Maak een realistische versie van mijn personage.",
    characterName: "Mila",
    currentStyle: "stylized-animation",
  });
  assert.equal(customer.requested, true);
  assert.equal(customer.toStyle, "photoreal-human");
  assert.equal(customer.identityPreserved, true);
  assert.equal(customer.originalVersionPreserved, true);
  assert.equal(customer.executable, false);
  assert.equal(customer.hcConsumed, 0);
  const cheff = planCharacterStyleConversion({
    message: "Maak een realistische versie van Cheff.",
    characterName: "Cheff",
  });
  assert.equal(cheff.protectedCharacter, true);
  assert.match(cheff.blockedReason ?? "", /beschermde seriepersonage/);
});

test("conversation cards show plan, reuse, HC and never spend chat HC", () => {
  const proposal = buildCustomerProposal({
    messages: ["Maak een productcommercial met mijn logo, stem en ondertiteling."],
  });
  const insight = buildChatPriceInsight({ proposal, availableHc: 40 });
  const director = planChatDirectorTurn({ message: proposal.requestText });
  const conversation = buildDirectorConversation({ proposal, insight, director, availableHc: 40 });
  assert.equal(conversation.cards.some((card) => card.kind === "story"), true);
  assert.equal(conversation.cards.some((card) => card.kind === "hc"), true);
  assert.equal(conversation.approvalRequired, true);
  assert.equal(conversation.chatMessageSpendsHc, false);
  assert.equal(conversation.paidChatLive, false);
  assert.equal(proposal.hcConsumed, 0);
  if (!proposal.totalKnown) {
    assert.equal(insight.totalHc, null);
  }
});

test("quality notes separate measured checks from suspicions and paid chat stays off", () => {
  const proposal = buildCustomerProposal({
    messages: ["Maak een realistische video met lipsync en ondertiteling."],
    references: [{ kind: "character", id: "char-1", name: "Mila" }],
  });
  const insight = buildChatPriceInsight({ proposal, availableHc: 10 });
  const conversation = buildDirectorConversation({
    proposal,
    insight,
    director: planChatDirectorTurn({ message: proposal.requestText }),
    availableHc: 10,
  });
  assert.equal(conversation.qc.some((item) => item.kind === "measured" || item.kind === "manual" || item.kind === "suspicion"), true);
  assert.equal(customerLlmLiveAllowed({}), false);
  assert.equal(liveCatalogStillActive({}), true);
  assert.equal(studioPresetCards().length, 70);
});

test("photo videos and commercials stay new productions when they mention extras", () => {
  const photoVideo = buildCustomerProposal({ messages: ["Maak een fotorealistische video vanuit een foto."] });
  assert.equal(photoVideo.workflow, "new_video");
  assert.equal(photoVideo.style.includes("Fotorealistisch"), true);
  const commercial = buildCustomerProposal({
    messages: ["Maak een productcommercial inclusief huisstijl, stem, logo en ondertiteling."],
  });
  assert.equal(commercial.workflow, "new_video");
  assert.equal(classifyChatDirectorIntent("Maak een productcommercial inclusief huisstijl, stem, logo en ondertiteling."), "new_idea");
  assert.equal(classifyChatDirectorIntent("Pas de ondertiteling aan."), "subtitles");
  const conversion = planCharacterStyleConversion({ message: "Maak een realistische versie van Cheff." });
  assert.equal(conversion.characterName?.toLocaleLowerCase("nl"), "cheff");
  assert.equal(conversion.protectedCharacter, true);
});

test("a new episode with named characters does not reuse the garden second-episode script", () => {
  const named = buildCustomerProposal({
    messages: ["Maak een nieuwe aflevering met bestaande personages Cheff, Designer en Rasta."],
  });
  assert.equal(named.summary.includes("tuin"), false);
  assert.equal(named.summary.includes("Sergio"), false);
  assert.match(named.summary, /nieuwe aflevering met dezelfde personages/);
  const second = buildCustomerProposal({
    messages: ["Maak een tweede aflevering van Alles uit eigen tuin met dezelfde personages, stemmen, kleding en locatie. Bedenk een nieuwe grappige situatie rondom DESIGNER. Houd mijn uitstraling rustig en zelfverzekerd. Gebruik passende reggaemuziek en eindig met ons drieën in de tuin."],
  });
  assert.match(second.summary, /tweede aflevering/);
});

test("proposal chat keeps inline cards and explicit confirmation", () => {
  const proposal = readFileSync("src/app/studio/app/proposal/page.tsx", "utf8");
  const home = readFileSync("src/app/studio/app/page.tsx", "utf8");
  assert.match(proposal, /s2-director-cards/);
  assert.match(proposal, /s2-chat-thread/);
  assert.match(proposal, /Dit voorstel aanhouden/);
  assert.match(proposal, /Start productie/);
  assert.match(home, /Wat wil je maken\?/);
  assert.match(home, /Een chatbericht start nooit een betaalde productie/);
  assert.match(home, /directorIntent === "sequel"/);
  assert.match(home, /!selection && opensProposal/);
  assert.match(home, /startsNewProduction/);
  assert.match(home, /startFreshProductionSession/);
});
