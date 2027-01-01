import assert from "node:assert/strict";
import test from "node:test";
import { classifyChatDirectorIntent } from "./studio-chat-director";
import { detectCharacterStyleConversion } from "./studio-character-style-conversion";
import { isAffiliateSmokeFilmBrief, isAffiliateTransformationOnlyRequest, planAffiliateLiveShots } from "./studio-affiliate-live-plan";
import { applyApprovedAffiliatePlates, selectApprovedAffiliateLooks } from "./studio-affiliate-approved-plates";
import { planLiveShots } from "./studio-live-shot-plan";
import { quoteLiveCustomerProduction } from "./studio-live-customer-quote";
import { visualQcFromAnalysis } from "./studio-live-visual-qc";
import { paidLiveGenerationAllowed } from "./studio-live-paid-gate";
import { runWithPaidActor } from "./studio-paid-actor";
import { isolatedCertificationPaidAllowed } from "./studio-fase576d-isolated-certification";
import { readFileSync } from "node:fs";
import { ISOLATED_CERT_EMAIL } from "./studio-fase576d-isolated-certification";
import {
  characterPortraitConverted,
  findOwnedRealisticVariant,
  latestStyleConversionRequest,
  ownedRealisticVariantReady,
  styleConversionTargets,
  styleVariantPortraitPending,
} from "./studio-character-production-lock";

const FILM_BRIEF = "Maak een nieuwe productieversie van de bestaande affiliatefilm. CHEFF, DESIGNER en RASTA beginnen als originele mascottes, lopen samen naar een mysterieuze transformatieplek, verdwijnen volledig in rook en licht, en komen daarna tegelijk terug als fotorealistische mensen. Geen portaal. Daarna legt Eva het affiliateprogramma uit. Ongeveer 20-25 seconden, 9:16, 1080p. Hergebruik bestaande personages, stemmen en beelden. Nieuwe muziek, sounddesign en eindkaart.";

const library = [
  { id: "cheff", name: "HomeCheff - The Journey - CHEFF" },
  { id: "cheff-real", name: "CHEFF Realistisch" },
  { id: "designer", name: "HomeCheff - The Journey - DESIGNER" },
  { id: "rasta", name: "HomeCheff - The Journey - Rasta Entrepreneur" },
];

function withIntro<T>(fn: () => T): T {
  const previous = process.env.STUDIO_INTRO_PRICING_V567C;
  process.env.STUDIO_INTRO_PRICING_V567C = "on";
  try {
    return fn();
  } finally {
    if (previous == null) delete process.env.STUDIO_INTRO_PRICING_V567C;
    else process.env.STUDIO_INTRO_PRICING_V567C = previous;
  }
}

test("photoreal variant requests stay a style conversion and do not start a film", () => {
  const message = "Maak fotorealistische varianten van DESIGNER en RASTA.";
  assert.equal(classifyChatDirectorIntent(message), "style_conversion");
  assert.equal(detectCharacterStyleConversion(message).requested, true);
  assert.equal(detectCharacterStyleConversion(message).toStyle, "photoreal-human");
});

test("style conversion targets only the named originals and ignores HomeCheff brand text", () => {
  const thread = [
    "Maak hier een spannende film van met CHEFF en DESIGNER.",
    "Maak fotorealistische varianten van DESIGNER en RASTA. Hergebruik CHEFF Realistisch. Toon de nieuwe portretten eerst ter visuele beoordeling. Start nog geen filmproductie.",
  ].join("\n");
  const request = latestStyleConversionRequest(thread);
  const targets = styleConversionTargets(request, [
    { id: "cheff", name: "HomeCheff - The Journey - CHEFF" },
    { id: "cheff-real", name: "CHEFF Realistisch" },
    { id: "designer", name: "HomeCheff - The Journey - DESIGNER" },
    { id: "rasta", name: "HomeCheff - The Journey - Rasta Entrepreneur" },
    { id: "sergio", name: "HomeCheff - The Journey - Sergio" },
  ]);
  assert.deepEqual(targets.map((row) => row.id), ["designer", "rasta"]);
});

test("existing realistic variants are found by parent identity before a new portrait is generated", () => {
  const original = { id: "cmxgs7h62001xkw08ipk56exl", name: "HomeCheff - The Journey - DESIGNER" };
  const recovered = findOwnedRealisticVariant([
    { id: original.id, name: original.name, description: "Warm, elegant, confident, playful, sharp humor." },
    {
      id: "cmy1tq1vz000j2j15l176uehd",
      name: "DESIGNER Realistisch",
      description: "Realistische variant van DESIGNER. Het oorspronkelijke personage blijft staan.",
      visualKeywords: "photorealistic [identity:parent:cmxgs7h62001xkw08ipk56exl]",
    },
  ], original);
  assert.equal(recovered?.id, "cmy1tq1vz000j2j15l176uehd");
  assert.equal(characterPortraitConverted("Realistische variant van DESIGNER. Het oorspronkelijke personage blijft staan."), true);
  assert.equal(ownedRealisticVariantReady(recovered), true);
  const pending = findOwnedRealisticVariant([
    {
      id: "pending-designer",
      name: "DESIGNER Realistisch",
      description: "Stijlvariant van HomeCheff - The Journey - DESIGNER. Het oorspronkelijke personage blijft staan. De portretconversie wacht op betaalde goedkeuring.",
    },
  ], original);
  assert.equal(ownedRealisticVariantReady(pending), false);
  const source = readFileSync(new URL("../app/api/studio/customer-plan/route.ts", import.meta.url), "utf8");
  assert.equal(source.includes("findOwnedRealisticVariant"), true);
  assert.equal(source.includes("Er start geen nieuwe generatie."), true);
});

test("an unpaid copied portrait stays pending until the photoreal conversion finishes", () => {
  assert.equal(characterPortraitConverted("Stijlvariant van HomeCheff - The Journey - DESIGNER. Het oorspronkelijke personage blijft staan. De portretconversie wacht op betaalde goedkeuring."), false);
  assert.equal(characterPortraitConverted("Fotorealistische variant van HomeCheff - The Journey - CHEFF. Het oorspronkelijke personage blijft staan."), true);
  assert.equal(styleVariantPortraitPending({
    variantStorageKey: "studio/owner/wizard-references/characters/designer/main.png",
    originalStorageKey: "studio/owner/wizard-references/characters/designer/main.png",
    variantImageUrl: "/api/studio/characters/variant/media?kind=portrait",
    originalImageUrl: "/api/studio/characters/original/media?kind=portrait",
    description: "Stijlvariant van HomeCheff - The Journey - DESIGNER. Het oorspronkelijke personage blijft staan. De portretconversie wacht op betaalde goedkeuring.",
  }), true);
  assert.equal(styleVariantPortraitPending({
    variantStorageKey: "variant-lock:cheff",
    originalStorageKey: "studio/owner/cheff.png",
    description: "Fotorealistische variant van HomeCheff - The Journey - CHEFF. Het oorspronkelijke personage blijft staan.",
  }), false);
});

test("affiliate smoke brief plans two start-end fragments, dialogue, Eva and smoke sound", () => {
  withIntro(() => {
    assert.equal(isAffiliateSmokeFilmBrief(FILM_BRIEF), true);
    const plan = planLiveShots({ messages: [FILM_BRIEF], characters: library });
    assert.equal(plan.shots.length, 5);
    assert.equal(plan.shots[0]?.id, "affiliate-pre-dialogue");
    assert.equal(plan.shots[1]?.motionMode, "start_end");
    assert.equal(plan.shots[2]?.motionMode, "start_end");
    assert.equal(plan.shots[1]?.continuityGroup, "affiliate-smoke");
    assert.match(plan.shots[1]?.endPrompt ?? "", /fully cover/);
    assert.match(plan.shots[2]?.endPrompt ?? "", /photorealistic/);
    assert.equal(plan.shots[0]?.speechTurns?.[0]?.speech, "Hoe zou het zijn om écht mens te zijn?");
    assert.equal(plan.shots[0]?.speechTurns?.[1]?.speech, "Zullen we het ontdekken?");
    assert.equal(plan.shots[0]?.speechTurns?.[2]?.speech, "Kom, we gaan!");
    assert.equal(plan.shots[3]?.speechTurns?.[0]?.speech, "Wauw! Maar hoe gaan we nu geld verdienen?");
    assert.equal(plan.shots[3]?.speechTurns?.[1]?.speech, "Eva?");
    assert.match(plan.shots[4]?.speech ?? "", /HomeCheff-affiliate/);
    assert.equal(plan.shots[4]?.offScreen, true);
    assert.equal(plan.shots[4]?.localPicture, true);
    assert.equal(plan.sfxCues?.some((cue) => cue.family === "footstep"), true);
    assert.equal(plan.sfxCues?.some((cue) => /Synchronized footsteps/.test(cue.label)), false);
    assert.match(plan.shots[0]?.prompt ?? "", /No portal/);
    assert.match(plan.shots[2]?.endPrompt ?? "", /No portal/);
    assert.match(plan.shots[0]?.prompt ?? "", /mouth closed|mouths closed|Source motion keeps every mouth closed/i);
    const quote = quoteLiveCustomerProduction(plan.shots, { sfx: 1, music: true });
    assert.equal(quote.priced, true);
    assert.equal(quote.totalHc > 0, true);
    assert.equal(quote.lines.some((line) => line.id.startsWith("end-plate-")), true);
    const continued = applyApprovedAffiliatePlates(plan.shots, {
      walkUrl: "https://example.test/walk.png",
      smokeUrl: "https://example.test/smoke.png",
      revealUrl: "https://example.test/reveal.png",
    }).map((shot) => shot.id === "affiliate-smoke-reveal" ? { ...shot, motionUrl: "https://example.test/reveal.mp4" } : shot);
    const continuedQuote = quoteLiveCustomerProduction(continued, { sfx: 0, music: false });
    assert.equal(continuedQuote.totalHc, 372);
    assert.equal(continuedQuote.totalHc <= 519, true);
    const resumedQuote = quoteLiveCustomerProduction(continued.map((shot) => shot.id === "affiliate-pre-dialogue"
      ? { ...shot, plateUrl: "https://example.test/pre.png", speechTurnUrls: ["https://example.test/a.mp3", "https://example.test/b.mp3", "https://example.test/c.mp3"] }
      : shot), { sfx: 0, music: false });
    assert.equal(resumedQuote.lines.some((line) => line.action === "voice_reuse"), true);
    assert.equal(resumedQuote.totalHc, 334);
    const finishedQuote = quoteLiveCustomerProduction(continued.map((shot) => {
      if (shot.id === "affiliate-pre-dialogue") {
        return { ...shot, plateUrl: "https://example.test/pre.png", speechUrl: "https://example.test/pre.wav", speechTurnUrls: ["https://example.test/a.mp3", "https://example.test/b.mp3", "https://example.test/c.mp3"], motionUrl: "https://example.test/pre.mp4", lipsyncUrl: "https://example.test/pre-lip.mp4" };
      }
      if (shot.id === "affiliate-walk-smoke" || shot.id === "affiliate-smoke-reveal") {
        return { ...shot, plateUrl: shot.plateUrl ?? "https://example.test/plate.png", motionUrl: "https://example.test/motion.mp4" };
      }
      if (shot.id === "affiliate-dialogue") {
        return { ...shot, plateUrl: "https://example.test/reveal.png", speechUrl: "https://example.test/post.wav", speechTurnUrls: ["https://example.test/d.mp3", "https://example.test/e.mp3"], motionUrl: "https://example.test/post.mp4", lipsyncUrl: "https://example.test/post-lip.mp4" };
      }
      return { ...shot, plateUrl: "/studio/affiliate-website/start.png", speechUrl: "https://example.test/eva.mp3" };
    }), { sfx: 0, music: false });
    assert.equal(finishedQuote.priced, true);
    assert.equal(finishedQuote.totalHc, 0);
    assert.equal(continuedQuote.lines.some((line) => line.action === "motion_reuse"), true);
    assert.equal(continued.find((shot) => shot.id === "affiliate-walk-smoke")?.plateUrl, undefined);
    const transformationMessage = "Start nu de gezamenlijke rooktransformatie volgens de eerder goedgekeurde regie. Gebruik de goedgekeurde mascotte-startplaat. Na beoordeling gaan we verder met de dialogen en Eva's affiliate-uitleg.";
    assert.equal(isAffiliateTransformationOnlyRequest([FILM_BRIEF, transformationMessage]), true);
    const transformation = planLiveShots({ messages: [FILM_BRIEF, transformationMessage], characters: library });
    assert.equal(transformation.shots.length, 2);
    assert.equal(transformation.shots[0]?.id, "affiliate-walk-smoke");
    assert.equal(transformation.shots[1]?.id, "affiliate-smoke-reveal");
    assert.deepEqual(transformation.shots[0]?.characters, [
      "HomeCheff - The Journey - CHEFF",
      "HomeCheff - The Journey - DESIGNER",
      "HomeCheff - The Journey - Rasta Entrepreneur",
    ]);
    assert.match(transformation.shots[1]?.prompt ?? "", /adult human scale/);
    const rastaFirst = planLiveShots({
      messages: [FILM_BRIEF, transformationMessage],
      characters: [
        { id: "rasta", name: "HomeCheff - The Journey - Rasta Entrepreneur" },
        { id: "designer", name: "HomeCheff - The Journey - DESIGNER" },
        { id: "cheff", name: "HomeCheff - The Journey - CHEFF" },
        { id: "cheff-real", name: "CHEFF Realistisch" },
      ],
    });
    assert.deepEqual(rastaFirst.shots[0]?.characters, [
      "HomeCheff - The Journey - CHEFF",
      "HomeCheff - The Journey - DESIGNER",
      "HomeCheff - The Journey - Rasta Entrepreneur",
    ]);
    assert.equal(transformation.sfxCues?.some((cue) => cue.family === "footstep"), true);
    assert.equal(transformation.sfxCues?.some((cue) => cue.id === "affiliate-walk-footsteps"), false);
    const reused = applyApprovedAffiliatePlates(transformation.shots, {
      walkUrl: "https://example.test/walk.png",
      smokeUrl: "https://example.test/smoke.png",
      revealUrl: "https://example.test/reveal.png",
    });
    const reusedQuote = quoteLiveCustomerProduction(reused, { sfx: 1, music: false });
    assert.equal(reusedQuote.lines.filter((line) => line.action === "image_reuse").length, 4);
    assert.equal(reusedQuote.totalHc <= 207, true);
    const selected = selectApprovedAffiliateLooks([
      { id: "affiliate-plate-walk", name: "Gezamenlijke startplaat mascottes", clothing: "", hair: "", accessories: "", isDefault: false, imageUrl: "https://example.test/old-walk.png", createdAt: "2026-12-28T14:44:00.000Z" },
      { id: "targeted-review-74cbe995", name: "Gezamenlijke startplaat mascottes ter beoordeling cbe995", clothing: "", hair: "", accessories: "", isDefault: false, imageUrl: "https://example.test/walk.png", createdAt: "2026-12-28T16:41:00.000Z" },
      { id: "affiliate-plate-smoke", name: "Volledige rookbedekking", clothing: "", hair: "", accessories: "", isDefault: false, imageUrl: "https://example.test/smoke.png", createdAt: "2026-12-28T15:44:00.000Z" },
      { id: "affiliate-plate-reveal", name: "Gezamenlijke eindplaat fotorealistisch", clothing: "", hair: "", accessories: "", isDefault: false, imageUrl: "https://example.test/old-reveal.png", createdAt: "2026-12-28T15:45:00.000Z" },
      { id: "targeted-review-2f156900", name: "Gezamenlijke eindplaat fotorealistisch ter beoordeling 156900", clothing: "", hair: "", accessories: "", isDefault: false, imageUrl: "https://example.test/reveal.png", createdAt: "2026-12-28T16:23:00.000Z" },
    ]);
    assert.equal(selected.walk?.id, "targeted-review-74cbe995");
    assert.equal(selected.reveal?.id, "targeted-review-2f156900");
    assert.equal(selected.smoke?.id, "affiliate-plate-smoke");
    const older = planLiveShots({
      messages: ["Ik wil een cinematografische affiliatefilm voor HomeCheff waarin CHEFF, RASTA en DESIGNER vanuit hun originele mascottevorm transformeren naar fotorealistische personages en uiteindelijk samenkomen.", "Drie scènes."],
      characters: library,
    });
    assert.equal(older.shots[0]?.id.startsWith("affiliate-"), false);
  });
});

test("a failed live reservation is reserved again and a finished storyboard preview is reused", () => {
  const production = readFileSync(new URL("../server/studio/customer-live-production.ts", import.meta.url), "utf8");
  const montage = readFileSync(new URL("../server/studio/live-montage-job.ts", import.meta.url), "utf8");
  assert.equal(production.includes("state.hcSettled && !deliveredLive"), true);
  assert.equal(production.includes("restoreCompletedStoryboardPreview"), true);
  assert.equal(montage.includes("export async function restoreCompletedStoryboardPreview"), true);
  assert.equal(montage.includes("restoreUploadedSfxCueUrls"), true);
  assert.equal(montage.includes("footstepSampleName"), true);
  assert.equal(montage.includes("alimiter=limit=0.79"), true);
  assert.equal(montage.includes("cue.family === \"footstep\" || cue.family === \"whoosh\") continue"), true);
  assert.equal(montage.includes("whooshSampleName"), true);
  const proposal = readFileSync(new URL("../app/studio/app/proposal/page.tsx", import.meta.url), "utf8");
  assert.equal(proposal.includes("soundProjectId"), true);
  assert.equal(proposal.includes("conceptProjectId || new URLSearchParams(window.location.search).get(\"projectId\")"), true);
  assert.equal(proposal.indexOf("isEventSoundInstruction(next)") < proposal.indexOf("directed.intent === \"other\""), true);
  assert.equal(proposal.includes("isEventSoundInstruction(next) || isMusicVolumeInstruction(next) || isStyleInstruction(next)"), true);
  assert.equal(proposal.includes("isStyleInstruction"), true);
  const studioAppSource = readFileSync(new URL("../app/studio/app/page.tsx", import.meta.url), "utf8");
  assert.equal(studioAppSource.includes("isStyleInstruction(chatText)"), true);
  assert.equal(production.includes("remountLiveMontageForEdit({ userId: input.userId, projectId: input.projectId, versionNote: \"Tekstlaag aangepast\" })"), true);
  assert.equal(production.includes("remountLiveMontageForEdit"), true);
  assert.equal(production.includes("forceNewVersion: true"), true);
  assert.equal(production.includes("Date.now() + 270_000"), true);
  const studioApp = readFileSync(new URL("../app/studio/app/page.tsx", import.meta.url), "utf8");
  assert.equal(studioApp.includes("get(\"edit\")"), true);
  assert.equal(studioApp.includes("soundProjectId"), true);
  assert.equal(montage.includes("P2002"), true);
  assert.equal(montage.includes("sfxCues: uploadedCues"), true);
  assert.equal(montage.includes("${cue.id}-src.${ext}"), true);
  assert.equal(montage.includes("await stageFile(cue.url, localCue)"), true);
  const approval = readFileSync(new URL("../app/api/studio/customer-approval/route.ts", import.meta.url), "utf8");
  const owned = readFileSync(new URL("../server/studio/owned-media.ts", import.meta.url), "utf8");
  assert.equal(approval.includes("owned(\"live-preview\")"), true);
  assert.equal(approval.includes("owned(\"live-sfx\")"), true);
  assert.equal(approval.includes("live.subtitledUrl ?? null"), false);
  assert.equal(owned.includes("live.fullUrl?.trim() || live.masterUrl?.trim() || live.subtitledUrl?.trim()"), true);
  assert.equal(owned.includes("live-previous"), true);
  assert.equal(production.includes("pre-animation-qc"), true);
  assert.equal(production.includes("characters: planned.characters"), true);
  const customerError = readFileSync(new URL("./studio-live-customer-error.ts", import.meta.url), "utf8");
  assert.equal(customerError.includes("blob\\.vercel-storage"), true);
  assert.equal(approval.includes("customerSafeLiveError"), true);
  assert.equal(production.includes("AbortSignal.timeout(270_000)"), true);
  assert.equal(production.includes("waitUntil = Date.now() + 240_000"), true);
  const worker = readFileSync(new URL("../../worker/video-worker.ts", import.meta.url), "utf8");
  assert.equal(worker.includes("failLiveMontage"), true);
  assert.equal(worker.includes("status: \"running\""), true);
  assert.equal(worker.includes("forceNewVersion"), true);
  assert.equal(montage.includes("export async function failLiveMontage"), true);
  const resume = "Hervat de gezamenlijke rooktransformatie. Gebruik de goedgekeurde mascottebeelden. Dialogen en Eva volgen na beoordeling. Akkoord met 191 HC. Geen automatische retries.";
  assert.equal(isAffiliateTransformationOnlyRequest([FILM_BRIEF, resume]), true);
});

test("a joint dialogue plate is not auto-failed by a single-portrait color histogram", () => {
  const group = visualQcFromAnalysis({
    shotId: "affiliate-pre-dialogue",
    expectedHumans: 3,
    ocr: ["HomeCheff", "CHEFF", "DESIGNER"],
    detections: [],
    identityScore: 0.2,
    plateOcr: true,
  });
  assert.equal(group.find((finding) => finding.id === "affiliate-pre-dialogue-identity")?.verdict, "needs_human");
  const single = visualQcFromAnalysis({
    shotId: "portrait",
    expectedHumans: 1,
    ocr: [],
    detections: [{ label: "person", confidence: 0.9, box: { x: 0.1, y: 0.2, width: 0.3, height: 0.6 } }],
    identityScore: 0.2,
    plateOcr: true,
  });
  assert.equal(single.find((finding) => finding.id === "portrait-identity")?.verdict, "fail");
  const production = readFileSync(new URL("../server/studio/customer-live-production.ts", import.meta.url), "utf8");
  assert.equal(production.includes("shot.plateApproved === true) continue"), true);
  assert.equal(production.includes("!blocked && !state.firstApproval"), true);
  assert.equal(production.includes("estimatedUsd: speechUsd, actualUsd: null, result: \"ok\""), true);
  assert.equal(production.includes("UNKNOWN_COST_BLOCKS_PAID_CALL"), true);
  assert.equal(production.includes("assembleLiveDialogue(body)"), true);
  assert.equal(production.includes("if (bins.ffmpegExists)"), true);
  assert.equal(production.includes("state.status === \"failed\""), true);
  assert.equal(production.includes("padSpeechForLipsync"), true);
  assert.equal(production.includes("[live-lipsync]"), true);
  const reachable = readFileSync(new URL("../server/studio/live-local-media.ts", import.meta.url), "utf8");
  assert.equal(reachable.includes("if (isPrivateBlobUrl(url)) return reachablePrivateMedia(url, kind);"), true);
  assert.equal(reachable.includes(".${extension}"), true);
  const dialogue = readFileSync(new URL("../server/studio/live-dialogue-job.ts", import.meta.url), "utf8");
  assert.equal(dialogue.includes("Math.max(1.05, window.duration)"), true);
  const turns = readFileSync(new URL("./studio-live-speech-turns.ts", import.meta.url), "utf8");
  assert.equal(turns.includes("if (shot.localPicture) return Boolean(shot.motionUrl);"), true);
  assert.equal(production.includes("if (!shot.localPicture || shot.motionUrl) continue;"), true);
  assert.equal(production.includes("local-reuse:"), true);
  const montage = readFileSync(new URL("../server/studio/live-montage-job.ts", import.meta.url), "utf8");
  assert.equal(montage.includes("dialogue-turn-gap"), true);
  assert.equal(montage.includes("color=c=0x10261C:s=1080x1920"), true);
  assert.equal(montage.includes("Ontdek het affiliateprogramma."), true);
  assert.equal(montage.includes("action: \"website-clip\""), true);
  assert.equal(montage.includes("assembleLiveDialogue"), true);
  const subtitles = readFileSync(new URL("./studio-live-subtitles.ts", import.meta.url), "utf8");
  assert.equal(subtitles.includes("speechTurnWindows"), true);
  assert.equal(subtitles.includes("turns.length > 1"), true);
});

test("isolated paid certification spends the StudioWallet and leaves central HC untouched", () => {
  const source = readFileSync(new URL("../server/studio-account/studio-credit-authorization.ts", import.meta.url), "utf8");
  const paidBranch = source.indexOf("isolatedCertificationPaidAllowed(input.user.email)");
  const centralGuard = source.indexOf("Central HC adapter is required for this action.");
  assert.equal(paidBranch > 0, true);
  assert.equal(source.includes("meter: \"ISOLATED_CERT_WALLET\""), true);
  const wallet = readFileSync(new URL("../server/studio/isolated-cert-wallet.ts", import.meta.url), "utf8");
  assert.equal(wallet.includes("export const ISOLATED_CERT_WALLET_HC = 659"), true);
  assert.equal(wallet.includes("grantedTotal"), true);
  assert.equal(wallet.includes("ISOLATED_CERT_WALLET_HC - grantedTotal"), true);
  assert.equal(paidBranch < centralGuard, true);
});

test("isolated paid certification opens live generation only for Steve", () => {
  const previous = { ...process.env };
  process.env.STUDIO_ISOLATED_CERT_576D = "1";
  process.env.STUDIO_ISOLATED_CERT_576D_EXPIRES = "2099-01-01T00:00:00.000Z";
  process.env.STUDIO_ISOLATED_CERT_576D_PAID = "1";
  process.env.STUDIO_ISOLATED_CERT_576D_PAID_EXPIRES = "2099-01-01T00:00:00.000Z";
  delete process.env.STUDIO_PAID_PHASE_A;
  delete process.env.STUDIO_PAID_LIVE_MOTION;
  delete process.env.STUDIO_PAID_LIVE_GENERATION;
  try {
    assert.equal(isolatedCertificationPaidAllowed(ISOLATED_CERT_EMAIL), true);
    assert.equal(runWithPaidActor(ISOLATED_CERT_EMAIL, () => paidLiveGenerationAllowed("plate")), true);
    assert.equal(runWithPaidActor(ISOLATED_CERT_EMAIL, () => paidLiveGenerationAllowed("motion")), true);
    assert.equal(runWithPaidActor(ISOLATED_CERT_EMAIL, () => paidLiveGenerationAllowed("lipsync")), true);
    assert.equal(runWithPaidActor("klant@example.com", () => paidLiveGenerationAllowed("plate")), false);
    assert.equal(planAffiliateLiveShots(library).shots[2]?.endCharacters?.includes("CHEFF Realistisch"), true);
  } finally {
    for (const key of ["STUDIO_ISOLATED_CERT_576D", "STUDIO_ISOLATED_CERT_576D_EXPIRES", "STUDIO_ISOLATED_CERT_576D_PAID", "STUDIO_ISOLATED_CERT_576D_PAID_EXPIRES", "STUDIO_PAID_PHASE_A", "STUDIO_PAID_LIVE_MOTION", "STUDIO_PAID_LIVE_GENERATION"]) {
      if (previous[key] == null) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});
