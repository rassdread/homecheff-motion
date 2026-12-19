import assert from "node:assert/strict";
import test from "node:test";
import { musicCuesFromMoments, musicGainAt } from "@/lib/studio-2-music-curve";
import { efficientVisualPlan, extendedVisualPlan, recommendedVisualPlan } from "@/lib/studio-2-lamp-visual";
import { interpretRevision } from "@/lib/studio-2-revision";
import { performanceMaySend, performanceRevision, pronunciationCause } from "@/lib/studio-2-performance";
import { lampSpeechProject, workingAudioContext } from "@/lib/studio-2-speech-project";

const CUSTOMER = "Die kok moet zeggen mon dieu laat maar zien die boompjes dan. Rasta mag wel wat verbaasder reageren op die twintig. En bij mij klinkt broer een beetje raar, zeg gewoon nee broer gaan we nieeeet doen, lekker droog en zelfverzekerd. Verder vind ik de muziek en de hakken nu goed dus die zo laten.";

test("the new customer sentence prepares three takes and keeps the approved sound", () => {
  const project = lampSpeechProject();
  const context = workingAudioContext(project);
  const plan = interpretRevision(CUSTOMER, context);
  assert.ok(plan);
  const paid = plan.changes.filter((item) => item.paid);
  assert.equal(paid.length, 3);
  assert.equal(paid.find((item) => item.lineId === "added-cheff")?.value, "Mon dieu… laat maar zien die boompjes dan!");
  assert.equal(paid.find((item) => item.lineId === "twenty")?.value, "TWINTIG?! Brother, ik mag er maar vijf!");
  assert.equal(paid.find((item) => item.lineId === "twenty")?.emotion, "verbaasd");
  assert.equal(paid.find((item) => item.lineId === "no")?.value, "Nee, broer… gaan we níééét doen.");
  assert.equal(paid.find((item) => item.lineId === "no")?.subtitle, "Nee, broer… gaan we niet doen.");
  assert.equal(plan.changes.some((item) => item.target === "muziek" && item.value === "ongewijzigd"), true);
  assert.equal(plan.changes.some((item) => item.target === "hakken" && item.value === "ongewijzigd"), true);
  assert.equal(plan.changes.some((item) => item.value === "luider en dichterbij"), false);
  const prepared = performanceRevision(project, CUSTOMER, context);
  assert.ok(prepared);
  assert.equal(prepared.liveApproved, false);
  assert.equal(prepared.lineCount, 3);
  assert.equal(prepared.withinCeiling, true);
  assert.equal(prepared.costUsd <= 0.05, true);
  assert.equal(performanceMaySend({ confirmed: false, lineCount: prepared.lineCount, costUsd: prepared.costUsd, ceilingUsd: prepared.ceilingUsd }), false);
  const sergio = prepared.takes.find((take) => take.speakerId === "sergio");
  const rasta = prepared.takes.find((take) => take.speakerId === "rasta");
  const cheff = prepared.takes.find((take) => take.speakerId === "cheff");
  assert.equal(sergio?.stability, 0.5);
  assert.equal(sergio?.sent.includes("style"), false);
  assert.equal(rasta?.sent.includes("style"), true);
  assert.equal(cheff?.sent.includes("stability"), true);
  assert.equal(pronunciationCause("broer", sergio?.text ?? "").causedBySpelling, false);
  assert.match(prepared.pronunciation, /normaal gespeld/);
});

test("another business uses the same sentence shape without this cast", () => {
  const context = {
    cast: ["Noor"],
    roles: [{ name: "Noor", aliases: ["kok"] }],
    lines: [{ id: "welcome", speaker: "Noor", text: "Welkom.", costUsd: 0 }],
  };
  const plan = interpretRevision("De kok moet zeggen bonjour de taart is klaar.", context);
  const paid = plan?.changes.filter((item) => item.paid) ?? [];
  assert.equal(paid.length, 1);
  assert.equal(paid[0]?.target, "Noor");
  assert.equal(paid.some((item) => item.target === "CHEFF" || item.target === "Sergio"), false);
  const ambiguous = interpretRevision("Die kok moet zeggen hallo.", {
    cast: ["Ada", "Bo"],
    roles: [{ name: "Ada", aliases: ["kok"] }, { name: "Bo", aliases: ["kok"] }],
    lines: [],
  });
  assert.equal(ambiguous?.changes.some((item) => item.paid), false);
});

test("music follows the moments it is given", () => {
  const cues = musicCuesFromMoments([
    { id: "open", at: 0 },
    { id: "approach", at: 4 },
    { id: "stop", at: 20 },
    { id: "return", at: 23 },
    { id: "punchline", at: 40 },
    { id: "resume", at: 41.5 },
    { id: "end", at: 50 },
  ]);
  assert.equal(musicGainAt(cues, 1), 0.34);
  assert.equal(musicGainAt(cues, 21), 0);
  assert.equal(musicGainAt(cues, 24), 0.14);
  assert.equal(musicGainAt(cues, 40.2), 0);
  assert.equal(musicGainAt(cues, 42), 0.18);
  assert.equal(JSON.stringify(cues).includes("14.613"), false);
});

test("lipsync is only billed where a mouth is the subject", () => {
  const recommended = recommendedVisualPlan();
  const efficient = efficientVisualPlan();
  const extended = extendedVisualPlan();
  assert.equal(recommended.motionRequests, 13);
  assert.equal(recommended.motionSeconds, 43);
  assert.equal(recommended.lipsyncBlocks, 9);
  assert.equal(recommended.plates, 4);
  assert.equal(recommended.shots.find((shot) => shot.id === "walk")?.lipsyncBlocks, 0);
  assert.equal(recommended.shots.find((shot) => shot.id === "reveal")?.lipsyncBlocks, 0);
  assert.equal(recommended.shots.find((shot) => shot.id === "group")?.lipsyncBlocks, 0);
  assert.equal(efficient.lipsyncBlocks, 3);
  assert.equal(efficient.plates, 2);
  assert.equal(extended.lipsyncBlocks, 9);
  assert.equal(extended.shots.find((shot) => shot.id === "cheff-listens")?.lipsyncBlocks, 0);
});
