import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  accessoryContinuity,
  classifyProductSource,
  dialogueGainDb,
  emotionAlignment,
  lipsyncLineVerdict,
  makerCreditWindow,
  matchDialogueGains,
  musicGainAt,
  placeTextAvoiding,
  planPublishFinish,
  protectProductBox,
  speakerBalanceSpread,
  targetedRepair,
  verticalSafeAreas,
  wrapSubtitle,
} from "./studio-2-publish-finish";

const BAKERY = {
  width: 1080,
  height: 1920,
  duration: 28,
  stems: [
    { id: "baker-hello", speakerId: "baker", lufs: -28.4, truePeakDb: -12.1, noiseFloorDb: -62 },
    { id: "guest-ask", speakerId: "guest", lufs: -18.6, truePeakDb: -2.4, noiseFloorDb: -70 },
  ],
  speech: [
    { id: "baker-hello", speakerId: "baker", start: 1.2, end: 3.4 },
    { id: "guest-ask", speakerId: "guest", start: 3.8, end: 5.1 },
  ],
  productPhotos: [
    { start: 12.0, end: 14.1 },
    { start: 14.1, end: 16.3 },
  ],
  reconstructedProductShots: [{ start: 10.4, end: 12.0 }],
  productBox: { x: 180, y: 90, width: 720, height: 1280 },
  faceBoxes: [{ x: 240, y: 220, width: 600, height: 640 }],
  actionBoxes: [{ x: 300, y: 980, width: 480, height: 280 }],
  makerLines: ["Handgemaakt door de bakker", "Ambacht · voorbeeldstad"],
  comedySilence: [{ start: 11.4, end: 12.0 }],
  lipsync: [
    { id: "baker-hello", deviationMs: 28, measured: true },
    { id: "guest-ask", deviationMs: 126, measured: true },
  ],
  defects: [
    { id: "quiet-baker", kind: "audio" as const, localFix: true },
    { id: "pastry-overlap", kind: "overlay" as const, localFix: true },
  ],
  approvedReuse: ["bakery-counter.mp4", "croissant-original.jpg"],
};

const RESTAURANT = {
  ...BAKERY,
  stems: [
    { id: "chef-line", speakerId: "chef", lufs: -21.1, truePeakDb: -4.8, noiseFloorDb: -33 },
    { id: "host-line", speakerId: "host", lufs: -19.4, truePeakDb: -3.1, noiseFloorDb: -74 },
  ],
  makerLines: ["Bereid door de keuken", "Dagmenu · restaurant"],
  approvedReuse: ["pass-through.mp4", "dish-original.jpg"],
};

const SALON = {
  ...BAKERY,
  productPhotos: [
    { start: 8, end: 10.2 },
    { start: 10.2, end: 12.4 },
  ],
  makerLines: ["Geknipt door de salon", "Afspraak · salon"],
  approvedReuse: ["salon-chair.mp4", "cut-original.jpg"],
};

describe("generic publish finish", () => {
  it("boosts a quiet bakery speaker toward the louder guest without clipping", () => {
    const gains = matchDialogueGains(BAKERY.stems);
    const baker = gains.find((row) => row.id === "baker-hello");
    const guest = gains.find((row) => row.id === "guest-ask");
    assert.ok(baker && baker.gainDb > 6);
    assert.ok(guest && guest.gainDb <= 0);
    assert.equal(baker?.compress, true);
    const spreadBefore = Math.abs(BAKERY.stems[0]!.lufs - BAKERY.stems[1]!.lufs);
    assert.ok(speakerBalanceSpread(BAKERY.stems, gains) < spreadBefore);
    assert.ok(dialogueGainDb(BAKERY.stems[0]!) <= 12);
  });

  it("ducks restaurant music under speech and keeps a comic silence dry", () => {
    const spoken = musicGainAt(2.0, BAKERY.speech, BAKERY.comedySilence);
    const open = musicGainAt(0.4, BAKERY.speech, BAKERY.comedySilence);
    const silent = musicGainAt(11.6, BAKERY.speech, BAKERY.comedySilence);
    assert.ok(spoken < open);
    assert.equal(silent, 0);
    const noisyChef = matchDialogueGains(RESTAURANT.stems).find((row) => row.id === "chef-line");
    assert.equal(noisyChef?.denoise, true);
  });

  it("keeps salon maker credit on one place across two original product photos", () => {
    const window = makerCreditWindow(SALON.productPhotos, 4);
    assert.ok(window);
    assert.equal(window?.start, 8);
    assert.ok((window?.end ?? 0) - (window?.start ?? 0) >= 4);
    const plan = planPublishFinish(SALON);
    const maker = plan.overlays.find((row) => row.kind === "maker");
    assert.equal(maker?.y, plan.makerY);
    assert.equal(plan.productSource, "original-photo");
    assert.equal(classifyProductSource(0, 2), "reconstruction");
  });

  it("moves bakery text off pastry and faces and lifts mobile subtitles", () => {
    const safe = verticalSafeAreas(1080, 1920);
    assert.ok(safe.subtitleY < 1688);
    assert.ok(safe.subtitleY > 1300);
    const moved = placeTextAvoiding({
      kind: "brand",
      frame: { width: 1080, height: 1920 },
      preferredY: 80,
      height: 180,
      protectedBoxes: [{ x: 200, y: 70, width: 680, height: 220 }],
    });
    assert.equal(moved.moved, true);
    const protect = protectProductBox({ x: 180, y: 40, width: 720, height: 1500 }, { width: 1080, height: 1920 });
    assert.ok(protect.scale < 1 || protect.yShift > 0);
    const plan = planPublishFinish(BAKERY);
    assert.ok(plan.subtitleY < 1688);
    assert.ok(plan.subtitleY > 1300);
    assert.ok(plan.makerY > 1400);
    assert.equal(plan.brandStartsAfterProducts, true);
    assert.deepEqual(wrapSubtitle("Vers brood uit de oven, nog warm en knapperig vanochtend.", 28).length <= 2, true);
  });

  it("repairs only a measured lip-sync miss and reuses approved salon media", () => {
    assert.equal(lipsyncLineVerdict(28, true).repair, false);
    assert.equal(lipsyncLineVerdict(126, true).verdict, "FAIL");
    assert.equal(lipsyncLineVerdict(null, false).verdict, "NOT_CHECKED");
    const plan = planPublishFinish(BAKERY);
    assert.deepEqual(plan.lipsyncRepairIds, ["guest-ask"]);
    assert.deepEqual(plan.reuse, BAKERY.approvedReuse);
    assert.equal(plan.providerCalls, 0);
    assert.equal(targetedRepair({ kind: "overlay", localFix: true }).scope, "local");
    assert.equal(accessoryContinuity("linen apron", "linen apron"), true);
    assert.equal(accessoryContinuity("linen apron", "gold chain"), false);
    assert.equal(emotionAlignment({ voiceEnergy: "calm", face: "surprised" }), "PASS");
  });

  it("does not hardcode one episode or one maker in the generic finish", () => {
    const source = readFileSync(new URL("./studio-2-publish-finish.ts", import.meta.url), "utf8");
    for (const banned of ["Rasta", "Wioleta", "Sergio", "onder-de-lampen", "wioletasiwo"]) {
      assert.equal(source.includes(banned), false);
    }
  });
});
