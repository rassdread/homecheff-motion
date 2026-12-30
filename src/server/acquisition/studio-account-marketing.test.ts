import assert from "node:assert/strict";
import { test } from "node:test";
import { POST as confirmedEvent } from "@/app/api/acquisition/confirmed-event/route";
import { permitsStudioMarketing, studioMarketingChoiceRecord } from "@/lib/acquisition/studio-account-marketing-policy";
import { saveStudioAccountMetaConsent } from "@/lib/acquisition/studio-meta-consent-client";
import { readStudioMetaClickCookie, STUDIO_META_CLICK_COOKIE, STUDIO_META_CONSENT_COOKIE } from "@/lib/acquisition/studio-meta-policy";
import { studioMetaAccountEvent } from "./studio-meta";

test("marketing permission requires a current, explicit grant at occurrence and dispatch", () => {
  const at = new Date("2026-12-30T12:00:00Z");
  const earlier = new Date(at.getTime() - 1);
  const later = new Date(at.getTime() + 1);
  const grant = studioMarketingChoiceRecord("grant", at);
  const revoke = studioMarketingChoiceRecord("withdraw", later);
  assert.equal(permitsStudioMarketing(null, at, later), false);
  assert.equal(permitsStudioMarketing(grant, at, later), true);
  assert.equal(permitsStudioMarketing(grant, earlier, later), false);
  assert.equal(permitsStudioMarketing(grant, later, at), false);
  assert.equal(permitsStudioMarketing(grant, at, grant.expiresAt!), false);
  assert.equal(permitsStudioMarketing({ ...grant, policy: 0 }, at, later), false);
  assert.equal(permitsStudioMarketing(revoke, at, later), false);
  assert.equal(permitsStudioMarketing(studioMarketingChoiceRecord("grant", later), at, later), false);
});

test("confirmed Studio signals have stable IDs and never carry raw account or Stripe IDs", () => {
  const config = { eventKey: "test-key-not-for-production-123456", token: "offline",
    events: new Set(["Purchase", "StudioProductionStarted"] as const) };
  const occurredAt = new Date("2026-12-30T12:00:00Z");
  const account = "private-customer-id";
  const payment = { paymentId: "pi_stripe_reference", amountCents: 499, currency: "eur", category: "credit_pack",
    checkoutAgent: "consented checkout agent", checkoutPath: "/pricing" };
  const purchase = studioMetaAccountEvent(config, account, payment, occurredAt);
  const start = studioMetaAccountEvent(config, account, { jobId: "private-job-id" }, occurredAt);
  assert.ok(purchase && start);
  assert.equal(purchase.event_name, "Purchase");
  assert.equal(start.event_name, "StudioProductionStarted");
  assert.equal(purchase.action_source, "website");
  assert.equal(purchase.event_source_url, "https://studio.homecheff.eu/pricing");
  assert.equal(start.action_source, "system_generated");
  assert.equal("event_source_url" in start, false);
  assert.deepEqual(purchase.custom_data, { value: 4.99, currency: "EUR", content_category: "credit_pack" });
  assert.equal(purchase.event_id, studioMetaAccountEvent(config, account, payment, occurredAt)?.event_id);
  assert.notEqual(purchase.event_id, start.event_id);
  assert.deepEqual(purchase.user_data, { ...start.user_data, client_user_agent: payment.checkoutAgent });
  assert.doesNotMatch(JSON.stringify({ purchase, start }), /private-customer-id|pi_stripe_reference|private-job-id/);
  assert.equal(studioMetaAccountEvent(config, account, { ...payment, checkoutAgent: undefined }, occurredAt), null);
  const renewal = studioMetaAccountEvent(config, account, {
    ...payment, paymentId: "in_renewal", checkoutAgent: undefined, category: "subscription_cycle",
  }, occurredAt);
  assert.equal(renewal?.action_source, "system_generated");
  assert.equal(renewal && "event_source_url" in renewal, false);
});

test("ad click is usable only with explicit browser consent and before its expiry", () => {
  const now = 1798621200000;
  const click = `fb.1.${now - 1000}.meta-click-reference_123456`;
  const clickCookie = `${STUDIO_META_CLICK_COOKIE}=${click}`;
  assert.equal(readStudioMetaClickCookie(clickCookie, now), null);
  const optedIn = `${STUDIO_META_CONSENT_COOKIE}=granted; ${clickCookie}`;
  assert.equal(readStudioMetaClickCookie(optedIn, now), click);
  assert.equal(readStudioMetaClickCookie(optedIn, now + 30 * 86_400_000), null);
});

test("withdrawal updates the account through the same-origin consent route and requires acknowledgement", async () => {
  const save: typeof fetch = async (target, init) => {
    assert.equal(target, "/api/acquisition/marketing-consent");
    assert.equal(init?.method, "POST");
    assert.equal(init?.credentials, "same-origin");
    assert.match(String(init?.body), /"choice":"withdraw"/);
    return Response.json({ granted: false });
  };
  assert.equal(await saveStudioAccountMetaConsent("withdraw", save), false);
  assert.equal(await saveStudioAccountMetaConsent("withdraw", async () => new Response(null, { status: 401 })), false);
  await assert.rejects(saveStudioAccountMetaConsent("withdraw", async () => new Response(null, { status: 503 })));
  await assert.rejects(saveStudioAccountMetaConsent("withdraw", async () => Response.json({ granted: true })));
  await assert.rejects(saveStudioAccountMetaConsent("grant", async () => new Response(null, { status: 401 })));
});

test("account delivery is inert on Preview and during the live PageView-only stage", async (t) => {
  const previous = process.env;
  t.after(() => { process.env = previous; });
  process.env = {
    ...previous, VERCEL_ENV: "preview", STUDIO_META_DELIVERY: "enabled", STUDIO_META_EVENTS: "Purchase,StudioProductionStarted",
    STUDIO_META_DATASET_ID: "1055469524190840", STUDIO_META_ACCESS_TOKEN: "fake",
    STUDIO_META_EVENT_KEY: "offline-key-not-for-production-123",
    STUDIO_HC_INTERNAL_SECRET: "offline-internal-key",
  };
  const send = t.mock.method(globalThis, "fetch", async () => assert.fail("staging sent an external conversion"));
  const endpoint = "https://studio.homecheff.eu/api/acquisition/confirmed-event";
  assert.equal((await confirmedEvent(new Request(endpoint, { method: "POST" }))).status, 401);
  assert.equal((await confirmedEvent(new Request(endpoint, {
    method: "POST", headers: { "x-studio-hc-internal-secret": "offline-internal-key" },
  }))).status, 204);
  process.env = { ...process.env, VERCEL_ENV: "production", STUDIO_META_EVENTS: "PageView" };
  for (const payload of [
    { kind: "production", jobId: "offline-job" },
    { kind: "purchase", centralUserId: "12345678-1234-4234-8234-123456789012",
      paymentId: "pi_offline", occurredAt: new Date().toISOString(), category: "credit_pack", amountCents: 499, currency: "eur" },
  ]) {
    const body = JSON.stringify(payload);
    assert.equal((await confirmedEvent(new Request(endpoint, {
      method: "POST", body,
      headers: { "x-studio-hc-internal-secret": "offline-internal-key", "content-length": String(Buffer.byteLength(body)) },
    }))).status, 204);
  }
  assert.equal(send.mock.callCount(), 0);
});
