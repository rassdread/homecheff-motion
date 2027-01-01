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

import { buildCustomerProposal, type ProposalReference } from "./studio-2-customer-proposal";
import { planCustomerRun } from "./studio-2-customer-production";
import { productCommercialRequest, productPreview } from "./studio-product-commercial";
import { buildChatPriceInsight } from "./studio-chat-price-insight";
import { legacyChatExecution } from "./studio-chat-execution";

const photos = ["Sneaker", "Burger", "Parfum", "Vaas"].map((name, i) => ({
  kind: "image" as const, id: "asset-" + (i + 1), name: name + ".jpg", role: "product" as const,
  segment: i + 1, ownerId: "customer-a", mimeType: "image/jpeg", backingStore: "blob_manifest",
}));
const generic = "Maak een zakelijke commercial van 24 seconden met vier gekoppelde productfoto’s en vier verschillende presentatietechnieken.";

for (const brief of [FOUR_PRODUCT_BRIEF, generic]) {
  test("product photos stay bound in preview and cannot enter an unbound order: " + brief.slice(0, 25), () => {
    const messages = [brief];
    const references = [...photos].reverse();
    const proposal = productPreview(buildCustomerProposal({ messages, references }), messages, references, false);
    assert.ok(proposal);
    assert.deepEqual(proposal.shots.map(s => s.seconds), [6, 6, 6, 6]);
    assert.deepEqual(proposal.shots.map(s => s.productImageId), photos.map(r => r.id));
    assert.deepEqual(proposal.referencesReceived.map(r => r.segment), [1, 2, 3, 4]);
    [/dynamische/i, /macro/i, /luxe/i, /ambacht/i].forEach((pattern, i) => assert.match(proposal.shots[i]!.gaze, pattern));
    assert.ok(proposal.shots.every(s => !s.speech && s.lipsync === "none"));
    assert.equal(proposal.aspect, "9:16");
    const insight = buildChatPriceInsight({ proposal });
    assert.equal(insight.resolution, "1080p");
    assert.equal(insight.totalHc, null);
    assert.equal(insight.lipsyncNeeded, 0);
    const plan = planCustomerRun({ proposal, messages });
    assert.deepEqual(plan.shots.map(s => s.sources), photos.map(r => [r.id]));
    assert.ok(plan.shots.every(s => !s.characters.length && !s.speaker));
    assert.ok(plan.commercialBlocked);
    assert.equal(plan.payloads.length, 0);
    assert.equal(legacyChatExecution(messages, references).blocked, "SOURCE_HANDOFF_UNAVAILABLE");
    assert.equal(productCommercialRequest(messages, []), true);
  });
}

test("unassigned photos use selection order, duplicate or invalid bindings fail closed", () => {
  const messages = [generic];
  const preview = (references: ProposalReference[]) => productPreview(buildCustomerProposal({ messages, references }), messages, references, false);
  assert.deepEqual(preview(photos.map(r => ({ ...r, segment: undefined })))?.referencesReceived.map(r => r.segment), [1,2,3,4]);
  for (const patch of [{ segment: 2 }, { segment: 5 }, { id: photos[2]!.id }, { role: "outfit" as const }]) {
    assert.equal(preview([{ ...photos[0]!, ...patch }, ...photos.slice(1)]), null);
  }
  assert.equal(preview(photos.slice(1)), null);
});
