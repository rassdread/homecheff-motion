import assert from "node:assert/strict";
import test from "node:test";
import { ViduVideoProvider } from "@/server/video-providers/vidu";

test("reference-to-video stays on the provider and does not call Vidu", async () => {
  const previous = process.env.HC_LOCAL_CREATIVE_FIXTURE;
  process.env.HC_LOCAL_CREATIVE_FIXTURE = "1";
  const provider = new ViduVideoProvider();
  const created = await provider.createReferenceToVideoJob({
    images: ["http://127.0.0.1/portrait.png", "http://127.0.0.1/place.png"],
    prompt: "The same person walks on the red carpet.",
    duration: 5,
  });
  assert.equal(created.providerJobId, "fixture-reference-local");
  assert.equal(created.request.live, false);
  assert.equal(created.request.body.model, "viduq2");
  assert.deepEqual(created.request.body.images, ["http://127.0.0.1/portrait.png", "http://127.0.0.1/place.png"]);
  const status = await provider.getVideoJobStatus(created.providerJobId);
  assert.equal(status.status, "completed");
  if (previous === undefined) delete process.env.HC_LOCAL_CREATIVE_FIXTURE;
  else process.env.HC_LOCAL_CREATIVE_FIXTURE = previous;
});

test("reference-to-video refuses a live call when the fixture is off", async () => {
  const previous = process.env.HC_LOCAL_CREATIVE_FIXTURE;
  delete process.env.HC_LOCAL_CREATIVE_FIXTURE;
  const provider = new ViduVideoProvider();
  await assert.rejects(
    () => provider.createReferenceToVideoJob({ images: ["http://127.0.0.1/a.png"], prompt: "Walk." }),
    /REFERENCE2VIDEO_DISABLED/,
  );
  if (previous === undefined) delete process.env.HC_LOCAL_CREATIVE_FIXTURE;
  else process.env.HC_LOCAL_CREATIVE_FIXTURE = previous;
});
