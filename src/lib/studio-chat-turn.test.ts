import assert from "node:assert/strict";
import test from "node:test";
import { planStudioChatTurn, studioChatFailureCopy } from "@/lib/studio-chat-turn";

test("greetings and incomplete orders stay conversational", () => {
  assert.equal(planStudioChatTurn({ messages: ["Hey"] }).reply, "Hallo! Wat zou je vandaag willen maken?");
  assert.equal(planStudioChatTurn({ messages: ["Hey"] }).readyForProposal, false);
  assert.equal(planStudioChatTurn({ messages: ["Ik wil een video maken"] }).reply, "Wat voor video heb je in gedachten?");
  assert.equal(planStudioChatTurn({ messages: ["Ik wil een commercial"] }).reply, "Voor welk product of bedrijf?");
  assert.equal(planStudioChatTurn({ messages: ["Viering: Arabier-salto"], hasPhoto: true, presetId: "goal_celebration" }).reply, "Leuk! Ik neem de arabier-salto mee. Welk tenue wil je dragen?");
  assert.equal(planStudioChatTurn({ messages: ["Kleding: Eigen shirtreferentie"], presetId: "goal_celebration" }).reply, "Voeg een foto van jouw shirt toe.");
  assert.equal(planStudioChatTurn({ messages: ["Wat kost een fotoanimatie?"] }).kind, "price");
  assert.equal(planStudioChatTurn({
    messages: ["Stel eerst de korte personalisatievragen van deze preset, vóór de definitieve prijs."],
    hasPhoto: true,
    presetId: "goal_celebration",
  }).reply, "Kies hieronder de opties voor deze preset. Je foto blijft gekoppeld.");
});

test("failed delivery copy mentions that no HC was charged", () => {
  assert.match(studioChatFailureCopy("MOTION_RESULT_UNREADABLE", false), /geen HC afgeschreven/);
  assert.match(studioChatFailureCopy("PRESET_PLATE_UNAVAILABLE", false), /scènebeeld/);
});
