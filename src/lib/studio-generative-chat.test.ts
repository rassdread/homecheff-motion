import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DUTCH_COMEDY_LINES,
  ENGLISH_COMEDY_LINES,
  buildComedyProductionQuote,
  prepareGenerativeScenePlan,
  quoteIdFor,
} from "@/lib/studio-generative-chat";
import {
  GENERATIVE_SERVICES,
  buildGenerativeExecutionSteps,
  dispatchApprovedProduction,
} from "@/lib/studio-generative-execution";
import {
  isComedyPreparationPrompt,
  requestsGenerativeProduction,
} from "@/lib/studio-generative-request";
import { buildStudioAiHomeIntentPlan } from "@/lib/studio-ai-home-intent";
import { APPROVED_TTS_MODEL } from "@/lib/studio-approved-character-voices";
import {
  COMEDY_PICTURE_ORDER,
  allowPaidStep,
  assembleComedyMontage,
  buildComedySharedTimeline,
  audibleMusicEndSeconds,
  describeComedyCustomerMontage,
  selectComedyMotionPlates,
} from "@/lib/studio-generative-montage";
import { GENERATIVE_PROVIDER_EXECUTION_OPEN } from "@/lib/studio-generative-execution";

const DUTCH_TEXT = [
  "Kijk brother, alles zelf gekweekt! Helemaal biologisch. Kan dit ook op HomeCheff?",
  "Mon dieu! Rasta, niet dát soort planten!",
  "Maar brother, het heet toch GROWN?",
  "GROWN, mon ami. Niet blowen!",
  "Die tomaten, paprika's en pepers mogen er wél op!",
  "Oké brother… tomaatjes dan!",
];

describe("generative customer chat", () => {
  it("keeps an existing-media request off the generative path", () => {
    const prompt = "Maak van deze beelden een video. Genereer geen nieuwe media.";
    assert.equal(requestsGenerativeProduction(prompt), false);
    const plan = buildStudioAiHomeIntentPlan({ prompt });
    assert.equal(plan.reuseExistingMedia, true);
    assert.equal(plan.generativeProduction, false);
    assert.equal(plan.free, true);
  });

  it("asks the existing planner instead of stopping at a missing scene plan", () => {
    const plan = buildStudioAiHomeIntentPlan({
      prompt: "Maak een nieuwe animatie met motion en lipsync.",
    });
    assert.equal(plan.generativeProduction, true);
    assert.equal(plan.free, false);
    assert.equal(plan.reuseExistingMedia, false);
    assert.equal(plan.recommendedPipeline, "motion");
    assert.equal(plan.billingActionType, null);
    const scenePlan = prepareGenerativeScenePlan("Maak een nieuwe animatie met motion en lipsync.");
    assert.equal(scenePlan.code, "SCENE_PLAN_READY");
    assert.ok(scenePlan.estimatedSceneCount > 0);
    assert.ok(scenePlan.questions.length > 0);
  });

  it("prices the six approved Dutch lines and a separate English proposal", () => {
    const dutch = buildComedyProductionQuote("nl");
    assert.deepEqual(
      dutch.lines.filter((line) => line.action === "voice_generation").map((line) => line.spokenText),
      DUTCH_TEXT
    );
    assert.deepEqual(DUTCH_COMEDY_LINES.map((line) => line.text), DUTCH_TEXT);
    assert.equal(dutch.scriptApproved, true);
    assert.equal(dutch.historicalBudgetAuthorizesSpend, false);
    assert.equal(dutch.historicalBudgetHc, 657);
    assert.equal(dutch.music.catalogMatch, null);
    assert.equal(dutch.music.rejectedSubstitute, "fm_oga_funked_up");
    assert.equal(dutch.music.newGeneration, true);
    assert.equal(dutch.designerStaysSilent, true);
    assert.equal(dutch.lipsync.model, "zf-kbot/sonic");
    assert.equal(dutch.lipsync.historicalQuoteModel, "replicate_sadtalker");
    assert.equal(dutch.lipsync.unit, "per_request");
    assert.equal(dutch.lipsync.reservedUsd, 0.2);
    assert.equal(dutch.lipsync.publishedEstimateUsd, 0.15);
    assert.equal(dutch.lipsync.hc, 100);

    const voices = dutch.lines.filter((line) => line.action === "voice_generation");
    assert.equal(voices.length, 6);
    assert.equal(voices.every((line) => line.hc === 8 && line.requests === 1), true);
    assert.match(voices[0]?.model ?? "", new RegExp(APPROVED_TTS_MODEL));
    const motions = dutch.lines.filter((line) => line.action === "motion_render_5s_720p_turbo" && !line.reuse);
    assert.equal(motions.length, 2);
    assert.equal(motions.every((line) => (line.billedSeconds ?? 0) >= 10 && line.hc === 160), true);
    assert.ok(motions.some((line) => (line.durationSeconds ?? 0) > 5 && (line.durationSeconds ?? 0) < (line.billedSeconds ?? 0)));
    const lipsync = dutch.lines.filter((line) => line.action === "lipsync_talking_avatar");
    assert.equal(lipsync.length, 6);
    assert.equal(lipsync.every((line) => line.hc === 100 && line.providerUsd === 0.2), true);
    assert.equal(dutch.lines.some((line) => line.action === "music_generation" && line.hc === 22), true);
    assert.equal(dutch.lines.some((line) => line.model === "fm_oga_funked_up"), false);
    const expected = dutch.lines.reduce((sum, line) => sum + (line.hc ?? 0), 0);
    assert.equal(dutch.totalHc, expected);
    assert.equal(dutch.totalHc, 990);
    assert.equal(dutch.maxHc, 990);
    assert.notEqual(dutch.totalHc, 536);
    assert.equal(quoteIdFor(dutch.lines), "653920f734ec8c81");
    assert.equal(
      dutch.lines.find((line) => line.sceneId === "cheff-punchline" && line.action === "voice_generation")?.requestText,
      'GROWN, mon ami. <break time="0.3s" /> Niet blowen!'
    );
    assert.equal(GENERATIVE_PROVIDER_EXECUTION_OPEN, false);

    const english = buildComedyProductionQuote("en");
    assert.equal(english.scriptApproved, false);
    assert.equal(english.executable, false);
    assert.deepEqual(english.blocked, ["english_lines_are_proposals"]);
    assert.equal(english.lines.find((line) => line.sceneId === "cheff-punchline" && line.action === "voice_generation")?.spokenText, "GROWN, mon ami. Not BLOWN!");
    assert.equal(english.lines.find((line) => line.sceneId === "cheff-punchline" && line.action === "voice_generation")?.scriptStatus, "stored");
    assert.equal(
      english.lines.filter((line) => line.scriptStatus === "proposal" && line.action === "voice_generation").length,
      5
    );
    assert.deepEqual(ENGLISH_COMEDY_LINES.map((line) => line.scriptStatus), [
      "proposal",
      "proposal",
      "proposal",
      "stored",
      "proposal",
      "proposal",
    ]);
    assert.equal(english.lines.some((line) => line.action === "motion_render_5s_720p_turbo" && !line.reuse), false);
    assert.equal(english.proposalHc, 648);
    assert.equal(english.totalHc, null);

    assert.equal(isComedyPreparationPrompt("Bereid de comedy voor"), true);
    const results = Object.fromEntries(
      dutch.lines
        .filter((line) => !line.reuse && (line.hc ?? 0) > 0)
        .map((line) => [
          line.id,
          line.action === "voice_generation" || line.action === "music_generation"
            ? { audioUrl: `audio://${line.id}`, durationSeconds: line.durationSeconds ?? 2 }
            : { videoUrl: `video://${line.id}`, durationSeconds: line.durationSeconds ?? 2 },
        ])
    );
    const montage = assembleComedyMontage({ lines: dutch.lines, results });
    assert.deepEqual(montage.unusedPricedIds, []);
    assert.deepEqual(
      montage.picture.filter((segment) => segment.role !== "hold").map((segment) => segment.id),
      COMEDY_PICTURE_ORDER.map((shot) => shot.id)
    );
    const described = describeComedyCustomerMontage({
      steps: Object.fromEntries(
        Object.entries(results).map(([id, media]) => [id, { status: "done", ...media }])
      ),
      musicVolume: 0.34,
      endCardSeconds: 2,
      spentHc: 990,
      stillHc: 48,
      version: 1,
    });
    assert.equal(described.totalHc, 1038);
    assert.equal(described.segments.filter((segment) => segment.text).length, 6);
    assert.equal(described.endCardText, "Niet alles wat groeit, mag erop.");
    const loud = new Int16Array(16000);
    loud.fill(2000);
    const tail = new Int16Array(16000 * 2);
    const bed = new Int16Array(loud.length + tail.length);
    bed.set(loud, 0);
    assert.equal(audibleMusicEndSeconds(bed, 16000), 1);
    assert.equal(audibleMusicEndSeconds(loud, 16000), 1);
    assert.equal(montage.picture.at(-1)?.id, "nl-motion-tomato-basket");
    assert.match(montage.concatList, /video:\/\/nl-motion-garden-discovery/);
    assert.match(montage.concatList, /video:\/\/nl-lipsync-cheff-punchline/);
    assert.doesNotMatch(montage.concatList, /audio:\/\//);
    assert.equal(montage.dialogue.length, 6);
    assert.equal(montage.dialogue.every((cue) => cue.audioUrl.startsWith("audio://nl-voice-")), true);
    assert.ok((montage.music?.stopEndSeconds ?? 0) > (montage.music?.stopStartSeconds ?? 0));
    assert.equal(allowPaidStep({ spentHc: 990, stepHc: 8, alreadyRequested: false }).code, "QUOTE_CAP_EXCEEDED");
    assert.equal(allowPaidStep({ spentHc: 982, stepHc: 8, alreadyRequested: true }).code, "ALREADY_REQUESTED");
    const timeline = buildComedySharedTimeline({
      plan: montage,
      spokenByVoiceId: Object.fromEntries(
        dutch.lines
          .filter((line) => line.action === "voice_generation" && line.spokenText)
          .map((line) => [line.id, line.spokenText as string])
      ),
      endCardText: dutch.endCard,
      endCardSeconds: 2,
    });
    const discovery = timeline.dialogue[0];
    const stop = timeline.music.find((cue) => cue.label === "stop");
    const reveal = timeline.dialogue[4];
    assert.ok(discovery && stop && reveal);
    assert.ok(stop.startSeconds >= discovery.startSeconds + discovery.durationSeconds + 0.26);
    assert.ok(reveal.startSeconds >= stop.startSeconds + stop.durationSeconds + 0.26);
    assert.equal(timeline.subtitle.length, 6);
    assert.equal(timeline.endCard[0]?.label, "Niet alles wat groeit, mag erop.");
    assert.equal(selectComedyMotionPlates({ locations: [], props: [] }).garden, null);
    assert.equal(selectComedyMotionPlates({ locations: [], props: [] }).basket, null);
    assert.equal(
      selectComedyMotionPlates({
        locations: [{ name: "Moestuin", category: "garden", referenceImageUrl: "https://garden.example/a.png" }],
        props: [{ name: "Tomaat mand", category: "food", referenceImageUrl: "https://basket.example/b.png" }],
      }).basket,
      "https://basket.example/b.png"
    );
  });

  it("starts stubbed services only after the matching approval and keeps voice ahead of lipsync", async () => {
    const dutch = buildComedyProductionQuote("nl");
    const steps = buildGenerativeExecutionSteps(dutch.lines);
    const quoteId = quoteIdFor(dutch.lines);
    const calls: string[] = [];
    const runners = {
      voice: async (step: { id: string }) => {
        calls.push(`voice:${step.id}`);
        return { audioUrl: `audio://${step.id}`, durationSeconds: 7.2 };
      },
      music: async (step: { id: string }) => {
        calls.push(`music:${step.id}`);
        return { audioUrl: "audio://bed" };
      },
      motion: async (step: { id: string }, voiceSeconds: number | null) => {
        calls.push(`motion:${step.id}:${voiceSeconds}`);
        return { videoUrl: `video://${step.id}` };
      },
      lipsync: async (step: { id: string }, audioUrl: string) => {
        calls.push(`lipsync:${step.id}:${audioUrl}`);
        return { videoUrl: `lipsync://${step.id}` };
      },
      montage: async (step: { id: string }) => {
        calls.push(`finish:${step.id}`);
        return { exportUrl: "export://cut" };
      },
    };

    const held = await dispatchApprovedProduction({
      quoteId,
      approvalId: quoteId,
      execute: false,
      steps,
      runners,
    });
    assert.equal(held.started, false);
    assert.equal(held.status, "AWAITING_FINANCIAL_APPROVAL");
    assert.equal(calls.length, 0);

    const started = await dispatchApprovedProduction({
      quoteId,
      approvalId: quoteId,
      execute: true,
      steps,
      lines: dutch.lines,
      runners,
    });
    assert.equal(started.started, true);
    assert.equal(started.providerCalls > 0, true);
    const discoveryVoice = calls.findIndex((call) => call === "voice:nl-voice-rasta-discovery");
    const discoveryLipsync = calls.findIndex((call) => call.startsWith("lipsync:nl-lipsync-rasta-discovery:"));
    assert.ok(discoveryVoice >= 0 && discoveryLipsync > discoveryVoice);
    assert.ok(calls.some((call) => call === "lipsync:nl-lipsync-rasta-discovery:audio://nl-voice-rasta-discovery"));
    assert.ok(calls.some((call) => call.startsWith("motion:nl-motion-garden-discovery:10")));
    assert.deepEqual(calls.slice(-4), ["finish:timeline", "finish:montage", "finish:export", "finish:editor"]);
    assert.equal(typeof GENERATIVE_SERVICES.voice, "function");
    assert.equal(typeof GENERATIVE_SERVICES.motion, "function");
    assert.equal(typeof GENERATIVE_SERVICES.lipsync, "function");
    assert.equal(typeof GENERATIVE_SERVICES.picture, "function");
    assert.equal(typeof GENERATIVE_SERVICES.montage, "function");
    assert.deepEqual(started.results.timeline?.montage?.unusedPricedIds, []);
    const callsAfterStart = calls.length;
    const reused = await dispatchApprovedProduction({
      quoteId,
      approvalId: quoteId,
      execute: true,
      steps,
      lines: dutch.lines,
      runners,
      completed: started.results,
    });
    assert.equal(reused.providerCalls, 0);
    assert.equal(reused.status, "REUSED");
    assert.equal(calls.length, callsAfterStart);
    const capped = await dispatchApprovedProduction({
      quoteId,
      approvalId: quoteId,
      execute: true,
      steps,
      lines: dutch.lines,
      runners,
      maxHc: 0,
    });
    assert.equal(capped.status, "QUOTE_CAP_EXCEEDED");
    assert.equal(capped.providerCalls, 0);
    assert.equal(calls.length, callsAfterStart);
  });
});
