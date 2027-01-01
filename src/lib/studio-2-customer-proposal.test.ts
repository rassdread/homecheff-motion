import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { currentProposalMessages, customerChatDestination, readCustomerIntent, threadText } from "@/lib/studio-2-customer-intent";
import { editIntentFromPrompt } from "@/lib/studio-2-media-edit";
import { planCustomerProduction } from "@/lib/studio-2-customer-plan";
import { CHARACTER_EDIT_PROPOSAL_HC, buildCustomerProposal } from "@/lib/studio-2-customer-proposal";
import { buildDialogueTimeline, placeSpeechWindow } from "@/lib/studio-2-dialogue-timeline";
import { fiveSecondSpeakerQuotes } from "@/lib/studio-2-speaker-cost";
import { productionKnowledgeCounts } from "@/lib/studio-2-production-knowledge";
import { performanceClause, supportingVisuals } from "@/lib/studio-2-customer-direction";
import { activeActionHc, quoteMotionProjectHc } from "@/lib/studio-production-price-catalog";
import { INTRO_PRICING_FLAG } from "@/lib/studio-intro-pricing-catalog";
import { buildChatPriceInsight } from "@/lib/studio-chat-price-insight";
import { planCustomerRun } from "@/lib/studio-2-customer-production";
import { planChatDirectorTurn } from "@/lib/studio-chat-director";
import { planLiveShots } from "@/lib/studio-live-shot-plan";
import { quoteLiveCustomerProduction } from "@/lib/studio-live-customer-quote";
import { musicWishFromMessages, productionMusicPrompt } from "@/lib/studio-music-intent";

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

describe("Phase 5.84 customer planning", () => {
  const perfume = "Maak een luxe reclamevideo van acht seconden voor mijn originele parfum. Gebruik DESIGNER Realistisch met haar bestaande krullen en passende elektronische muziek. In 16:9.";
  const designer = { kind: "character" as const, id: "designer-realistic", name: "DESIGNER Realistisch" };
  const bottle = { kind: "prop" as const, id: "bottle", name: "Originele parfumflacon" };
  it("plans the complete perfume brief and revises only its music, including the quote", () => {
    const first = buildCustomerProposal({ messages: [perfume], references: [designer, bottle], locale: "nl" });
    assert.equal(first.workflow, "new_video");
    assert.equal(first.seconds, 8);
    assert.equal(first.aspect, "16:9");
    assert.deepEqual(first.shots.map(({ seconds }) => seconds), [2, 3, 3]);
    assert.match(first.scenes[0]!, /^0–2s.*flacon/i);
    assert.match(first.summary, /DESIGNER Realistisch.*originele flacon.*bestaande krullen.*elektronische achtergrondmuziek/i);
    assert.equal(first.questions.length, 0);
    const music = first.costs.find(({ action }) => action === "music_generation");
    assert.equal(music?.hc, activeActionHc("music_generation"));
    const motionHc = activeActionHc("motion_render_5s_1080p_turbo");
    assert.equal(first.costs.find(({ action }) => action === "vidu_q3_turbo_1080p_5s")?.hc, motionHc == null ? null : motionHc * 3);
    if (motionHc == null) assert.equal(first.totalKnown, false);
    assert.equal(first.costs.some(({ id }) => /hair|character.edit/.test(id)), false);
    const update = "Toch liever zonder muziek; laat de rest gewoon zoals het was.";
    const messages = currentProposalMessages([perfume, update]);
    assert.deepEqual(messages, [perfume, update]);
    const second = buildCustomerProposal({ messages, references: [designer, bottle], musicSeconds: 30, locale: "nl" });
    assert.deepEqual(second.scenes, first.scenes);
    assert.deepEqual(second.shots, first.shots);
    assert.deepEqual(second.referencesReceived, first.referencesReceived);
    assert.equal(second.aspect, first.aspect);
    assert.equal(second.seconds, 8);
    assert.equal(second.totalHc, first.totalHc - (music?.hc ?? 0));
    assert.deepEqual(second.costs, first.costs.filter(({ id }) => id !== "music" && id !== "timeline"));
    assert.match(second.summary, /zonder muziek/i);
    assert.equal(musicWishFromMessages(messages), "REMOVE_MUSIC");
    assert.equal(musicWishFromMessages([...messages, "Voeg toch weer elektronische muziek toe."]), "GENERATE_NEW_MUSIC");
    assert.match(productionMusicPrompt([perfume]), /refined electronic/);
    const director = planChatDirectorTurn({ message: perfume });
    assert.deepEqual(director.choices, []);
    assert.equal(director.paidGenerationAllowed, false);
    assert.equal(planChatDirectorTurn({ message: update, earlier: [perfume] }).changesMusicOnly, true);
  });

  it("quotes and plans only audio and timeline work for an existing picture edit", () => {
    const message = "Behoud het beeld van deze bestaande video. Voeg Engelse ondertiteling, een nieuwe voice-over en passende muziek toe.";
    const references = [{ kind: "video" as const, id: "private-source" }];
    const proposal = buildCustomerProposal({ messages: [message], references, locale: "nl" });
    assert.deepEqual(customerChatDestination(message, true), { to: "proposal" });
    assert.equal(proposal.workflow, "edit_video");
    assert.equal(proposal.method, "edit_only");
    assert.equal(proposal.language, "en");
    assert.match(proposal.summary, /bestaande video.*Engelse ondertiteling.*nieuwe voice-over.*achtergrondmuziek/);
    assert.deepEqual(proposal.shots, []);
    assert.equal(proposal.dryRun, null);
    assert.deepEqual(proposal.costs.map(({ action, hc }) => [action, hc]), [
      ["motion_reuse", 0], ["voice_generation", activeActionHc("voice_generation")],
      ["music_generation", activeActionHc("music_generation")], ["local_edit", 0],
    ]);
    assert.equal(proposal.questions.some((question) => /Welke bestaande video/.test(question)), false);
    const plan = planCustomerRun({ messages: [message], proposal });
    assert.deepEqual(plan.reused, ["existing-picture"]);
    assert.deepEqual(plan.generations, ["voice_generation", "music_generation"]);
    assert.equal(plan.executable, false);
    assert.equal(plan.providerCalls + plan.hcReserved + plan.hcConsumed, 0);
    assert.equal(buildCustomerProposal({ messages: [message], locale: "nl" }).questions.some((question) => /Welke bestaande video/.test(question)), true);
  });

  it("does not turn soundtrack revisions into spoken or garden shots", () => {
    const messages = [perfume, "Liever zonder achtergrondmuziek."];
    const live = planLiveShots({ messages, characters: [designer, { id: "cartoon", name: "DESIGNER" }] });
    assert.deepEqual(live.shots.map(({ seconds }) => seconds), [2, 3, 3]);
    assert.deepEqual(live.shots.flatMap(({ characters }) => characters), ["DESIGNER Realistisch"]);
    assert.ok(live.shots.every(({ speech, subtitle, lipsync, prompt }) => !speech && !subtitle && !lipsync && !/tuin|garden|reggae/i.test(prompt)));
    assert.equal(musicWishFromMessages(messages), "REMOVE_MUSIC");
  });

  it("uses the same catalog rates as the live planner when the commercial calls for a new bottle design", () => {
    const messages = ["Maak een luxe parfumcommercial van 8 seconden met DESIGNER Realistisch. Ontwerp een originele parfumflacon. Voeg elektronische muziek toe."];
    const proposal = buildCustomerProposal({ messages, references: [designer] });
    const live = planLiveShots({ messages, characters: [designer] });
    const quote = quoteLiveCustomerProduction(live.shots, { music: true });
    assert.equal(proposal.totalKnown, quote.priced);
    if (quote.priced) assert.equal(proposal.totalHc, quote.totalHc);
    assert.equal(proposal.costs.find(({ id }) => id === "presenter-plate")?.hc, activeActionHc("image_edit"));
    assert.equal(proposal.costs.find(({ id }) => id === "scene-plates")?.hc, 2 * (activeActionHc("image_generation") ?? 0));
  });
});

describe("Phase 5.85 generic customer planning", () => {
  const image = { kind: "image" as const, id: "owned-image" };

  it("keeps eight seconds and one continuous shot even with music metadata", () => {
    const messages = ["Animeer deze foto acht seconden. Geen muziek, stem, ondertitels, tekst in beeld of logo."];
    const previous = process.env[INTRO_PRICING_FLAG];
    process.env[INTRO_PRICING_FLAG] = "on";
    try {
      const proposal = buildCustomerProposal({ messages, references: [image], musicSeconds: 30 });
      assert.equal(proposal.deliverable, "video");
      assert.equal(proposal.seconds, 8);
      assert.equal(proposal.singleScene, true);
      assert.deepEqual(proposal.exclusions, ["music", "speech", "subtitles", "onscreen_text", "branding"]);
      assert.deepEqual(proposal.shots.map(({ seconds, lipsync }) => [seconds, lipsync]), [[8, "none"]]);
      assert.equal(proposal.scenes.length, 1);
      assert.equal(proposal.method, "img2video");
      assert.deepEqual(proposal.costs.map(({ action }) => action), ["motion_render_5s_1080p_turbo"]);
      assert.equal(proposal.totalHc, quoteMotionProjectHc({ resolution: "1080p", durationSeconds: 8 }));
      const action = proposal.basicAction;
      assert.equal(action?.kind, "image_to_video");
      if (action?.kind !== "image_to_video") assert.fail("Expected a single-image action");
      assert.equal(action.imageId, image.id);
      assert.equal(action.durationSeconds, 8);
      assert.equal(action.hc, proposal.totalHc);
      assert.match(action.prompt, /identity.*wardrobe[\s\S]*location geometry[\s\S]*no cuts/i);
      assert.match(action.prompt, /do not add: subtitles, onscreen text, branding/i);
      assert.equal(buildChatPriceInsight({ proposal }).imagesNeeded, 0);
      assert.deepEqual(planCustomerRun({ proposal, messages }).generations, ["motion"]);
      assert.equal(proposal.providerCalls + proposal.hcReserved + proposal.hcConsumed, 0);
      assert.equal(proposal.executable, false);
    } finally {
      if (previous == null) delete process.env[INTRO_PRICING_FLAG];
      else process.env[INTRO_PRICING_FLAG] = previous;
    }
  });

  it("offers no paid image action for a missing/ambiguous source, layered request, or unsupported duration", () => {
    const single = "Animate this photo for eight seconds. No voice-over, subtitles, or music.";
    const missing = buildCustomerProposal({ messages: [single] });
    assert.equal(missing.basicAction, null);
    assert.equal(missing.method, "blocked");
    assert.match(missing.questions[0]!, /source image/);
    const multiple = buildCustomerProposal({ messages: [single], references: [image, { ...image, id: "second" }] });
    assert.equal(multiple.basicAction, null);
    assert.equal(multiple.confirmable, false);
    const layered = buildCustomerProposal({ messages: ["Animate this photo for eight seconds with subtitles."], references: [image] });
    assert.equal(layered.basicAction, null);
    assert.equal(layered.confirmable, false);
    const tooLong = buildCustomerProposal({ messages: ["Animate this photo for 20 seconds."], references: [image] });
    assert.equal(tooLong.seconds, 20);
    assert.deepEqual(tooLong.shots.map(({ seconds }) => seconds), [20]);
    assert.equal(tooLong.basicAction, null);
    assert.match(tooLong.questions[0]!, /1 and 16/);
    const many = buildCustomerProposal({ messages: ["Animate this photo in two shots."], references: [image] });
    assert.equal(many.singleScene, false);
    assert.equal(many.basicAction, null);
  });

  it("quotes only audio for music-only work and does not mistake a music video for a track", () => {
    const messages = ["Maak een instrumentale track van dertig seconden voor mijn video, zonder zang of beelden."];
    const proposal = buildCustomerProposal({ messages });
    assert.equal(proposal.deliverable, "music");
    assert.equal(proposal.seconds, 30);
    assert.equal(proposal.aspect, null);
    assert.deepEqual(proposal.shots, []);
    assert.deepEqual(proposal.scenes, []);
    assert.deepEqual(proposal.costs.map(({ action }) => action), ["music_generation"]);
    assert.deepEqual(proposal.basicAction, {
      kind: "music_generation", prompt: messages[0], durationSeconds: 30,
      instrumental: true, hc: activeActionHc("music_generation"),
    });
    assert.deepEqual(planCustomerRun({ proposal, messages }).generations, ["music_generation"]);
    const unpriced = buildCustomerProposal({ messages: ["Compose a 60-second music track."] });
    assert.equal(unpriced.totalKnown, false);
    assert.equal(unpriced.basicAction, null);
    const sourceBased = buildCustomerProposal({ messages, references: [{ kind: "audio", id: "owned-audio" }] });
    assert.equal(sourceBased.basicAction, null);
    assert.equal(sourceBased.confirmable, false);
    const musicVideo = readCustomerIntent("Make a music video, no subtitles.");
    assert.equal(musicVideo.deliverable, "video");
    assert.equal(musicVideo.workflow, "new_video");
    assert.equal(readCustomerIntent("Maak een muziekclip met een logo.").workflow, "new_video");
    assert.equal(readCustomerIntent("Generate a song and create a video.").deliverable, "video");
  });

  it("applies every exclusion in a coordinated list beginning with a singular visual noun", () => {
    for (const excluded of ["beeld", "beelden"]) {
      const request = `Maak 15 seconden instrumentale elektronische muziek. Geen ${excluded}, personages, zang of voice-over.`;
      const intent = readCustomerIntent(request);
      assert.deepEqual(intent.exclusions, ["video", "characters", "speech"]);
      const proposal = buildCustomerProposal({ messages: [request] });
      assert.equal(proposal.seconds, 15);
      assert.deepEqual(proposal.costs.map(({ action }) => action), ["music_generation"]);
      assert.equal(proposal.totalHc, activeActionHc("music_generation"));
    }
  });

  it("uses sport action coverage, distinct from product framing, with continuity and exclusions", () => {
    const sport = buildCustomerProposal({ messages: [
      "Maak een video van twaalf seconden waarin een voetbalster een penalty neemt. Zonder voice-over, logo, ondertiteling en geluidseffecten.",
    ] });
    assert.equal(sport.creativeFocus, "sport");
    assert.equal(sport.direction.shot, "wide");
    assert.equal(sport.direction.movement, "tracking");
    assert.equal(sport.seconds, 12);
    assert.equal(sport.shots.reduce((sum, shot) => sum + shot.seconds, 0), 12);
    assert.match(sport.continuity.join(" "), /same athlete, kit, equipment, venue and screen direction/);
    assert.equal(sport.dryRun, null);
    assert.equal(sport.costs.some(({ action }) => /voice|lipsync|sfx|local_edit/.test(action)), false);
    assert.ok(sport.shots.every(({ speech, lipsync, id }) => speech == null && lipsync === "none" && id.startsWith("sport-")));
    const product = buildCustomerProposal({ messages: ["Create an eight-second product video of these soccer boots. Show the product."], references: [image] });
    assert.equal(product.creativeFocus, "product");
    assert.equal(product.direction.shot, "detail_shot");
    assert.equal(product.shots.every(({ id }) => id.startsWith("product-")), true);
    assert.match(product.continuity.join(" "), /shape, dimensions, materials/);
    assert.doesNotMatch(product.continuity.join(" "), /athlete/);
  });

  it("keeps video duration and scope through soundtrack and exclusion follow-ups", () => {
    const first = "Create a 12-second video with 30 seconds of music.";
    const revised = buildCustomerProposal({ messages: currentProposalMessages([first, "Make it 8 seconds.", "No music, please."]) });
    assert.equal(revised.deliverable, "video");
    assert.equal(revised.seconds, 8);
    assert.equal(revised.parts.includes("music"), false);
    assert.equal(revised.exclusions.includes("music"), true);
    const restored = readCustomerIntent([first, "No music, please.", "Add music again."].join("\n"));
    assert.equal(restored.parts.includes("music"), true);
    assert.equal(restored.exclusions.includes("music"), false);
  });
});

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
    assert.equal(proposal.costs.find((line) => line.action === "vidu_q3_turbo_1080p_5s")?.status, "priced");
    assert.equal(proposal.costs.find((line) => line.action === "vidu_q3_turbo_1080p_5s")?.hc, 82);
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
    assert.equal(plan.totalHc, 82);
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
