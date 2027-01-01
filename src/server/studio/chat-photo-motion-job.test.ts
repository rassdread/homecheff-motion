import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient, StudioGenerationJob } from "@prisma/client";
import sharp from "sharp";
import { boundedMedia, chatPhotoReference, quoteChatPhotoMotion } from "@/server/studio/chat-photo-motion-quote";
import { runChatPhotoMotionJob } from "@/server/studio/chat-photo-motion-job";
import { liveCentralHcReservationId } from "@/server/studio/live-customer-hc";
import { ViduVideoProvider } from "@/server/video-providers/vidu";

test("photo references reject URLs and roles the single-shot renderer cannot fulfill", () => {
  assert.equal(chatPhotoReference({ kind: "image", id: "https://example.com/image.jpg" }), null);
  assert.equal(chatPhotoReference({ kind: "image", id: "photo", role: "product" }), null);
  assert.equal(chatPhotoReference({ kind: "image", id: "photo", role: "start", segment: 2 }), null);
  assert.equal(chatPhotoReference({ kind: "image", id: "photo", role: "start", segment: 1 })?.id, "photo");
  assert.equal(chatPhotoReference({ kind: "character", id: "char1", role: "reference", segment: 1 })?.id, "char1");
});

test("preset and multi-layer requests cannot enter the single-photo executor", async () => {
  const input = { ownerId: "owner", reference: { kind: "image", id: "photo" }, locale: "nl" } as const;
  await assert.rejects(quoteChatPhotoMotion({ ...input, messages: ["Maak een doelpuntviering met de bijgevoegde foto."] }), /SOURCE_HANDOFF_UNAVAILABLE/);
  await assert.rejects(quoteChatPhotoMotion({ ...input, messages: ["Maak een doelpuntviering met de bijgevoegde foto."], presetId: "score_goal" }), /SOURCE_HANDOFF_UNAVAILABLE/);
  await assert.rejects(quoteChatPhotoMotion({ ...input, messages: ["Animeer deze foto voor vijf seconden met een voice-over."] }), /EXACT_OUTPUT_UNAVAILABLE/);
});

test("streamed media cannot exceed the executor byte limit, even without a length header", async () => {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array([1, 2]));
      controller.enqueue(new Uint8Array([3, 4]));
      controller.close();
    },
  });
  await assert.rejects(boundedMedia(new Response(stream), 3), /MEDIA_TOO_LARGE/);
  assert.deepEqual(await boundedMedia(new Response(new Uint8Array([1, 2])), 2), Buffer.from([1, 2]));
});

test("the live worker can use Growth's nested hold on both the initial reserve and its replay", () => {
  const reservation = { id: "central-hold", amountHc: 82, status: "PENDING", expiresAt: new Date(Date.now() + 60_000).toISOString() };
  for (const duplicate of [false, true]) {
    assert.equal(liveCentralHcReservationId({ ok: true, billed: "CENTRAL_HC", duplicate, reservation }, 82), "central-hold");
  }
  assert.throws(() => liveCentralHcReservationId({ reservation }, 81), /RESERVATION_NOT_PAYABLE/);
  assert.throws(() => liveCentralHcReservationId({ reservation: { ...reservation, status: "RELEASED" } }, 82), /RESERVATION_NOT_PAYABLE/);
  assert.throws(() => liveCentralHcReservationId({ reservation: { ...reservation, expiresAt: new Date(0).toISOString() } }, 82), /RESERVATION_NOT_PAYABLE/);
  assert.throws(() => liveCentralHcReservationId({ billed: "LEGACY_STUDIO_CREDITS", reservation: null }, 82), /RESERVATION_ID_MISSING/);
});

test("worker reserves before submitting, delivers privately, and never retries an ambiguous submission", async (t) => {
  const intro = process.env.STUDIO_INTRO_PRICING_V567C;
  process.env.STUDIO_INTRO_PRICING_V567C = "on";
  t.after(() => {
    if (intro === undefined) delete process.env.STUDIO_INTRO_PRICING_V567C;
    else process.env.STUDIO_INTRO_PRICING_V567C = intro;
  });
  const events: string[] = [];
  const quote = { imageId: "photo", hash: "quote", sourceHash: "source", durationSeconds: 5, priceHc: 62, prompt: "Slow push-in, no cuts." };
  const makeJob = () => ({
    id: "job", ownerId: "owner", inputSnapshotJson: quote, createdAt: new Date(), status: "generating",
    attempt: 0, metadataJson: null, creditReservationId: null, providerJobId: null,
  }) as unknown as StudioGenerationJob;
  let current = makeJob();
  const write = async ({ data }: { data: Record<string, unknown> }) => {
    Object.assign(current, data);
    return { count: 1 };
  };
  const transaction = {
    studioGenerationJob: { updateMany: write },
    animationProject: { create: async ({ data }: { data: { ownerId: string; studioHandoffJson: { importedMasterUrl: string } } }) => {
      assert.equal(data.ownerId, "owner");
      assert.match(data.studioHandoffJson.importedMasterUrl, /^https:\/\/store\.private\./);
      events.push("publish");
    } },
  };
  const db = {
    studioGenerationJob: transaction.studioGenerationJob,
    user: { findUnique: async () => ({ centralUserId: "central", isActive: true }) },
    $transaction: (commit: (tx: typeof transaction) => Promise<void>) => commit(transaction),
  } as unknown as PrismaClient;
  t.mock.method(globalThis, "fetch", async (url: URL) => {
    assert.equal(url.hostname, "video.cf.vidu.com");
    return new Response(new Uint8Array([1, 2, 3]));
  });
  const provider = new ViduVideoProvider();
  t.mock.method(provider, "createImageToVideoJob", async (request: { imageUrl: string; duration: number }) => {
    assert.equal(current.creditReservationId, "hold");
    assert.equal((current.metadataJson as { submitStarted: boolean }).submitStarted, true);
    assert.match(request.imageUrl, /^data:image\/jpeg;base64,/);
    assert.equal(request.duration, 5);
    events.push("submit");
    return "task";
  });
  t.mock.method(provider, "getVideoJobStatus", async () => ({
    status: "completed", outputVideoUrl: "https://video.cf.vidu.com/infer/result.mp4",
  }));
  const image = sharp({ create: { width: 16, height: 9, channels: 3, background: "blue" } });
  const services = {
    db,
    ready: () => true,
    photo: async () => ({ image: image.clone(), ratio: 16 / 9, sourceHash: "source", asset: {} as never }),
    balance: async () => ({ ok: true, credits: 65, checkedAt: new Date().toISOString() }),
    reserve: async () => { events.push("reserve"); return { reservationId: "hold", hcReserved: 62 }; },
    settle: async ({ capture }: { capture: boolean }) => { events.push(capture ? "capture" : "release"); },
    provider: () => provider,
    inspect: async () => ({ width: 1920, height: 1080, duration: 5 }),
    mix: async () => { throw new Error("unexpected mix"); },
    upload: async ({ pathname }: { pathname: string }) => {
      assert.equal(pathname, "production/owner/job/motion.mp4");
      events.push("store");
      return { pathname, url: `https://store.private.blob.vercel-storage.com/${pathname}` };
    },
  };
  await runChatPhotoMotionJob({ ...current }, services);
  assert.equal(current.providerJobId, "task");
  assert.deepEqual(events, ["reserve", "submit"]);
  await runChatPhotoMotionJob({ ...current, status: "generating", attempt: 1 }, services);
  assert.deepEqual(events, ["reserve", "submit", "store", "capture", "publish"]);
  assert.equal(current.creditsCharged, 62);
  assert.equal(current.status, "succeeded");

  current = { ...makeJob(), creditReservationId: "hold", metadataJson: { submitStarted: true } };
  events.length = 0;
  await runChatPhotoMotionJob({ ...current }, services);
  assert.deepEqual(events, ["release"]);
  assert.equal(current.status, "failed");
  assert.equal(current.errorCode, "VIDU_SUBMISSION_UNCONFIRMED");

  current = makeJob();
  events.length = 0;
  await runChatPhotoMotionJob({ ...current }, {
    ...services, reserve: async () => { throw new Error("INSUFFICIENT_HC"); },
  });
  assert.deepEqual(events, []);
  assert.equal(current.errorCode, "INSUFFICIENT_HC");
});
