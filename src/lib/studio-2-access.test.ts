import assert from "node:assert/strict";
import test from "node:test";
import {
  adminPageNeedsSession,
  mediaDocumentWatchPath,
  studioAccessProblem,
  studioLoginHref,
  studioPageNeedsSession,
} from "@/lib/studio-2-access";
import { studioLoginDestination } from "@/lib/identity/return-path";

test("studio pages ask for a session and the login page stays open", () => {
  assert.equal(studioPageNeedsSession("/studio/app/library/media/cmxp4uwri000x2jolux3ag4n0/edit"), true);
  assert.equal(studioPageNeedsSession("/studio/app"), true);
  assert.equal(studioPageNeedsSession("/videos/abc"), true);
  assert.equal(studioPageNeedsSession("/login"), false);
  assert.equal(studioPageNeedsSession("/signup"), false);
  assert.equal(studioPageNeedsSession("/studio/photo-video"), false);
  assert.equal(studioPageNeedsSession("/animate/instant"), false);
  assert.equal(studioPageNeedsSession("/animate/instant/progress"), true);
  assert.equal(studioPageNeedsSession("/"), false);
  assert.equal(adminPageNeedsSession("/admin"), true);
  assert.equal(adminPageNeedsSession("/admin/preset-prices"), true);
  assert.equal(adminPageNeedsSession("/pricing"), false);
});

test("the file address is kept for the return after login", () => {
  const edit = "/studio/app/library/media/cmxp6kuie00072jev7i2u1j7w/edit";
  assert.equal(studioLoginDestination(edit), edit);
  assert.equal(studioLoginHref(edit), `/login?returnTo=${encodeURIComponent(edit)}`);
  assert.equal(studioLoginDestination("https://evil.example/steal"), "/");
});

test("a browser visit to the media API opens the player and playback stays on the API", () => {
  const id = "cmxpd1gs200072jpzqt1pnmbo";
  assert.equal(mediaDocumentWatchPath({
    assetId: id,
    accept: "text/html,application/xhtml+xml",
    edit: null,
    download: null,
    range: null,
  }), `/studio/app/library/media/${id}`);
  assert.equal(mediaDocumentWatchPath({
    assetId: id,
    accept: "*/*",
    edit: null,
    download: null,
    range: "bytes=0-",
  }), null);
  assert.equal(mediaDocumentWatchPath({
    assetId: id,
    accept: "application/json",
    edit: "1",
    download: null,
    range: null,
  }), null);
  assert.equal(studioAccessProblem(401), "auth");
  assert.equal(studioAccessProblem(404), "missing");
  assert.equal(studioAccessProblem(500), "failed");
});
