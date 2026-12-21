import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  authenticatedDownloadUrl,
  authenticatedProjectMediaUrl,
  officialEpisodeNumber,
  visibleCustomerProjects,
} from "./studio-customer-project-view";
import { qcAutoPassAllowed, reportQcStatus } from "./studio-qc-status";
import { decideMediaAccess } from "./studio-private-media";
import { customerLlmLiveAllowed } from "./studio-2-customer-ai";

test("imported official episodes stay visible when the source belongs to another owner", () => {
  const visible = visibleCustomerProjects([
    { id: "steve-ep1", sourceProjectId: "admin-ep1", title: "Alles uit eigen tuin" },
    { id: "steve-own", sourceProjectId: null, title: "Eigen film" },
    { id: "later", sourceProjectId: "steve-own", title: "Latere versie" },
  ]);
  assert.deepEqual(visible.map((row) => row.id), ["steve-ep1", "steve-own"]);
});

test("official episode numbers resolve from bundle, title and series", () => {
  assert.equal(officialEpisodeNumber({ bundleKey: "steve-import-episode-3-o-dennenboom" }), 3);
  assert.equal(officialEpisodeNumber({ title: "Onder de lampen" }), 2);
  assert.equal(officialEpisodeNumber({ series: { episode: 1 } }), 1);
});

test("customer playback and download use the authenticated media route", () => {
  assert.equal(
    authenticatedProjectMediaUrl("cmxwnd2ns00092jksgbjmam5l", 5),
    "/api/studio/creative-production/media?projectId=cmxwnd2ns00092jksgbjmam5l&version=5",
  );
  assert.equal(
    authenticatedDownloadUrl("cmxwnd2ns00092jksgbjmam5l", 5),
    "/api/studio/creative-production/media?projectId=cmxwnd2ns00092jksgbjmam5l&version=5&download=1",
  );
});

test("uncertain QC never becomes an automatic pass", () => {
  assert.equal(reportQcStatus("uncertain"), "UNCERTAIN");
  assert.equal(reportQcStatus("needs_human"), "NEEDS_HUMAN_REVIEW");
  assert.equal(qcAutoPassAllowed(["pass", "uncertain"]), false);
  assert.equal(qcAutoPassAllowed(["pass", "needs_human"]), false);
  assert.equal(qcAutoPassAllowed(["pass"]), true);
});

test("two accounts cannot read each other's media by owner id alone", () => {
  assert.equal(decideMediaAccess({
    ownerId: "steve",
    requesterId: "other-customer",
    projectId: "steve-ep3",
    requestedProjectId: "steve-ep3",
  }).allowed, false);
  assert.equal(decideMediaAccess({
    ownerId: "steve",
    requesterId: "steve",
    projectId: "steve-ep3",
    requestedProjectId: "steve-ep3",
  }).allowed, true);
});

test("paid customer chat stays off unless the live flag and key are both present", () => {
  assert.equal(customerLlmLiveAllowed({}), false);
  assert.equal(customerLlmLiveAllowed({ STUDIO_CUSTOMER_LLM: "1" }), false);
  assert.equal(customerLlmLiveAllowed({ OPENAI_API_KEY: "sk-test" }), false);
  assert.equal(customerLlmLiveAllowed({ STUDIO_CUSTOMER_LLM: "1", OPENAI_API_KEY: "sk-test" }), true);
});

test("library navigation uses separate series, episode, download and version routes", () => {
  const library = readFileSync("src/app/studio/app/library/page.tsx", "utf8");
  assert.match(library, /\/studio\/app\/series/);
  assert.match(library, /\/studio\/app\/episodes/);
  assert.match(library, /\/studio\/app\/downloads/);
  assert.match(library, /\/studio\/app\/versions/);
});

test("project media links expose mobile, archive and no-music assets when stored", () => {
  const route = readFileSync("src/app/api/studio/creative-production/route.ts", "utf8");
  assert.match(route, /asset=mobile/);
  assert.match(route, /asset=archive/);
  assert.match(route, /asset=nomusic/);
  assert.match(route, /asset=last10/);
  assert.match(route, /asset=endcard/);
});

test("private media access looks up the project owner instead of trusting a query owner id", () => {
  const route = readFileSync("src/app/api/studio/private-media/route.ts", "utf8");
  assert.match(route, /animationProject\.findFirst/);
  assert.doesNotMatch(route, /searchParams\.get\("ownerId"\)/);
});

test("customer production start stores the chosen repair freedom", () => {
  const route = readFileSync("src/app/api/studio/customer-production/route.ts", "utf8");
  const live = readFileSync("src/server/studio/customer-live-production.ts", "utf8");
  assert.match(route, /regenMode/);
  assert.match(live, /paidRepairAllowed/);
  assert.match(live, /regenFreedom: resolveRegenFreedom/);
});
