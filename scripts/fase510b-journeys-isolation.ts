import { draftFromConversation, filledTemplateHref } from "../src/lib/studio-chat-production-draft";
import { chatDraftStorageKey } from "../src/lib/studio-chat-production-draft";
import { classifyChatDirectorIntent } from "../src/lib/studio-chat-director";
import { episode3V11UsesRejectedAsset, EPISODE_3_V11_SHOTS } from "../src/lib/studio-episode-3-v11-concept";

const journeys = [
  ["eigen locatie", ["Ik heb een eigen bakkerij aan de Markt en wil klanten naar de winkel halen.", "Gebruik mijn echte gevel.", "Akkoord, zet klaar."]],
  ["kapsalon", ["Ik heb een kapsalon en wil een grappige video.", "De kapper komt zelf in beeld.", "Akkoord, zet klaar."]],
  ["restaurant", ["Ik heb een restaurant en wil een gezellige video.", "Akkoord, zet klaar."]],
  ["product", ["Ik wil een productvideo voor mijn zelfgemaakte jam.", "Akkoord, zet klaar."]],
  ["vervolg", ["Maak hier een vervolgaflevering van.", "Gebruik dezelfde persoon maar andere kleding.", "Akkoord, zet klaar."]],
  ["mix", ["De eigenaar moet realistisch blijven en de mascottes mogen cartoon zijn.", "Akkoord, zet klaar."]],
] as const;

const results = journeys.map(([name, messages]) => {
  const started = Date.now();
  const draft = draftFromConversation([...messages]);
  return {
    name,
    ms: Date.now() - started,
    template: filledTemplateHref(draft),
    paidStarted: draft.paidStarted,
    missing: draft.missing,
    clothing: draft.clothing,
    visualMix: draft.visualMix,
    christmasLeak: /kerstboom|rasta|designer|cheff|o dennenboom/i.test(JSON.stringify(draft)) && name !== "mix",
    needsTechnicalIds: /shotId|prompt|provider/i.test(JSON.stringify(draft)),
  };
});

const isolation = {
  ownerA: chatDraftStorageKey({ ownerId: "owner-a", sessionId: "s1" }),
  ownerB: chatDraftStorageKey({ ownerId: "owner-b", sessionId: "s1" }),
  sameTitleDifferentProject: chatDraftStorageKey({ ownerId: "owner-a", projectId: "p1" }) !== chatDraftStorageKey({ ownerId: "owner-a", projectId: "p2" }),
  durationNotPaid: classifyChatDirectorIntent("Maak de video maximaal 35 seconden.") !== "start_paid",
  zetKlaar: classifyChatDirectorIntent("Akkoord, zet klaar."),
  rejectedOut: !episode3V11UsesRejectedAsset(EPISODE_3_V11_SHOTS.map((shot) => shot.plateId)),
};

console.log(JSON.stringify({ results, isolation }, null, 2));
