// node --require tsx/cjs --test scripts/product-commercial-handoff.test.mjs
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";

const load = createRequire(import.meta.url);
const local = name => load.resolve("../src/" + name);
function stub(name, exports) {
  const id = local(name);
  load.cache[id] = { id, filename: id, loaded: true, exports };
}

test("private product order survives persistence, approval and four worker payloads", async () => {
  const owner = "customer-fixture";
  const messages = ["Maak een zakelijke commercial van 24 seconden met vier gekoppelde productfoto's en vier verschillende presentatietechnieken."];
  const references = ["Sneaker", "Burger", "Parfum", "Vaas"].map((name, i) =>
    ({ name, kind: "image", role: "product", segment: i + 1, id: "asset-" + i }));
  const files = new Map();
  for (const [i, r] of references.entries()) {
    files.set(r.id, await sharp({ create: { width: 96, height: 144, channels: 3,
      background: ["red", "green", "blue", "orange"][i] } }).png().toBuffer());
  }
  const edits = [], motions = [], plates = new Map();
  let project, reservations = 0;
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "https://fixture.invalid/ent/v2/img2video");
    motions.push(JSON.parse(init.body));
    return Response.json({ task_id: "motion-" + motions.length });
  };
  process.env.OPENAI_API_KEY = process.env.VIDU_API_KEY = "fixture";
  process.env.STUDIO_INTRO_PRICING_V567C = "on";
  const auth = async () => ({ id: owner, email: "fixture@example.invalid", role: "customer", isActive: true });
  const queued = [];
  stub("server/auth/permissions", { requireUser: auth, requireActiveUser: auth });
  stub("server/studio-library/library-selection-guard", { customerOwnsLibraryReference: async (id, ref) => id === owner && files.has(ref.id) });
  stub("server/studio/director-memory", { loadDirectorMemory: async () => null });
  stub("server/studio/customer-library-match", { matchOwnedEpisodeLibrary: async () => [] });
  stub("server/studio-account/hc-central-adapter", { isHcCentralAdapterReady: () => true, getCentralHcWallet: async () => ({ availableHc: 10000 }) });
  stub("server/studio/live-production-queue", { enqueueLiveProduction: async job => queued.push(job) });
  const empty = { findMany: async () => [] };
  stub("lib/prisma", { prisma: { user: { findUnique: async () => ({ centralUserId: "fixture" }) }, studioCharacter: empty, studioLocation: empty, studioProp: empty,
    animationProject: {
      findFirst: async () => structuredClone(project),
      findUnique: async () => structuredClone(project),
      create: async ({ data }) => { assert.ok(!project); project = data; return data; },
      update: async ({ data }) => { Object.assign(project, JSON.parse(JSON.stringify(data))); },
    } } });
  stub("server/studio/chat-photo-motion-quote", { privateChatPhoto: async (user, id) => {
    assert.equal(user, owner);
    const file = files.get(id);
    return { asset: { id, family: "image" }, sourceHash: createHash("sha256").update(file).digest("hex"), image: sharp(file) };
  } });
  stub("server/studio/live-release-gate", { assertLiveReleaseCompatible: async () => {} });
  stub("server/studio/live-series-store", { loadOrSeedSeriesLibrary: async () => ({ identity: { characters: [] }, seriesId: "test" }) });
  stub("server/studio/live-customer-hc", { reserveLiveCustomerHc: async ({ totalHc }) => {
    assert.equal(totalHc, order.quote.totalHc);
    reservations++;
    return { reservationId: "mock", hcReserved: totalHc };
  }, extendLiveCustomerHc: async () => {} });
  stub("server/studio/live-cost-recorder", { recordQcCost: async () => {} });
  stub("server/provider-cost/provider-cost-event", { recordCostEvent: async () => {} });
  stub("lib/studio-live-paid-gate", { assertPaidLiveGenerationAllowed: () => {}, paidLiveGenerationAllowed: () => true });
  stub("server/studio/live-production-qc", { inspectPlateProduction: async () => ({ findings: [] }),
    inspectPlateMultimodal: async () => ({ findings: [], raw: "{}", actualUsd: 0.01, costUsd: 0.01 }) });
  stub("lib/openai-image-generation", { resolveLiveImageEditModel: () => "fixture", fetchOpenAiImageEdits: async ({ edit }) => {
    edits.push(edit);
    return Response.json({ data: [{ b64_json: edit.imageBuffer.toString("base64") }],
      usage: { output_tokens: 100, input_tokens_details: { text_tokens: 100, image_tokens: 100 } } });
  } });
  stub("server/studio/live-local-media", { persistLiveProductionBytes: async ({ pathname, body }) => {
    plates.set(pathname, body);
    return { url: pathname };
  }, viduReachableMedia: async path => "https://fixture.invalid/" + path });
  stub("server/video-providers/vidu-credits", { getViduCreditBalance: async () => ({ ok: true, credits: 5000 }) });
  stub("server/video-providers/vidu-config", { assertViduRealCallsEnabled: () => {}, assertViduApiKeyPresent: () => {}, viduBaseUrl: () => "https://fixture.invalid" });
  const { quoteProducts, productPlateReference, productPlan } = load(local("server/studio/product-commercial-handoff"));
  const order = await quoteProducts(owner, messages, [...references].reverse(), false);
  assert.equal(order.quote.totalHc, 674);
  assert.equal(productPlan(owner, [...messages, "Zonder muziek"], order.shots).quote.totalHc, 659);
  const changed = structuredClone(order.shots);
  changed[0].prompt += "changed";
  assert.notEqual(productPlan(owner, messages, changed).hash, order.hash);
  assert.notEqual(productPlan("different", messages, order.shots).hash, order.hash);
  await assert.rejects(productPlateReference(owner, { ...order.shots[0], productSourceHash: "stale" }), /PHOTO_CHANGED/);
  const { advanceLiveProduction } = load(local("server/studio/customer-live-production"));
  const request = { userId: owner, email: "fixture@example.invalid", role: "customer", messages, confirmed: true, quoteHash: order.hash };
  const submit = { ...request, productOrder: order, approvedMaxHc: order.quote.totalHc, requireExactPrice: true };
  assert.equal(order.cost.visualUsd, 2.608);
  assert.equal(order.cost.totalUsd, 2.6994);
  assert.equal(order.cost.musicUsd, 0.06);
  assert.equal(load(local("lib/studio-certification-573b")).liveProductionBudgetUsd(), 2.5);
  await assert.rejects(advanceLiveProduction({ ...submit, confirmed: false }), /SOURCE_HANDOFF/);
  await assert.rejects(advanceLiveProduction({ ...submit, approvedMaxHc: 1 }), /QUOTE_CHANGED/);
  const plan = load(local("app/api/studio/customer-plan/route")).POST;
  const production = load(local("app/api/studio/customer-production/route")).POST;
  const call = async (fn, body) => (await fn(new Request("http://fixture.invalid", { method: "POST", body: JSON.stringify(body) }))).json();
  const planBody = { messages, references: [...references].reverse(), quoteForPublicChat: true, ownedMontage: true };
  const proposal = await call(plan, planBody);
  const custom = await call(plan, { ...planBody, messages: [...messages, "Product 1 · Macro", "Zonder muziek"] });
  assert.equal(custom.livePriceHc, 659);
  assert.equal(custom.proposal.shots[0].camera, "close_up");
  assert.equal(custom.proposal.shots[0].productImageId, references[0].id);
  assert.deepEqual(custom.proposal.shots.slice(1), proposal.proposal.shots.slice(1));
  assert.equal(custom.proposal.productMusic, false);
  assert.notEqual(custom.productQuoteHash, order.hash);
  assert.equal((await call(plan, { ...planBody, messages: [...messages, "Zonder muziek", "Nieuwe muziek"] })).livePriceHc, 674);
  const voice = await call(plan, { ...planBody, messages: [...messages, "Voice-over van EVA"] });
  assert.equal(voice.livePriceHc, null);
  assert.doesNotMatch(voice.proposal.summary, /voice|eva/i);
  assert.equal(voice.proposal.costs.some(line => line.action === "voice_generation"), false);
  assert.equal(proposal.productQuoteHash, order.hash);
  assert.equal(proposal.livePriceHc, order.quote.totalHc);
  assert.equal(proposal.proposal.costs.reduce((sum, line) => sum + line.hc, 0), proposal.livePriceHc);
  assert.equal(proposal.runPlan.commercialBlocked, false);
  const body = { messages, live: true, chatOrder: true, confirmed: true, approvedMaxHc: proposal.livePriceHc,
    quoteHash: proposal.productQuoteHash, references: proposal.proposal.referencesReceived };
  assert.equal((await call(production, { ...body, confirmed: false })).code, "CONFIRMATION_REQUIRED");
  assert.equal((await call(production, { ...body, approvedMaxHc: 1 })).code, "QUOTE_CHANGED");
  assert.equal((await call(production, { ...body, references: [{ ...references[0], id: "foreign" }, ...references.slice(1)] })).code, "SOURCE_HANDOFF_UNAVAILABLE");
  const swapped = references.map((r, i) => ({ ...r, segment: 4 - i }));
  assert.equal((await call(production, { ...body, references: swapped })).code, "QUOTE_CHANGED");
  assert.equal(queued.length, 0);
  const started = await call(production, body);
  assert.equal(queued[0]?.quoteHash, order.hash);
  assert.equal(started.ok, true, JSON.stringify(started));
  assert.equal((await advanceLiveProduction(submit)).projectId, started.projectId);
  assert.equal(edits.length, 0);
  const state = () => project.studioHandoffJson.liveProduction;
  const step = () => advanceLiveProduction({ ...queued[0], userId: queued[0].ownerId, confirmed: true });
  for (const [i, r] of references.entries()) {
    const result = await step();
    assert.equal(edits.length, i + 1, JSON.stringify([result, state().error]));
    assert.deepEqual(edits[i].imageBuffer, await sharp(files.get(r.id)).rotate().jpeg({ quality: 95 }).toBuffer());
    assert.deepEqual(edits[i].additionalImages, []);
    assert.equal(edits[i].prompt, order.shots[i].prompt);
    assert.equal(state().shots[i].plateApproved, true, state().error);
  }
  assert.equal(reservations, 1);
  assert.equal(motions.length, 0);
  const { applyFirstApproval } = load(local("lib/studio-live-approval"));
  project.studioHandoffJson.liveProduction = applyFirstApproval({ ...state(), status: "awaiting_first_approval" }, 1);
  for (let i = 0; i < 4; i++) {
    const result = await step();
    assert.equal(motions.length, i + 1, JSON.stringify([result, state().error]));
    const shot = state().shots[i];
    assert.deepEqual(motions[i].images, ["https://fixture.invalid/" + shot.plateUrl]);
    assert.ok(shot.plateUrl.includes(order.shots[i].id + "-plate."));
    const info = await sharp(plates.get(shot.plateUrl)).metadata();
    assert.equal(info.width / info.height, 9 / 16);
    assert.equal(motions[i].duration, 6);
    assert.equal(motions[i].prompt, edits[i].prompt);
    assert.equal(motions[i].resolution, "1080p");
    assert.equal(motions[i].audio, false);
    shot.motionUrl = "fixture-completed-" + i;
  }
  assert.equal(reservations, 1);
});
