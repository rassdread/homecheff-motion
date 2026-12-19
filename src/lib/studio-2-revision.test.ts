import assert from "node:assert/strict";
import test from "node:test";
import type { AudioEditContext } from "@/lib/studio-2-audio-edit";
import { interpretationRoute, planCustomerTurn } from "@/lib/studio-2-customer-ai";
import { optimizedLampBudget, plannedAudioClock } from "@/lib/studio-2-audio-plan";
import {
  describeSpeechAccess,
  interpretRevision,
  preparedSpeechRevision,
  quotedRevision,
  revisionSpeechCost,
} from "@/lib/studio-2-revision";
import { audioContextFromSpeechProject, lampSpeechProject, sampleBakerySpeech } from "@/lib/studio-2-speech-project";

const CUSTOMER = "Ik mis Cheff nog. Laat hem na ja maar dat doe ik ook zeggen mon dieu laat die boompjes maar zien. Rasta moet zeggen brother ik mag er maar vijf in plaats van ik heb er maar vijf. En ik wil op het einde zeggen nee broer gaan we nieeeet doen, beetje droog terwijl ik mijn hoofd schud. Die hakken hoor ik ook niet, die moeten duidelijk dichterbij komen voordat Rasta zich omdraait. Verder alles hetzelfde laten.";

const isolated: AudioEditContext = {
  cast: ["Cheff", "Rasta", "Bakker", "Kapper"],
  selectedSpeaker: "Rasta",
  lines: [
    { id: "five", speaker: "Rasta", text: "Ik heb er maar vijf.", costUsd: 0.01 },
    { id: "bread", speaker: "Bakker", text: "Het brood is klaar.", costUsd: 0.01 },
  ],
};

test("the customer sentence prepares three lines and keeps the brand close", () => {
  const project = lampSpeechProject();
  const plan = interpretRevision(CUSTOMER, audioContextFromSpeechProject(project));
  assert.ok(plan);
  assert.equal(plan.source, "local");
  assert.equal(plan.keepRest, true);
  const paid = plan.changes.filter((item) => item.paid && item.value !== "nieuwe tekst");
  assert.equal(paid.length, 3);
  const cheff = paid.find((item) => item.kind === "add-line");
  const rasta = paid.find((item) => item.lineId === "twenty");
  const sergio = paid.find((item) => item.lineId === "no");
  assert.equal(cheff?.target, "CHEFF");
  assert.equal(cheff?.value, "Mon dieu… laat die boompjes maar zien!");
  assert.equal(cheff?.afterLineId, "same");
  assert.equal(rasta?.value, "TWINTIG?! Brother, ik mag er maar vijf!");
  assert.equal(sergio?.value, "Nee, broer… gaan we níééét doen");
  assert.equal(sergio?.subtitle, "Nee, broer… gaan we niet doen");
  assert.equal(paid.some((item) => item.lineId === "close"), false);
  assert.equal(plan.changes.some((item) => item.kind === "sound" && item.value === "luider en dichterbij"), true);
  assert.equal(plan.changes.some((item) => item.kind === "reaction"), true);
  assert.equal(plan.changes.some((item) => item.kind === "body"), true);
  assert.equal(plan.changes.some((item) => item.kind === "delivery" && item.value === "droog"), true);
  const quote = quotedRevision(project, CUSTOMER);
  assert.ok(quote);
  assert.equal(quote.lineCount, 3);
  assert.equal(quote.liveApproved, false);
  assert.equal(quote.withinCeiling, true);
  assert.equal(quote.ceilingUsd, 0.05);
  assert.equal(revisionSpeechCost(plan) < 0.05, true);
  const revision = preparedSpeechRevision(project, CUSTOMER);
  assert.equal(revision?.liveApproved, false);
  assert.equal(revision?.versionId, "audio-v2");
  assert.equal(revision?.lines.find((line) => line.lineId === "no")?.emotion, "droog");
  assert.equal(revision?.lines.find((line) => line.lineId === "added-cheff")?.speakerId, "cheff");
  const turn = planCustomerTurn({ message: CUSTOMER, audio: audioContextFromSpeechProject(project) });
  assert.equal(turn.source, "deterministic");
  assert.equal(turn.providerCalls, 0);
  assert.equal(interpretationRoute(CUSTOMER, turn), "local");
});

test("approval and the owner stay on the project that owns them", () => {
  const lamp = lampSpeechProject();
  const bakery = sampleBakerySpeech();
  assert.equal(lamp.liveApproved, true);
  assert.equal(lamp.ownerSpeakerId, "sergio");
  assert.equal(bakery.liveApproved, false);
  assert.equal(bakery.ownerSpeakerId, undefined);
  const ending = interpretRevision("Ik wil op het einde zeggen nee broer gaan we nieeeet doen.", audioContextFromSpeechProject(bakery));
  assert.equal(ending?.changes.find((item) => item.kind === "replace-line")?.target, "ik");
  assert.equal(ending?.changes.find((item) => item.kind === "replace-line")?.lineId, undefined);
  assert.equal(describeSpeechAccess({ email: "steve@homecheff.eu", ownerEmail: "steve@homecheff.eu" }).code, "OK");
  assert.equal(describeSpeechAccess({ email: "phase4f2b3-customer@localhost.test", ownerEmail: "steve@homecheff.eu" }).code, "NOT_YOUR_PROJECT");
});

test("twenty isolated customer sentences stay local", () => {
  const sentences = [
    "Ik hoor de hakken niet.",
    "Die hakken zijn nu te hard.",
    "Laat ze dichterbij komen.",
    "Laat hem pas omkijken wanneer hij haar hoort.",
    "Voeg Cheff toe aan het gesprek.",
    "Laat Cheff iets enthousiaster klinken.",
    "Maak van heb het woord mag.",
    "Laat hem dat laatste woord wat langer uitspreken.",
    "Alleen de ondertitel aanpassen.",
    "Alleen de gesproken tekst aanpassen.",
    "Laat de rest hetzelfde.",
    "Zet de vorige opname terug.",
    "Maak mijn laatste wijziging ongedaan.",
    "Haal de muziek tijdens de grap weg.",
    "Laat de muziek daarna weer terugkomen.",
    "Laat de volledige eindtekst tijdens mijn gesproken afsluiting staan.",
    "Geef de bakker een reactie op de oven.",
    "Laat de kapper reageren op de deurbel.",
    "Pas drie samenhangende dingen in één bericht aan.",
    "Open hetzelfde project na opnieuw inloggen.",
  ];
  assert.equal(sentences.length, 20);
  for (const sentence of sentences.slice(0, 19)) {
    const plan = interpretRevision(sentence, isolated);
    assert.ok(plan, sentence);
    assert.equal(plan.changes.some((item) => item.target === "Sergio"), false, sentence);
    const turn = planCustomerTurn({ message: sentence, audio: isolated });
    assert.equal(turn.providerCalls, 0, sentence);
    assert.equal(interpretationRoute(sentence, turn), "local", sentence);
  }
  const again = describeSpeechAccess({ email: "baker@example.com", ownerEmail: "baker@example.com" });
  assert.equal(again.code, "OK");
  assert.match(again.message, /opnieuw inloggen/);
});

test("speech that is already paid is not counted again", () => {
  const budget = optimizedLampBudget();
  assert.equal(Math.round((budget.alreadyPaidUsd - budget.speechUsd) * 100000) / 100000, 0.35127);
  assert.equal(Math.round((budget.imageUsd + budget.motionUsd + budget.lipsyncUsd) * 100000) / 100000, budget.remainingUsd);
  assert.equal(Math.round((budget.alreadyPaidUsd + budget.remainingUsd) * 100) / 100, Math.round(budget.totalUsd * 100) / 100);
  assert.equal(plannedAudioClock().measuredMixSeconds, 41.08);
  assert.equal(plannedAudioClock().measuredSeconds, null);
});
