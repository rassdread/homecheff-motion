import assert from "node:assert/strict";
import test from "node:test";
import { buildSpeechOrders, lampSpeechProject, sampleBakerySpeech } from "./studio-2-speech-project";
import {
  audioPlanFor,
  brandCloseRequest,
  classifyAudioDirection,
  collectedEffects,
  lampCoverage,
  openingPreview,
  optimizedLampBudget,
  plannedAudioClock,
  productionSteps,
  quoteLampSpeech,
  requiredScenePlates,
} from "./studio-2-audio-plan";
import { decideSpeechOrder } from "./studio-2-speech-gate";
import { interpretationRoute, planCustomerTurn } from "./studio-2-customer-ai";

test("spoken and silent productions do not share every step", () => {
  const spoken = productionSteps("spoken");
  const silent = productionSteps("silent");
  assert.equal(spoken.includes("Lipsync alleen bij een zichtbare mond"), true);
  assert.equal(silent.includes("Lipsync alleen bij een zichtbare mond"), false);
  assert.equal(silent.includes("Stemmen en dialoog"), false);
});

test("three customer sentences produce three audio plans", () => {
  const bakery = audioPlanFor("Maak een reclame voor mijn bakkerij. Je hoort eerst de oven en daarna vertel ik wat er vandaag in de aanbieding is.");
  const salon = audioPlanFor("Laat de deurbel van mijn kapsalon gaan voordat ik de klant begroet.");
  const reuse = audioPlanFor("Gebruik mijn bestaande video maar spreek alleen de nieuwe aanbieding in en laat de muziek zachter staan.");
  assert.equal(bakery.first, "oven");
  assert.equal(salon.first, "deurbel");
  assert.equal(reuse.first, "stem");
  assert.notEqual(bakery.id, salon.id);
  assert.notEqual(salon.id, reuse.id);
  assert.equal(reuse.music, "zachter");
  assert.equal(reuse.newPicture, false);
  for (const message of [bakery, salon, reuse]) {
    const turn = planCustomerTurn({ message: message.id === "bakery"
      ? "Maak een reclame voor mijn bakkerij. Je hoort eerst de oven en daarna vertel ik wat er vandaag in de aanbieding is."
      : message.id === "salon"
        ? "Laat de deurbel van mijn kapsalon gaan voordat ik de klant begroet."
        : "Gebruik mijn bestaande video maar spreek alleen de nieuwe aanbieding in en laat de muziek zachter staan." });
    assert.equal(interpretationRoute("test", turn), "local");
  }
});

test("a brand close stays with the same customer", () => {
  const own = brandCloseRequest("Gebruik aan het einde weer mijn vaste reclameboodschap.", true);
  const other = brandCloseRequest("Gebruik aan het einde weer mijn vaste reclameboodschap.", false);
  assert.equal(own?.allowed, true);
  assert.equal(other?.allowed, false);
  const turn = planCustomerTurn({ message: "Gebruik aan het einde weer mijn vaste reclameboodschap." });
  assert.equal(interpretationRoute("merk", turn), "local");
  assert.match(turn.summary, /niet opnieuw besteld|niets besteld/);
});

test("the hearing sentence stays local and does not order motion", () => {
  const message = "Laat me eerst even horen hoe de aflevering wordt, met alle stemmen, muziek en geluiden erbij. Maak daarna pas de bewegingen, zodat alles goed op elkaar aansluit.";
  const turn = planCustomerTurn({ message });
  assert.equal(interpretationRoute(message, turn), "local");
  assert.equal(turn.patches.some((patch) => patch.value === "audio-eerst"), true);
});

test("a volume change is free and a changed word is quoted", () => {
  const quiet = classifyAudioDirection("Die hakken hoor ik bijna niet.");
  const loud = classifyAudioDirection("Zet de hakken zachter.");
  const bakery = {
    lines: [{ id: "price", speaker: "Noor", text: "Twintig broodjes voor vijftien euro.", costUsd: 0.004, gender: "female" as const }],
  };
  const word = classifyAudioDirection("Verander alleen het woord twintig in vijftien.", bakery);
  assert.equal(quiet?.local, true);
  assert.match(quiet?.value ?? "", /harder/);
  assert.match(loud?.value ?? "", /zachter/);
  assert.equal(word?.lineId, "price");
  assert.equal(word?.costUsd, 0.004);
  const turn = planCustomerTurn({ message: "Verander alleen het woord twintig in vijftien." });
  assert.match(turn.summary, /niets besteld/);
  assert.match(turn.questions[0] ?? "", /uitspreken/);
  assert.equal(turn.patches.length, 0);
});

test("speech stays under the ceiling and keeps Brother only for Rasta", () => {
  const quote = quoteLampSpeech();
  assert.equal(quote.withinCeiling, true);
  assert.equal(quote.cheffSpoken, false);
  assert.equal(quote.reused, 0);
  assert.equal(quote.newGenerations, 10);
  const twenty = quote.lines.find((line) => line.id === "twenty");
  assert.match(twenty?.sentText ?? "", /Brother/);
  assert.equal(quote.lines.some((line) => line.speaker === "CHEFF"), false);
  const sergio = quote.lines.find((line) => line.id === "no");
  assert.match(sergio?.sentText ?? "", /broer/);
  assert.equal(sergio?.model, "eleven_v3");
});

test("lipsync is skipped when the mouth is not the subject", () => {
  const lines = lampCoverage();
  assert.equal(lines.find((line) => line.id === "come")?.lipsync, false);
  assert.equal(lines.find((line) => line.id === "bow")?.lipsync, false);
  assert.equal(lines.find((line) => line.id === "twenty")?.lipsync, true);
  const budget = optimizedLampBudget();
  assert.equal(budget.lipsyncRequests < budget.originalLipsyncRequests, true);
  assert.equal(budget.extraImageUsd > 0, true);
  assert.equal(requiredScenePlates().every((plate) => plate.usableAsMotionSource === false), true);
});

test("the opening is playable and still missing the heels", () => {
  const opening = openingPreview();
  assert.equal(opening.seconds, 8);
  assert.equal(opening.ready, false);
  assert.equal(opening.missing.includes("hakken"), true);
  assert.equal(collectedEffects().every((effect) => effect.license === "CC0" && effect.commercial), true);
  assert.equal(plannedAudioClock().measuredSeconds, null);
});

test("a live speech adapter is not complete without a provider reference", () => {
  const quote = quoteLampSpeech();
  const gate = { costUsd: quote.costUsd, ceilingUsd: quote.ceilingUsd, lineCount: quote.lines.length };
  const waiting = decideSpeechOrder({
    localOwner: true,
    approved: false,
    execute: false,
    adapter: "live",
    ...gate,
  });
  assert.equal(waiting.body.orderStatus, "AWAITING_APPROVAL");
  assert.equal(waiting.body.sent, false);
  const simulated = decideSpeechOrder({
    localOwner: true,
    approved: true,
    execute: true,
    adapter: "simulated",
    ...gate,
  });
  assert.equal(simulated.body.orderStatus, "SIMULATED");
  assert.equal(simulated.body.providerCalls, 0);
  const missed = decideSpeechOrder({
    localOwner: true,
    approved: true,
    execute: true,
    adapter: "live",
    ...gate,
    send: () => ({ sent: false, providerRef: null }),
  });
  assert.equal(missed.body.ok, false);
  assert.equal(missed.body.orderStatus, "FAILED");
  assert.equal(missed.body.sent, false);
  const done = decideSpeechOrder({
    localOwner: true,
    approved: true,
    execute: true,
    adapter: "live",
    ...gate,
    send: () => ({ sent: true, providerRef: "req_test", providerCalls: 1 }),
  });
  assert.equal(done.body.orderStatus, "COMPLETED");
  assert.equal(done.body.providerRef, "req_test");
  const stranger = decideSpeechOrder({
    localOwner: false,
    approved: true,
    execute: true,
    adapter: "live",
    ...gate,
  });
  assert.equal(stranger.body.code, "UNPRICED_PROVIDER_BLOCKED");
  const outside = decideSpeechOrder({
    localOwner: true,
    approved: true,
    execute: true,
    adapter: "live",
    ...gate,
    scopeApproved: false,
    send: () => { throw new Error("geen verzending"); },
  });
  assert.equal(outside.body.code, "APPROVAL_SCOPE");
});

test("another project does not reuse the comedy lines", () => {
  const lamp = buildSpeechOrders(lampSpeechProject());
  const bakery = buildSpeechOrders(sampleBakerySpeech());
  assert.equal(lamp.length, 10);
  assert.equal(bakery.length, 2);
  assert.equal(bakery.some((line) => /Rasta|DESIGNER|Sergio|HomeCheff/.test(line.text)), false);
  assert.equal(sampleBakerySpeech().liveApproved, false);
  assert.equal(lampSpeechProject().liveApproved, true);
  assert.equal(lamp.filter((line) => line.modelId === "eleven_v3").length, 2);
  assert.equal(lamp.filter((line) => line.modelId === "eleven_multilingual_v2").length, 8);
});

test("audio edits stay on the sound or line that was named", () => {
  const salon = {
    lines: [
      { id: "one", speaker: "Noor", voiceName: "Noor", text: "Goedemiddag.", costUsd: 0.002, gender: "female" as const },
      { id: "two", speaker: "Noor", voiceName: "Noor", text: "De stoel is vrij.", costUsd: 0.003, gender: "female" as const },
      { id: "last", speaker: "Ik", voiceName: "Ik", text: "Tot de volgende keer.", costUsd: 0.002, gender: "male" as const },
    ],
    selectedSpeaker: "Ik",
  };
  const quiet = classifyAudioDirection("Die hakken hoor ik bijna niet.", salon);
  const loud = classifyAudioDirection("Nu zijn die hakken juist te hard.", salon);
  const water = classifyAudioDirection("Laat dat water eerder stoppen.", salon);
  const playful = classifyAudioDirection("Maak de tweede zin van haar wat speelser.", salon);
  const mine = classifyAudioDirection("Maak alleen mijn laatste zin iets rustiger.", salon);
  const music = classifyAudioDirection("Nee, zet alleen de muziek weer terug.", salon);
  const same = classifyAudioDirection("Laat de gesproken tekst hetzelfde.", salon);
  assert.match(quiet?.value ?? "", /hakken harder/);
  assert.match(loud?.value ?? "", /hakken zachter/);
  assert.equal(water?.target, "water");
  assert.match(water?.value ?? "", /eerder stoppen/);
  assert.equal(playful?.lineId, "two");
  assert.equal(playful?.local, false);
  assert.equal(mine?.lineId, "last");
  assert.equal(music?.target, "muziek");
  assert.equal(music?.value, "terug");
  assert.equal(same?.value, "ongewijzigd");
  assert.equal(quiet?.local && loud?.local && water?.local && music?.local && same?.local, true);
});
