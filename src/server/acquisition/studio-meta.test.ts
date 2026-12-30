import assert from "node:assert/strict";
import { test } from "node:test";
import { STUDIO_META_CONSENT_COOKIE } from "@/lib/acquisition/studio-meta-policy";
import { OFFICIAL_STUDIO_ORIGIN } from "@/lib/public-origin";
import { POST as collectStudioVisit } from "@/app/api/acquisition/studio-visit/route";
import {
  sendStudioMetaEvents,
  studioMetaCheckoutEvents,
  studioMetaDeliveryConfig,
  studioMetaVisitEvents,
} from "./studio-meta";

const config = {
  token: "offline-test-token",
  eventKey: "a-dedicated-test-key-not-for-production",
  events: new Set(["PageView", "ViewContent", "InitiateCheckout", "StudioProductionStarted", "Purchase"] as const),
};
const settings = {
  ...process.env,
  VERCEL_ENV: "production",
  STUDIO_META_DELIVERY: "enabled",
  STUDIO_META_EVENTS: [...config.events].join(","),
  STUDIO_META_DATASET_ID: "1055469524190840",
  STUDIO_META_ACCESS_TOKEN: config.token,
  STUDIO_META_EVENT_KEY: config.eventKey,
  STUDIO_META_TEST_EVENT_CODE: undefined,
};
const visit = { path: "/pricing", navigationId: "12345678-1234-1234-1234-123456789012" };

function request(extra: Record<string, string> = {}) {
  return new Request(`${OFFICIAL_STUDIO_ORIGIN}/api/acquisition/studio-visit`, {
    method: "POST",
    headers: {
      origin: OFFICIAL_STUDIO_ORIGIN,
      "sec-fetch-site": "same-origin",
      cookie: `${STUDIO_META_CONSENT_COOKIE}=granted`,
      "user-agent": "offline-test",
      "x-vercel-forwarded-for": "192.0.2.12",
      ...extra,
    },
  });
}

test("delivery is disabled in Preview, for wrong datasets and with a test code", () => {
  assert.deepEqual(studioMetaDeliveryConfig(settings), config);
  for (const change of [
    { VERCEL_ENV: "preview" },
    { STUDIO_META_TEST_EVENT_CODE: "TEST123" },
    { STUDIO_META_DELIVERY: undefined },
    { STUDIO_META_EVENTS: undefined },
    { STUDIO_META_EVENTS: "PageView,Typo" },
    { STUDIO_META_DATASET_ID: "1234567890" },
    { STUDIO_META_ACCESS_TOKEN: undefined },
    { STUDIO_META_EVENT_KEY: undefined },
  ]) {
    assert.equal(studioMetaDeliveryConfig({ ...settings, ...change }), null);
  }
});

test("the first rollout stage only permits PageView, even on pricing or if passed a conversion", async () => {
  const pageViewOnly = studioMetaDeliveryConfig({ ...settings, STUDIO_META_EVENTS: "PageView" });
  assert.ok(pageViewOnly);
  const req = request();
  const views = studioMetaVisitEvents(pageViewOnly, req, visit);
  assert.deepEqual(views.map(({ event_name }) => event_name), ["PageView"]);
  assert.deepEqual(studioMetaVisitEvents(pageViewOnly, request({ cookie: "" }), visit), []);
  assert.deepEqual(studioMetaCheckoutEvents(pageViewOnly, req, { sessionId: "cs_live_checkout", kind: "credit_pack" }), []);
  assert.equal(await sendStudioMetaEvents(pageViewOnly, studioMetaVisitEvents(config, req, visit),
    async () => assert.fail("A mixed batch must not bypass the rollout allowlist")), false);
  assert.equal(await sendStudioMetaEvents(pageViewOnly, views, async (_target, init) => {
    assert.deepEqual(JSON.parse(String(init?.body)).data, views);
    return Response.json({ events_received: 1 });
  }), true);
  assert.equal(studioMetaDeliveryConfig({
    ...settings, STUDIO_META_EVENTS: "PageView", STUDIO_META_DELIVERY: "disabled",
  }), null);
});

test("optional first-party consent, withdrawal and duplicate consent cookies cannot authorize Meta", () => {
  for (const cookie of ["hc_studio_utm_v1=anything", "", `${STUDIO_META_CONSENT_COOKIE}=denied`,
    `${STUDIO_META_CONSENT_COOKIE}=denied; ${STUDIO_META_CONSENT_COOKIE}=granted`]) {
    const req = request({ cookie });
    assert.deepEqual(studioMetaVisitEvents(config, req, visit), []);
    assert.deepEqual(studioMetaCheckoutEvents(config, req, { sessionId: "cs_live_checkout", kind: "credit_pack" }), []);
  }
  assert.deepEqual(studioMetaVisitEvents(config, request({ origin: "https://homecheff.eu" }), visit), []);
});

test("public visits use a per-page stable ID per event with no private URL or extra fields", () => {
  const req = request({ referer: `${OFFICIAL_STUDIO_ORIGIN}/projects/secret` });
  const now = 1765000000000;
  const events = studioMetaVisitEvents(config, req, { ...visit, fbclid: "validClickExample_123456789", userId: "private" }, now);
  assert.deepEqual(events.map((e) => e.event_name), ["PageView", "ViewContent"]);
  assert.notEqual(events[0].event_id, events[1].event_id);
  assert.equal(events[0].event_id, studioMetaVisitEvents(config, req, visit, now + 100)[0].event_id);
  assert.ok(events.every((e) => e.event_source_url === `${OFFICIAL_STUDIO_ORIGIN}/pricing`));
  assert.deepEqual(events[0].user_data, { client_user_agent: "offline-test", fbc: `fb.1.${now}.validClickExample_123456789` });
  assert.deepEqual(studioMetaVisitEvents(config, req, { ...visit, path: "/pricing?private=secret" }), []);
  assert.deepEqual(studioMetaVisitEvents(config, req, { ...visit, path: "/projects/secret" }), []);
  assert.deepEqual(studioMetaVisitEvents(config, req, { ...visit, path: "/" }).map((e) => e.event_name), ["PageView"]);
});

test("only an actual live checkout session produces an InitiateCheckout, never Purchase", () => {
  const req = request({ referer: `${OFFICIAL_STUDIO_ORIGIN}/pricing?private=value` });
  assert.deepEqual(studioMetaCheckoutEvents(config, req, { sessionId: "cs_test_checkout", kind: "subscription" }), []);
  assert.deepEqual(studioMetaCheckoutEvents(config, req, { sessionId: "", kind: "subscription" }), []);
  const sessionId = "cs_live_checkout";
  const [event] = studioMetaCheckoutEvents(config, req, { sessionId, kind: "subscription" });
  assert.equal(event.event_name, "InitiateCheckout");
  assert.deepEqual(event.custom_data, { content_category: "subscription" });
  assert.equal(event.event_source_url, `${OFFICIAL_STUDIO_ORIGIN}/pricing`);
  assert.equal(event.event_id, studioMetaCheckoutEvents(config, req, { sessionId, kind: "subscription" })[0].event_id);
  assert.doesNotMatch(JSON.stringify(event), /cs_live_checkout|private=value/);
});

test("transport uses the existing dataset, never includes the token in the URL or body", async () => {
  const events = studioMetaVisitEvents(config, request(), visit);
  const sender: typeof fetch = async (input, init) => {
    assert.equal(input, "https://graph.facebook.com/v25.0/1055469524190840/events");
    assert.equal(new Headers(init?.headers).get("authorization"), `Bearer ${config.token}`);
    assert.deepEqual(JSON.parse(String(init?.body)), { data: events });
    assert.equal(init?.redirect, "error");
    return Response.json({ events_received: events.length });
  };
  assert.equal(await sendStudioMetaEvents(config, events, sender), true);
  assert.equal(await sendStudioMetaEvents(config, events, async () => new Response(null, { status: 429 })), false);
  assert.equal(await sendStudioMetaEvents(config, [], async () => assert.fail("empty batch sent")), false);
});

test("the public collector cannot transmit from Vercel Preview even when credentials are present", async (t) => {
  const previous = process.env;
  t.after(() => { process.env = previous; });
  process.env = { ...settings, VERCEL_ENV: "preview" };
  const send = t.mock.method(globalThis, "fetch", async () => assert.fail("Preview sent a Meta request"));
  const json = JSON.stringify(visit);
  const req = new Request(`${OFFICIAL_STUDIO_ORIGIN}/api/acquisition/studio-visit`, {
    method: "POST",
    headers: {
      ...Object.fromEntries(request().headers),
      "content-type": "application/json",
      "content-length": String(Buffer.byteLength(json)),
    },
    body: json,
  });
  assert.equal((await collectStudioVisit(req)).status, 204);
  assert.equal(send.mock.callCount(), 0);
});

test("the public collector sends only allowed views after grant and stops on withdrawal (offline)", async (t) => {
  const previous = process.env;
  t.after(() => { process.env = previous; });
  process.env = settings;
  const send = t.mock.method(globalThis, "fetch", async (_input: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    assert.deepEqual(body.data.map((event: { event_name: string }) => event.event_name), ["PageView", "ViewContent"]);
    return Response.json({ events_received: 2 });
  });
  const json = JSON.stringify(visit);
  const collect = (cookie: string) => collectStudioVisit(new Request(`${OFFICIAL_STUDIO_ORIGIN}/api/acquisition/studio-visit`, {
    method: "POST",
    headers: {
      ...Object.fromEntries(request().headers), cookie,
      "content-type": "application/json",
      "content-length": String(Buffer.byteLength(json)),
    },
    body: json,
  }));
  assert.equal((await collect("")).status, 204);
  assert.equal(send.mock.callCount(), 0);
  assert.equal((await collect(`${STUDIO_META_CONSENT_COOKIE}=granted`)).status, 204);
  assert.equal(send.mock.callCount(), 1);
  assert.equal((await collect("")).status, 204);
  assert.equal(send.mock.callCount(), 1);
});
