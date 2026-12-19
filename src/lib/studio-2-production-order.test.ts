import assert from "node:assert/strict";
import test from "node:test";
import { matchProductionApproval, type ProductionApproval } from "@/lib/studio-2-production-approval";
import { lampSpeechPlan } from "@/lib/studio-2-lamp-storyboard";
import { buildImagePrompt, draftNeedsNewImage, planGenericProduction, productionContentHash, readCustomerImageDraft } from "@/lib/studio-2-production-order";
import type { StoredLook } from "@/lib/studio-2-character";

const look: StoredLook = {
  id: "de-baas",
  name: "De Baas",
  clothing: "gebroken witte polo, donkerblauwe chino, witte sneakers",
  hair: "strakker, krullen blijven",
  accessories: "geen horloge",
  isDefault: false,
  status: "candidate",
};

function approval(overrides: Partial<ProductionApproval> = {}): ProductionApproval {
  return {
    id: "a1",
    customerId: "klant-a",
    projectId: "project-a",
    versionId: "v1",
    parts: ["plaat"],
    referenceIds: ["foto-1"],
    contentHash: "hash-1",
    ceilingUsd: 0.2,
    expiresAt: "2026-12-19T00:00:00.000Z",
    consumedAt: null,
    orderKey: null,
    ...overrides,
  };
}

test("a paid approval is bound to one proposal and does not survive a change", () => {
  const now = "2026-12-18T12:00:00.000Z";
  const base = { approvals: [approval()], now, customerId: "klant-a", projectId: "project-a", versionId: "v1", parts: ["plaat"], referenceIds: ["foto-1"], contentHash: "hash-1", costUsd: 0.2 };
  assert.equal(matchProductionApproval(base).ok, true);
  assert.equal(matchProductionApproval({ ...base, contentHash: "hash-2" }).ok, false);
  assert.equal(matchProductionApproval({ ...base, projectId: "project-b" }).ok, false);
  assert.equal(matchProductionApproval({ ...base, customerId: "klant-b" }).ok, false);
  assert.equal(matchProductionApproval({ ...base, approvals: [approval({ consumedAt: now })] }).ok, false);
  assert.equal(matchProductionApproval({ ...base, approvals: [approval({ expiresAt: "2026-12-18T11:00:00.000Z" })] }).ok, false);
  assert.equal(matchProductionApproval({ ...base, approvals: [] }).ok, false);
  assert.notEqual(productionContentHash({ clothing: "rood overhemd" }), productionContentHash({ clothing: "zwarte jurk" }));
});

test("short orders from other customers build different prompts and do not name the comedy cast", () => {
  const bakery = readCustomerImageDraft("Laat mijn mascotte in mijn echte bakkerij een vers brood presenteren.", "Bolletje", "stylized-3d-mascot");
  const salon = readCustomerImageDraft("Maak een filmpje van mijn salon. Laat mij zelf vertellen dat er vrijdag nog drie plekken vrij zijn.", "Noor", "photoreal-person");
  const shop = readCustomerImageDraft("Geef mijn presentator een rood overhemd.", "Milan", "photoreal-person");
  const dress = readCustomerImageDraft("Laat haar vandaag een zwarte jurk dragen.", "Mila", "photoreal-person");
  const prompts = [bakery, salon, shop, dress].map(buildImagePrompt);
  assert.equal(new Set(prompts).size, 4);
  assert.match(prompts[2], /rood overhemd|Clothing/);
  assert.notEqual(buildImagePrompt(shop), buildImagePrompt(dress));
  for (const prompt of prompts) {
    assert.equal(/DESIGNER|CHEFF|Rasta|Sergio/.test(prompt), false);
  }
  assert.equal(draftNeedsNewImage(shop), true);
});

test("a saved look is reused and a sound cue stays with the order", () => {
  const again = readCustomerImageDraft("Doe mij weer die outfit van De Baas.", "Sergio", "photoreal-person", [look]);
  assert.equal(again.reuseLook, "De Baas");
  assert.equal(draftNeedsNewImage(again), false);
  assert.match(buildImagePrompt(again), /Do not generate a new person/);
  const bell = readCustomerImageDraft("Laat eerst de deurbel horen en laat hem daarna omkijken.", "Milan", "photoreal-person");
  assert.equal(bell.soundCue, "geluid vóór de persoon zichtbaar is");
});

test("a bakery, a salon and a business each get their own order", () => {
  const bakery = "Laat mijn mascotte in mijn echte bakkerij een vers brood presenteren en laat op het einde mijn aanbieding zien.";
  const salon = "Maak een filmpje van mijn salon. Laat mij zelf vertellen dat er vrijdag nog drie plekken vrij zijn.";
  const business = "Gebruik mijn vorige reclame maar geef mijn presentator een ander shirt, vervang de prijs en laat een deurbel horen voordat de klant binnenkomt.";
  const plans = [
    planGenericProduction(bakery, readCustomerImageDraft(bakery, "Bolletje", "stylized-3d-mascot")),
    planGenericProduction(salon, readCustomerImageDraft(salon, "Noor", "photoreal-person")),
    planGenericProduction(business, readCustomerImageDraft(business, "Milan", "photoreal-person")),
  ];
  assert.equal(new Set(plans.map((plan) => plan.prompt)).size, 3);
  assert.equal(new Set(plans.map((plan) => plan.beats.map((beat) => `${beat.id}:${beat.place}`).join("|"))).size, 3);
  assert.match(plans[0].prompt, /bakkerij/);
  assert.match(plans[1].prompt, /salon/);
  assert.match(plans[2].prompt, /Clothing: shirt/);
  assert.equal(plans[2].beats[0]?.sound, "geluid vóór de persoon zichtbaar is");
  for (const plan of plans) assert.equal(/DESIGNER|CHEFF|Rasta|Sergio|reggae|boompje/.test(plan.prompt), false);
});

test("natural speech does not fit the 42 second target", () => {
  const plan = lampSpeechPlan();
  assert.ok(plan.dialogueSeconds > 20);
  assert.ok(plan.naturalDurationSeconds > 42);
});
