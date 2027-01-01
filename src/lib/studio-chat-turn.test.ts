import assert from "node:assert/strict";
import test from "node:test";
import { planStudioChatTurn, studioChatFailureCopy } from "@/lib/studio-chat-turn";

test("greetings and incomplete orders stay conversational", () => {
  assert.equal(planStudioChatTurn({ messages: ["Hey"] }).reply, "Hallo! Wat zou je vandaag willen maken?");
  assert.equal(planStudioChatTurn({ messages: ["Hey"] }).readyForProposal, false);
  assert.equal(planStudioChatTurn({ messages: ["Ik wil een video maken"] }).reply, "Wat voor video heb je in gedachten?");
  assert.equal(planStudioChatTurn({ messages: ["Ik wil een commercial"] }).reply, "Voor welk product of bedrijf?");
  assert.equal(planStudioChatTurn({ messages: ["Viering: Arabier-salto"], hasPhoto: true, presetId: "goal_celebration" }).reply, "Die trick is nu niet beschikbaar. Kies een van de getoonde acties. Studio vervangt haar niet stilzwijgend.");
  assert.equal(planStudioChatTurn({ messages: ["Kleding: Eigen shirtreferentie"], presetId: "goal_celebration" }).reply, "Voeg een foto van jouw shirt toe, of kies er een uit je bibliotheek.");
  assert.equal(planStudioChatTurn({ messages: ["Locatie: Eigen locatiereferentie"], presetId: "goal_celebration" }).reply, "Voeg een foto van jouw locatie toe, of kies er een uit je bibliotheek.");
  assert.equal(planStudioChatTurn({ messages: ["Wat kost een fotoanimatie?"] }).kind, "price");
  assert.equal(planStudioChatTurn({
    messages: ["Een professionele promotievideo voor HomeCheff Studio, gericht op ondernemers, webshops en contentmakers. Vier productfoto's, vier verschillende presentatietechnieken, circa 24 seconden, verticaal 9:16, Engelstalige voice-over van EVA. Eerst bespreken, personaliseren en een kostenvoorstel tonen."],
  }).kind, "ready");
  assert.equal(planStudioChatTurn({ messages: ["Actie: Moonwalk"], hasPhoto: true, presetId: "moonwalk" }).readyForProposal, false);
  assert.equal(planStudioChatTurn({ messages: ["Actie: Sprongshot"], hasPhoto: true, presetId: "basketball_dunk_celebration" }).readyForProposal, false);
  assert.equal(planStudioChatTurn({
    messages: ["Stel eerst de korte personalisatievragen van deze preset."],
    hasPhoto: true,
    presetId: "goal_celebration",
  }).reply, "Kies hieronder de opties voor deze preset. Je foto blijft gekoppeld.");
});

test("failed delivery copy mentions that no HC was charged", () => {
  assert.match(studioChatFailureCopy("MOTION_RESULT_UNREADABLE", false), /geen HC afgeschreven/);
  assert.match(studioChatFailureCopy("PRESET_PLATE_UNAVAILABLE", false), /scènebeeld/);
});
