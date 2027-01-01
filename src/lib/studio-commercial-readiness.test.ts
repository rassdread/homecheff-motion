import assert from "node:assert/strict";
import test from "node:test";
import { customerShots } from "@/lib/studio-2-customer-direction";
import { readCustomerIntent } from "@/lib/studio-2-customer-intent";
import { planGenericLiveShots } from "@/lib/studio-live-generic-plan";
import { studioProductionDownloadName } from "@/lib/studio-production-download-name";
import { studioLibraryThumbUrl } from "@/lib/studio-library-thumb";
import { readFileSync } from "node:fs";
import { quoteStudioPresetRecipe } from "@/lib/studio-preset-recipe";
import { selectPresetSoundtrack } from "@/lib/studio-preset-soundtrack";

const FOUR_PRODUCT_BRIEF = "Een professionele promotievideo voor HomeCheff Studio, gericht op ondernemers, webshops en contentmakers. Vier productfoto's: Fashion sneaker, CHEFF burger, Beauty parfum, Design keramieken vaas. Vier verschillende presentatietechnieken, circa 24 seconden, verticaal 9:16, Engelstalige voice-over van EVA.";

test("a four-product commercial is planned as four distinct product scenes", () => {
  const intent = readCustomerIntent(FOUR_PRODUCT_BRIEF);
  const shots = customerShots(intent, []);
  assert.equal(shots.length, 4);
  assert.match(shots[0]?.title ?? "", /sneaker/i);
  assert.match(shots[1]?.title ?? "", /burger/i);
  assert.match(shots[2]?.title ?? "", /parfum|perfume/i);
  assert.match(shots[3]?.title ?? "", /vaas|vase/i);
  const live = planGenericLiveShots({
    messages: [FOUR_PRODUCT_BRIEF],
    characters: [{ id: "cheff", name: "CHEFF" }, { id: "cheff-real", name: "CHEFF Realistisch" }],
  });
  assert.equal(live.shots.length, 4);
  assert.equal(live.shots.some((shot) => /groenten|tuin/i.test(`${shot.prompt} ${shot.speech ?? ""}`)), false);
});

test("download names and private thumbs stay recognizable and authenticated", () => {
  assert.equal(studioProductionDownloadName({ title: "Doelpunt vieren", action: "Knieslide", version: 1 }), "Doelpunt-vieren-Knieslide-v1.mp4");
  assert.equal(studioProductionDownloadName({ title: "Skate Trick", action: "Ollie", version: 1 }), "Skate-Trick-Ollie-v1.mp4");
  assert.equal(studioLibraryThumbUrl("/api/studio/library/media/abc"), "/api/studio/library/media/abc?variant=thumb");
  assert.equal(studioLibraryThumbUrl("/api/studio/characters/char1/media?kind=portrait"), "/api/studio/characters/char1/media?kind=portrait&variant=thumb");
});

test("sound choices change HC without adding ambience to music-only or silent orders", () => {
  const intro = process.env.STUDIO_INTRO_PRICING_V567C;
  process.env.STUDIO_INTRO_PRICING_V567C = "on";
  try {
    assert.equal(quoteStudioPresetRecipe("skateboard_trick", ["Geluid: Muziek"])?.totalHc, 87);
    assert.equal(quoteStudioPresetRecipe("skateboard_trick", ["Geluid: Beide"])?.totalHc, 98);
    assert.match(readFileSync(new URL("../app/api/studio/customer-plan/route.ts", import.meta.url), "utf8"), /livePriceHc = estimated\.totalHc/);
    assert.match(readFileSync(new URL("../app/studio/app/proposal/page.tsx", import.meta.url), "utf8"), /proposal\?\.totalKnown \? proposal\.totalHc/);
    assert.equal(quoteStudioPresetRecipe("skateboard_trick", ["Geluid: Geen muziek en geen geluid"])?.ambience, null);
    assert.equal(quoteStudioPresetRecipe("skateboard_trick", ["Camera: Wijd actiebeeld", "Geluid: Muziek"])?.totalHc, 87);
    assert.notEqual(
      selectPresetSoundtrack("skateboard_trick", "ollie")?.musicTrackId,
      selectPresetSoundtrack("snowboard_jump", "air")?.musicTrackId,
    );
  } finally {
    if (intro === undefined) delete process.env.STUDIO_INTRO_PRICING_V567C;
    else process.env.STUDIO_INTRO_PRICING_V567C = intro;
  }
});
