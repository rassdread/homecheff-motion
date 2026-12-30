import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { canonicalCharacterName, inheritCharacterLocks, inheritLocksFromNamedOriginals, productionLockPromptForCharacters, providerReferenceSupport, variantRecordName } from "./studio-character-production-lock";
import { characterMotionInstruction } from "./studio-2-character-motion";
import { buildSceneImageGenerationPrompt } from "./studio-scene-image-prompt";
import { buildScenePrompt } from "./studio-prompt-builder";
import { canClaimJob, liveProductionClaimData, STALE_LOCK_MS } from "./studio-live-queue";
import { clothingProfileFor, selectOutfit } from "./studio-live-clothing";
import { wardrobeFor } from "./studio-digital-wardrobe";
import { planLiveShots } from "./studio-live-shot-plan";
import { characterGenerationReferences } from "./studio-character-generation-refs";
import { brandSpellingFinding, normalizeHomeCheffSpelling, pronunciationNeedsHuman } from "./studio-brand-spelling";
import { certify573bRegression, assembleRealMediaQc, silentMouthFindings } from "./studio-real-media-qc";
import { planCinematicTransformation } from "./studio-cinematic-transformation-plan";
import { applyFinalApproval } from "./studio-live-approval";
import { customerApprovalBlockedByQc } from "./studio-production-status";
import { planLiveSubtitleCues } from "./studio-live-subtitles";

const fixtureRoot = path.join(process.cwd(), ".local-media", "certification-573b", "deliverables");

test("realistic variants reuse the original wardrobe and identity lock", () => {
  assert.equal(canonicalCharacterName("CHEFF Realistisch"), "CHEFF");
  assert.equal(clothingProfileFor("CHEFF Realistisch")?.characterName, "CHEFF");
  assert.equal(wardrobeFor("Rasta Realistisch")?.identity.characterName, "Rasta");
  const outfit = selectOutfit("CHEFF Realistisch", { customerInstruction: "tuin commercial", previousOutfitId: "cheff-work" });
  assert.equal(outfit?.outfitId, "cheff-work");
  const inherited = inheritCharacterLocks(
    { id: "cheff", name: "CHEFF", defaultClothing: "Witte koksmuts", voiceLock: true, voiceProfile: "victor-recorded-line" },
    { id: "variant", name: "CHEFF Realistisch", defaultClothing: "", voiceLock: false, voiceProfile: "victor-recorded-line" },
  );
  assert.equal(inherited.defaultClothing, "Witte koksmuts");
  assert.equal(inherited.voiceLock, true);
});

test("animated and realistic variants inherit the original lock", () => {
  const inherited = inheritLocksFromNamedOriginals([
    { id: "cheff", name: "CHEFF", defaultClothing: "Witte koksmuts", defaultAccessories: "schort", voiceLock: true, voiceProfile: "victor-recorded-line" },
    { id: "real", name: "CHEFF Realistisch", defaultClothing: "", voiceLock: false, voiceProfile: "victor-recorded-line" },
    { id: "anim", name: "CHEFF Animatie", defaultClothing: "", voiceLock: false, voiceProfile: "" },
  ]);
  assert.equal(inherited[1]?.defaultClothing, "Witte koksmuts");
  assert.equal(inherited[2]?.defaultAccessories, "schort");
  assert.equal(inherited[2]?.voiceLock, true);
  assert.equal(variantRecordName("CHEFF", "photoreal-human"), "CHEFF Realistisch");
});

test("every production prompt route receives the same character lock", () => {
  const lock = productionLockPromptForCharacters([{ id: "cheff", name: "CHEFF Realistisch", defaultClothing: "Witte koksmuts", referenceImageUrl: "/api/studio/library/media/cmy1tp5d100072jn6ezh1sg91" }], "tuin commercial");
  assert.match(lock, /koksmuts|chef hat|Keep the same outfit|Witte koksmuts/i);
  const motion = characterMotionInstruction({
    characters: [{ id: "cheff", name: "CHEFF Realistisch", referenceImageUrl: "/api/studio/library/media/cmy1tp5d100072jn6ezh1sg91", defaultClothing: "Witte koksmuts" }],
    requestText: "tuin commercial",
  });
  assert.match(motion, /Keep the same face, body, hair, clothing and accessories|Witte koksmuts|chef hat/i);
  const scene = {
    sceneId: "s1",
    order: 0,
    title: "Tuin",
    description: "CHEFF toont groenten",
    location: null,
    characters: [{ id: "cheff", name: "CHEFF Realistisch", role: "human", description: "", personality: "", referenceImageUrl: "/api/studio/library/media/cmy1tp5d100072jn6ezh1sg91" }],
    props: [],
    action: "presenteren",
    emotion: "rustig",
    camera: "medium_shot",
    transitionToNext: "",
    durationSeconds: 5,
  };
  const prompt = buildSceneImageGenerationPrompt(scene, buildScenePrompt(scene, "commercial"), {
    memoryBundle: {
      characters: [{
        id: "cheff",
        name: "CHEFF Realistisch",
        role: "human",
        appearanceMemory: "zelfde gezicht",
        personalityMemory: "",
        continuityNotes: "",
        defaultClothing: "Witte koksmuts",
        defaultAccessories: "schort",
        visualKeywords: "",
        referenceImageUrl: "/api/studio/library/media/cmy1tp5d100072jn6ezh1sg91",
        primaryReferenceImageId: null,
        referenceNotes: "",
        identityStrength: "strong",
        continuityStrength: "strong",
        worldProfileId: null,
        worldProfileName: null,
      }],
      location: null,
      props: [],
      world: null,
      continuityStrength: "strong",
    },
  });
  assert.match(prompt, /Witte koksmuts|chef hat|Keep the same outfit/i);
});

test("stale live jobs can be reclaimed after a restart window", () => {
  assert.equal(STALE_LOCK_MS, 90_000);
  const queue = readFileSync(new URL("../server/studio/live-production-queue.ts", import.meta.url), "utf8");
  assert.match(queue, /setInterval/);
  assert.match(queue, /data: liveProductionClaimData\(job\.attempt\)/);
  assert.match(queue, /updatedAt: new Date\(\)/);
  assert.match(queue, /clearInterval\(heartbeat\)/);

  const now = new Date("2026-01-01T00:02:00.000Z");
  assert.equal(canClaimJob({
    job: { id: "job", ownerId: "owner", projectId: "project", phase: "preproduction", idempotencyKey: "job",
      attempt: 1, status: "running", lockedAt: "2026-01-01T00:00:29.000Z" },
    runningCount: 0,
    limit: 1,
    now,
  }), true);
  assert.deepEqual(liveProductionClaimData(1, now), { status: "generating", startedAt: now, attempt: 2 });
});

test("a photoreal commercial keeps one outfit and does not ask the model to draw the logo", () => {
  const plan = planLiveShots({
    messages: ["Maak een fotorealistische commercial van 15 seconden voor HomeCheff. CHEFF Realistisch presenteert verse groenten uit eigen tuin in drie samenhangende scènes. Nederlandse stem, lipsync, ondertiteling en een verzorgde eindkaart met het HomeCheff-logo. Verticaal 9:16."],
    characters: [{ id: "cheff-real", name: "CHEFF Realistisch" }],
  });
  assert.equal(plan.shots.length, 3);
  assert.match(plan.shots[0]?.prompt ?? "", /chef hat|koksmuts|Keep the same outfit/i);
  assert.match(plan.shots[1]?.prompt ?? "", /Keep the same outfit|Eerder gekozen kleding|chef hat/i);
  assert.match(plan.shots[2]?.prompt ?? "", /Do not draw a logo|Teken geen logo|grafische laag/);
  assert.match(plan.shots[2]?.prompt ?? "", /mouth fully closed/);
  assert.equal(plan.shots[1]?.speech, "HomeCheff brengt het naar jouw keuken.");
});

test("library and local portrait URLs stay usable as identity references", () => {
  const refs = characterGenerationReferences({
    characters: [{ id: "variant", name: "CHEFF Realistisch", referenceImageUrl: "/api/studio/library/media/cmy1tp5d100072jn6ezh1sg91", referenceNotes: "" }],
  });
  assert.equal(refs[0]?.url, "/api/studio/library/media/cmy1tp5d100072jn6ezh1sg91");
});

test("Vidu motion does not claim unsupported identity references", () => {
  const motion = providerReferenceSupport().find((item) => item.provider === "vidu-img2video");
  assert.equal(motion?.receivesReferenceImages, false);
  assert.match(motion?.note ?? "", /one start image/);
});

test("brand spelling follows HomeCheff, not Whisper", () => {
  assert.equal(normalizeHomeCheffSpelling("HomeChef brengt het"), "HomeCheff brengt het");
  assert.equal(brandSpellingFinding("HomeChe").verdict, "fail");
  assert.equal(pronunciationNeedsHuman({ script: "HomeCheff", transcript: "HomeChef" }).verdict, "needs_human");
  const cues = planLiveSubtitleCues([{ id: "s2", seconds: 5, speaker: "CHEFF", speech: "HomeChef brengt het naar jouw keuken.", subtitle: "HomeChef brengt het naar jouw keuken.", speechSeconds: 2 }]);
  assert.match(cues[0]?.text ?? "", /HomeCheff/);
});

test("silent mouth QC stays unmeasured without pixels and fails on proven open mouth", () => {
  assert.equal(silentMouthFindings({ silent: true })[0]?.kind, "unmeasured");
  assert.equal(silentMouthFindings({ silent: true, mouthOpenAsIfSpeaking: true })[0]?.kind, "proven_fail");
  const report = assembleRealMediaQc(silentMouthFindings({ silent: true }));
  assert.equal(report.automaticPass, false);
});

test("573B versions 2 and 4 remain regression fixtures with proven fails", () => {
  const srtPath = path.join(fixtureRoot, "srt.srt");
  const srt = existsSync(srtPath) ? readFileSync(srtPath, "utf8") : "HomeCheff brengt het naar jouw keuken.\nDit komt vers uit eigen tuin.";
  const v2 = certify573bRegression({
    version: 2,
    ocrByScene: { "scene-3": ["HomeCheff"] },
    silentMouthOpen: true,
    officialOverlayPresent: false,
    srt,
    width: 1080,
    height: 1920,
    durationSeconds: 15.1,
    audioMeanDb: -23.8,
    transcript: "HomeChef brengt het naar jouw keuken.",
  });
  const v4 = certify573bRegression({
    version: 4,
    ocrByScene: { "scene-3": ["HomeChe"] },
    silentMouthOpen: false,
    officialOverlayPresent: false,
    srt,
    width: 1080,
    height: 1920,
    durationSeconds: 15.1,
    audioMeanDb: -23.8,
    transcript: "HomeChef brengt het naar jouw keuken.",
  });
  assert.equal(v2.automaticPass, false);
  assert.equal(v4.automaticPass, false);
  assert.equal(v2.findings.some((finding) => finding.id === "hat-drift" && finding.kind === "proven_fail"), true);
  assert.equal(v2.findings.some((finding) => finding.id === "silent-mouth" && finding.kind === "proven_fail"), true);
  assert.equal(v4.findings.some((finding) => finding.id === "logo-cropped" && finding.kind === "proven_fail"), true);
  if (existsSync(path.join(fixtureRoot, "full.mp4"))) assert.equal(existsSync(path.join(fixtureRoot, "full-v4.mp4")), true);
});

test("final customer approval is a look-check and does not invent an automatic QC pass", () => {
  assert.equal(customerApprovalBlockedByQc({ internalQcPassed: false, qcNeedsReview: true }), true);
  const approved = applyFinalApproval({
    status: "awaiting_final_approval",
    quoteHash: "q",
    firstApproval: { approvedAt: "2026-12-24T17:54:00.000Z", version: 1, quoteHash: "q" },
    internalQcPassed: false,
    qcNeedsReview: true,
  }, 4);
  assert.equal(approved.status, "completed");
});

test("cinematic transformation stays planned and unpaid", () => {
  const plan = planCinematicTransformation(["animation-to-photoreal", "website-transition", "mystery"]);
  assert.equal(plan.affiliateCommercialProduced, false);
  assert.equal(plan.paidGenerationStarted, false);
  assert.equal(plan.shots.every((shot) => shot.characterLockRequired), true);
});
