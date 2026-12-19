import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { customerChatDestination, readCustomerIntent, threadText } from "@/lib/studio-2-customer-intent";
import { editIntentFromPrompt } from "@/lib/studio-2-media-edit";
import { planCustomerProduction } from "@/lib/studio-2-customer-plan";
import { CHARACTER_EDIT_PROPOSAL_HC, buildCustomerProposal } from "@/lib/studio-2-customer-proposal";
import { buildDialogueTimeline, placeSpeechWindow } from "@/lib/studio-2-dialogue-timeline";
import { fiveSecondSpeakerQuotes } from "@/lib/studio-2-speaker-cost";
import { productionKnowledgeCounts } from "@/lib/studio-2-production-knowledge";
import { performanceClause, supportingVisuals } from "@/lib/studio-2-customer-direction";

const PROMPTS = {
  promo: "Maak een grappige promotievideo van mijn bedrijf met mijn eigen personages en mijn eigen stem.",
  character: "Maak van deze acht foto's één professioneel personage dat ik in mijn video's kan gebruiken.",
  dialogue: "Laat deze twee personages een grappig gesprek voeren in een tuin.",
  perfume: "Maak een luxe reclamevideo voor mijn parfum.",
  combine: "Maak van deze vijf bestaande video's één filmpje met muziek, mijn stem en ondertiteling.",
  dish: "Maak een professionele productfoto van dit gerecht.",
  episode: "Maak een nieuwe aflevering met dezelfde personages en dezelfde stemmen als de vorige video.",
  replace: "Vervang alleen de laatste scène en laat de rest van mijn video hetzelfde.",
  walk: "Laat mij samen met deze twee cartoonpersonages door Rotterdam lopen.",
  vertical: "Maak een verticale Instagramvideo van 20 seconden met een grappige intro en mijn eigen logo.",
  englishVersion: "Gebruik precies dezelfde video maar maak een Engelse versie.",
  quieter: "Maak de achtergrondmuziek van deze bestaande video iets zachter.",
  reveal: "Laat mij eerst van achteren zien terwijl ik begin te praten en wissel daarna naar mijn gezicht.",
  company: "Maak een professionele bedrijfsfilm van 60 seconden met een rustige Nederlandse voice-over.",
  cook: "Maak een foto van mij als kok en laat mij daarna uitleggen hoe je dit gerecht bereidt.",
};

describe("customer chat intent", () => {
  it("keeps a promo with a voice as a new video", () => {
    const intent = readCustomerIntent(PROMPTS.promo);
    assert.equal(intent.workflow, "new_video");
    assert.equal(intent.parts.includes("funny"), true);
    assert.equal(intent.parts.includes("characters"), true);
    assert.equal(intent.parts.includes("voice"), true);
    assert.equal(intent.parts.includes("music"), false);
    assert.equal(intent.parts.includes("music_level"), false);
    assert.equal(editIntentFromPrompt(PROMPTS.promo), null);
    assert.deepEqual(customerChatDestination(PROMPTS.promo, false), { to: "proposal" });
  });

  it("reads the other fourteen jobs without collapsing them to a music edit", () => {
    assert.equal(readCustomerIntent(PROMPTS.character).workflow, "new_character");
    assert.equal(readCustomerIntent(PROMPTS.dialogue).workflow, "new_video");
    assert.equal(readCustomerIntent(PROMPTS.dialogue).parts.includes("dialogue"), true);
    assert.equal(readCustomerIntent(PROMPTS.perfume).parts.includes("luxury"), true);
    assert.equal(readCustomerIntent(PROMPTS.perfume).parts.includes("product"), true);
    assert.equal(readCustomerIntent(PROMPTS.combine).workflow, "combine_media");
    assert.equal(readCustomerIntent(PROMPTS.combine).parts.includes("music"), true);
    assert.equal(readCustomerIntent(PROMPTS.combine).parts.includes("subtitles"), true);
    assert.equal(readCustomerIntent(PROMPTS.dish).workflow, "new_image");
    assert.equal(readCustomerIntent(PROMPTS.episode).parts.includes("episode_reuse"), true);
    assert.equal(readCustomerIntent(PROMPTS.replace).workflow, "edit_video");
    assert.equal(readCustomerIntent(PROMPTS.replace).parts.includes("replace_scene"), true);
    assert.equal(readCustomerIntent(PROMPTS.walk).workflow, "new_video");
    assert.equal(readCustomerIntent(PROMPTS.walk).parts.includes("walk"), true);
    assert.equal(readCustomerIntent(PROMPTS.walk).parts.includes("cartoon"), true);
    assert.equal(readCustomerIntent(PROMPTS.vertical).aspect, "9:16");
    assert.equal(readCustomerIntent(PROMPTS.vertical).seconds, 20);
    assert.equal(readCustomerIntent(PROMPTS.vertical).parts.includes("logo"), true);
    assert.equal(customerChatDestination(PROMPTS.vertical, false).to, "proposal");
    assert.equal(readCustomerIntent(PROMPTS.englishVersion).workflow, "language_version");
    assert.equal(readCustomerIntent(PROMPTS.quieter).workflow, "edit_video");
    assert.deepEqual(customerChatDestination(PROMPTS.quieter, false), { to: "ask_media" });
    assert.deepEqual(customerChatDestination(PROMPTS.quieter, true), { to: "editor", focus: "music" });
    assert.equal(readCustomerIntent(PROMPTS.reveal).parts.includes("reveal"), true);
    assert.equal(readCustomerIntent(PROMPTS.company).seconds, 60);
    assert.equal(readCustomerIntent(PROMPTS.company).parts.includes("voice_over"), true);
    assert.equal(readCustomerIntent(PROMPTS.company).language, "nl");
    assert.equal(readCustomerIntent(PROMPTS.cook).workflow, "new_video");
    assert.equal(readCustomerIntent(PROMPTS.cook).parts.includes("image_then_speak"), true);
  });

  it("reads English paraphrases the same way", () => {
    const promo = readCustomerIntent("Make a funny promo of my business with my own characters and my own voice.");
    assert.equal(promo.workflow, "new_video");
    assert.equal(promo.locale, "en");
    assert.equal(promo.parts.includes("voice"), true);
    assert.equal(promo.parts.includes("music"), false);
    const quieter = readCustomerIntent("Make the background music on this existing video a bit quieter.");
    assert.equal(quieter.workflow, "edit_video");
    const talk = readCustomerIntent("Have these two characters hold a funny conversation in a garden.");
    assert.equal(talk.workflow, "new_video");
    assert.equal(talk.parts.includes("dialogue"), true);
    const english = buildCustomerProposal({
      messages: ["Make a funny promo of my business with my own characters and my own voice."],
    });
    assert.equal(english.shots.some((shot) => shot.title === "One speaking face"), true);
    assert.equal(english.shots.some((shot) => shot.gaze.includes("One mouth")), true);
  });

  it("keeps earlier choices when the customer changes one thing", () => {
    const next = buildCustomerProposal({
      messages: [PROMPTS.promo, "Maak het iets grappiger.", "Laat de muziek iets zachter."],
      references: [{ kind: "character", id: "cheff", name: "CHEFF" }],
    });
    assert.equal(next.workflow, "new_video");
    assert.equal(next.requestText.includes(PROMPTS.promo), true);
    assert.equal(next.parts.includes("characters"), true);
    assert.equal(next.parts.includes("voice"), true);
    assert.equal(next.parts.includes("funny"), true);
    assert.equal(next.parts.includes("music_level"), true);
    assert.equal(next.referencesReceived[0]?.id, "cheff");
    assert.equal(next.questions.some((question) => question.includes("personages")), false);
    assert.equal(next.questions.some((question) => question.includes("stem")), true);
  });

  it("keeps the video when a later message changes one scene, the intro or the voice", () => {
    const thread = [
      PROMPTS.promo,
      "Laat hem eerst dansen voordat de ander binnenkomt.",
      "Maak de intro korter.",
      "Laat mij al praten terwijl je mijn achterkant ziet.",
      "Laat daarna mijn gezicht zien.",
      "Gebruik mijn eigen gekloonde stem.",
      "Laat mij aan het einde een knipoog geven.",
      "Zet ons alle drie samen in het laatste shot.",
      "Gebruik dezelfde personages in mijn volgende video.",
      "Verander alleen scène drie.",
    ];
    const intent = readCustomerIntent(threadText(thread));
    assert.equal(intent.workflow, "new_video");
    assert.equal(intent.parts.includes("characters"), true);
    assert.equal(intent.parts.includes("voice"), true);
    assert.equal(intent.parts.includes("dance"), true);
    assert.equal(intent.parts.includes("shorter_intro"), true);
    assert.equal(intent.parts.includes("reveal"), true);
    assert.equal(intent.parts.includes("voice_clone"), true);
    assert.equal(intent.parts.includes("wink"), true);
    assert.equal(intent.parts.includes("group_end"), true);
    assert.equal(intent.parts.includes("episode_reuse"), true);
    assert.equal(intent.parts.includes("replace_scene"), true);
    assert.equal(intent.sceneNumber, 3);
    const proposal = buildCustomerProposal({ messages: thread });
    assert.equal(proposal.workflow, "new_video");
    assert.equal(proposal.dryRun?.motion.model, "viduq3-turbo");
    assert.equal(proposal.shots.some((shot) => shot.lipsync === "one-face"), true);
    assert.equal(proposal.shots.some((shot) => shot.lipsync === "offscreen"), true);
  });
});

describe("customer production proposal", () => {
  it("plans the promo without booking an image edit as generation or calling a provider", () => {
    const proposal = buildCustomerProposal({ messages: [PROMPTS.promo] });
    assert.equal(proposal.executable, false);
    assert.equal(proposal.providerCalls, 0);
    assert.equal(proposal.hcReserved, 0);
    assert.equal(proposal.hcConsumed, 0);
    assert.equal(proposal.imageEditBookedAsGeneration, false);
    assert.equal(proposal.costs.some((line) => line.action === "image_generation"), false);
    assert.equal(proposal.costs.find((line) => line.action === "image_edit")?.hc, null);
    assert.equal(proposal.costs.find((line) => line.action === "vidu_q3_turbo_1080p_5s")?.status, "unpriced");
    assert.ok((proposal.costs.find((line) => line.action === "vidu_q3_turbo_1080p_5s")?.proposalHc ?? 0) > 0);
    assert.equal(proposal.costs.some((line) => line.action === "motion_render_5s_720p_turbo"), false);
    assert.equal(proposal.totalKnown, false);
    assert.equal(proposal.dryRun?.motion.model, "viduq3-turbo");
    assert.equal(proposal.dryRun?.motion.resolution, "1080p");
    assert.equal(proposal.dryRun?.motion.audio, false);
    assert.equal(proposal.dryRun?.lipsync.faces, 1);
    assert.equal(proposal.dryRun?.sent, false);
    assert.equal(proposal.dryRun?.fallbackModel, null);
    assert.equal(proposal.techniques.includes("sync3-still-stylized"), false);
    assert.equal(proposal.direction.experience, "VIDEO_INTENT");
    assert.equal(proposal.direction.providerCalled, false);
    assert.equal(proposal.direction.modules.includes("creative.objective"), true);
    assert.equal(proposal.direction.directorPrompt.length > 0, true);
    assert.equal(proposal.techniques.includes("multi-face-lipsync"), false);
  });

  it("keeps a supplied location in the motion request and does not send it", () => {
    const proposal = buildCustomerProposal({
      messages: [PROMPTS.dialogue],
      references: [
        { kind: "character", id: "customer-person" },
        { kind: "location", id: "customer-place" },
      ],
    });
    assert.equal(proposal.providerCalls, 0);
    assert.equal(proposal.dryRun?.sent, false);
    assert.deepEqual(proposal.dryRun?.motion.images, ["customer-person"]);
    assert.equal(proposal.dryRun?.motion.images.includes("customer-place"), false);
    assert.match(proposal.dryRun?.motion.prompt ?? "", /only place/);
    assert.match(proposal.dryRun?.motion.prompt ?? "", /Do not slim/);
  });

  it("prices a character edit as unpriced and keeps 40 HC out of the total", () => {
    const proposal = buildCustomerProposal({ messages: [PROMPTS.character] });
    const edit = proposal.costs.find((line) => line.action === "image_edit");
    assert.equal(edit?.status, "unpriced");
    assert.equal(edit?.hc, null);
    assert.equal(edit?.proposalHc, CHARACTER_EDIT_PROPOSAL_HC);
    assert.equal(proposal.totalHc, 0);
    assert.equal(proposal.costs.some((line) => line.action === "image_generation"), false);
  });

  it("directs a dialogue with separate close-ups", () => {
    const proposal = buildCustomerProposal({ messages: [PROMPTS.dialogue] });
    assert.equal(proposal.scenes.some((scene) => scene.includes("close-up")), true);
    assert.equal(proposal.techniques.includes("one-face-lipsync"), true);
    assert.equal(proposal.techniques.includes("multi-face-lipsync"), false);
    assert.equal(proposal.rejectedAvoided.includes("sync3-still-stylized"), true);
    assert.equal(proposal.executable, false);
  });

  it("edits a product photo and does not start a video", () => {
    const proposal = buildCustomerProposal({ messages: [PROMPTS.dish] });
    assert.equal(proposal.workflow, "new_image");
    assert.equal(proposal.method, "edit_only");
    assert.equal(proposal.costs.some((line) => line.action === "image_generation"), false);
    assert.equal(proposal.costs.some((line) => line.action === "motion_render_5s_720p_turbo"), false);
  });

  it("reuses the picture for a language version and a music-only change", () => {
    const language = buildCustomerProposal({ messages: [PROMPTS.englishVersion] });
    assert.equal(language.workflow, "language_version");
    assert.equal(language.costs.some((line) => line.action === "motion_render_5s_720p_turbo"), false);
    assert.equal(language.questions.length > 0, true);
    const quieter = buildCustomerProposal({ messages: [PROMPTS.quieter] });
    assert.equal(quieter.workflow, "edit_video");
    assert.equal(quieter.totalHc, 0);
    assert.equal(quieter.summary.includes("achtergrondmuziek"), true);
  });

  it("passes the original sentence into the existing planner without the preset quote", () => {
    const plan = planCustomerProduction({
      source: "request",
      presetId: "red_carpet_moment",
      requestText: PROMPTS.promo,
      characterIds: ["cheff"],
    });
    assert.equal(plan.totalHc, 0);
    assert.equal(plan.operations.some((row) => row.action === "motion_render_5s_720p_turbo"), false);
    assert.equal(plan.operations.some((row) => row.action === "image"), false);
    assert.equal(plan.operations.some((row) => row.action === "image_generation"), false);
    assert.equal(plan.trace.some((row) => row.destination === "image_preparation"), true);
    assert.equal(threadText([PROMPTS.promo, "Maak het iets grappiger."]).includes(PROMPTS.promo), true);
  });

  it("counts connected production rules without selecting a rejected technique", () => {
    const counts = productionKnowledgeCounts();
    assert.equal(counts.found >= counts.connected, true);
    assert.equal(counts.connected >= 20, true);
    const walk = buildCustomerProposal({ messages: [PROMPTS.walk] });
    assert.equal(walk.existingInterpreter?.includes("Er wordt niets gegenereerd"), true);
    assert.equal(walk.techniques.includes("walk-needs-two-frames"), true);
    assert.equal(walk.techniques.includes("sonic-instead-of-motion"), false);
  });

  it("directs two talking characters and keeps a shorter lipsync inside the plate", () => {
    const proposal = buildCustomerProposal({
      messages: ["Maak een grappige promotievideo waarin twee van mijn personages samen in een tuin staan en met elkaar praten. Laat mij aan het einde binnenkomen en reageren met mijn eigen stem."],
    });
    assert.equal(proposal.production.choice, "cinematic_dialogue");
    assert.equal(proposal.shots.some((shot) => shot.id === "enter"), true);
    assert.equal(proposal.shots.filter((shot) => shot.lipsync === "one-face").length >= 2, true);
    assert.equal(proposal.totalKnown, false);
    const together = buildCustomerProposal({
      messages: ["Laat deze twee personages een gesprek voeren.", "Laat ze samen in beeld blijven."],
    });
    assert.equal(together.production.choice, "multi_character_compositing");
    assert.equal(together.production.experimental, true);
    const window = placeSpeechWindow(5, 2.4, 1);
    assert.equal(window.replacesPlate, false);
    assert.equal(window.end, 3.4);
    const turns = buildDialogueTimeline({
      plateSeconds: 5,
      turns: [
        { characterId: "cheff", text: "GROWN, mon ami. Niet blowen!" },
        { characterId: "rasta", text: "Broer kan jij niks doen?" },
      ],
    });
    assert.equal(turns[0]?.end <= 5, true);
    assert.equal(turns[1]?.start >= turns[0]?.end, true);
    const quotes = fiveSecondSpeakerQuotes();
    assert.equal(quotes[0]?.credits, 85);
    assert.equal(quotes[1]?.credits, 170);
    assert.equal(quotes[2]?.credits, 105);
    assert.equal(quotes[3]?.credits, 125);
    assert.equal(quotes.every((quote) => quote.customerHc === null), true);
  });
});

describe("customer action and product direction", () => {
  it("asks for a real dance and keeps a group dance on the existing plate plan", () => {
    const intent = readCustomerIntent("Laat iedereen op het einde samen dansen.");
    assert.equal(intent.parts.includes("dance"), true);
    assert.equal(intent.parts.includes("group_end"), true);
    const clause = performanceClause("Laat ze enthousiaster dansen op de maat van de muziek.");
    assert.match(clause, /not a dance/);
    assert.match(clause, /does not take the full dance/);
    assert.match(clause, /musical beat/);
    const proposal = buildCustomerProposal({ messages: ["Laat iedereen op het einde samen dansen."] });
    assert.equal(proposal.providerCalls, 0);
    assert.equal(proposal.shots.some((shot) => shot.id === "dance-open"), true);
    assert.equal(proposal.shots.find((shot) => shot.id === "group")?.title.includes("dans"), true);
    assert.equal(proposal.checks.find((check) => check.id === "requested-action")?.automatic, false);
    assert.equal(proposal.checks.find((check) => check.id === "requested-action")?.passed, null);
  });

  it("treats a music-level remark as an edit and holds a rejected subject", () => {
    const louder = readCustomerIntent("Maak de achtergrondmuziek iets harder.");
    assert.equal(louder.workflow, "edit_video");
    assert.equal(louder.parts.includes("music_level"), true);
    const pause = readCustomerIntent("Laat de muziek even stoppen bij de grap.");
    assert.equal(pause.workflow, "edit_video");
    assert.equal(pause.parts.includes("music_level"), true);
    const beats = supportingVisuals([
      "Niet dát soort planten!",
      "Die tomaten, paprika's en pepers mogen er wél op!",
      "Oké, tomaatjes dan!",
    ]);
    assert.equal(beats.find((beat) => beat.subject === "plant")?.hold, true);
    assert.equal(beats.find((beat) => beat.subject === "tomat")?.hold, false);
    assert.match(beats.find((beat) => beat.subject === "tomat")?.line ?? "", /wél/);
    const speech = buildCustomerProposal({ messages: ["Laat deze twee personages een gesprek voeren."] });
    assert.equal(speech.checks.find((check) => check.id === "visible-speech")?.passed, true);
  });
});
