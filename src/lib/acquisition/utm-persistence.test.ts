import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  captureStudioUtmFirstTouch,
  clearPersistedStudioUtm,
  hasStudioUtmSignal,
  parseStudioUtmCookieValue,
  readUtmFromSearchParams,
  scrubUtmValue,
  STUDIO_UTM_COOKIE,
  STUDIO_UTM_STORAGE_KEY,
  studioUtmToStripeMetadata,
  utmQueryString,
  type StudioUtmCapture,
} from "./utm-persistence";

describe("studio utm persistence", () => {
  it("reads and scrubs UTM params", () => {
    const params = new URLSearchParams(
      "utm_source=google&utm_medium=cpc&utm_campaign=studio_nl_creator_search_v1&utm_content=ad_a&foo=1",
    );
    const cap = readUtmFromSearchParams(params, "/pricing");
    assert.ok(cap);
    assert.equal(cap!.utm_source, "google");
    assert.equal(cap!.utm_medium, "cpc");
    assert.equal(cap!.utm_campaign, "studio_nl_creator_search_v1");
    assert.equal(cap!.landing_path, "/pricing");
  });

  it("rejects empty or dangerous values", () => {
    assert.equal(scrubUtmValue("<script>"), undefined);
    assert.equal(scrubUtmValue(""), undefined);
    const params = new URLSearchParams("utm_source=<script>&utm_medium=");
    assert.equal(readUtmFromSearchParams(params), null);
  });

  it("accepts medium/content without source but first-touch gate uses source/campaign", () => {
    const params = new URLSearchParams("utm_medium=cpc&utm_content=x");
    const cap = readUtmFromSearchParams(params);
    assert.ok(cap);
    assert.equal(cap!.utm_medium, "cpc");
    assert.equal(cap!.utm_source, undefined);
    assert.equal(cap!.utm_campaign, undefined);
  });

  it("builds query string from capture", () => {
    const capture: StudioUtmCapture = {
      captured_at: "2026-09-02T00:00:00.000Z",
      utm_source: "meta",
      utm_campaign: "studio_test",
    };
    assert.equal(utmQueryString(capture), "utm_source=meta&utm_campaign=studio_test");
  });

  it("maps to Stripe metadata keys", () => {
    const meta = studioUtmToStripeMetadata({
      captured_at: "2026-09-02T12:00:00.000Z",
      utm_source: "google",
      utm_medium: "cpc",
      landing_path: "/pricing",
    });
    assert.equal(meta.utm_source, "google");
    assert.equal(meta.utm_medium, "cpc");
    assert.equal(meta.landing_path, "/pricing");
    assert.equal(meta.first_touch_at, "2026-09-02T12:00:00.000Z");
    assert.equal(meta.utm_campaign, undefined);
  });

  it("keeps Meta campaign, ad set and ad IDs separate in first-party attribution", () => {
    const capture = readUtmFromSearchParams(
      new URLSearchParams("utm_id=1234&adset_id=5678&ad_id=9876&fbclid=click-reference"),
      "/make-ai-video",
      "en",
    );
    assert.ok(hasStudioUtmSignal(capture));
    assert.ok(capture);
    assert.equal(capture.utm_id, "1234");
    assert.equal(capture.adset_id, "5678");
    assert.equal(capture.ad_id, "9876");
    assert.equal(capture.landing_path, "/make-ai-video");
    assert.equal(capture.landing_locale, "en");
    assert.equal(utmQueryString(capture), "utm_id=1234&adset_id=5678&ad_id=9876");
    assert.deepEqual(parseStudioUtmCookieValue(encodeURIComponent(JSON.stringify(capture))), capture);
    assert.equal("fbclid" in capture, false);
    assert.equal(Object.keys(studioUtmToStripeMetadata(capture)).includes("ad_id"), false);
  });

  it("does not capture private routes or carry non-allowlisted cookie fields", () => {
    const params = new URLSearchParams("utm_source=meta&ad_id={{ad.id}}");
    assert.equal(captureStudioUtmFirstTouch(params, "/projects/private-id", "en"), null);
    const cap = readUtmFromSearchParams(params, "/pricing", "nl");
    assert.equal(cap?.ad_id, undefined);
    const parsed = parseStudioUtmCookieValue(JSON.stringify({
      captured_at: new Date().toISOString(),
      utm_source: "meta%20campaign",
      utm_content: { unexpected: "object" },
      landing_path: "/pricing?private=value",
      landing_locale: "nl",
      email: "not-an-attribution-field",
    }));
    assert.deepEqual(parsed, { captured_at: parsed?.captured_at, utm_source: "meta%20campaign" });
    assert.equal(parseStudioUtmCookieValue(JSON.stringify({
      captured_at: new Date(Date.now() - 31 * 86_400_000).toISOString(),
      utm_source: "meta",
    })), null);
  });

  it("clears the Studio campaign cookie even when session storage is blocked", (t) => {
    const removeItem = t.mock.fn((key: string) => {
      assert.equal(key, STUDIO_UTM_STORAGE_KEY);
      throw new Error("session storage blocked");
    });
    const document = { cookie: "" };
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
    try {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: { location: { protocol: "https:" }, sessionStorage: { removeItem } },
      });
      Object.defineProperty(globalThis, "document", { configurable: true, value: document });
      clearPersistedStudioUtm();
      assert.equal(removeItem.mock.callCount(), 1);
      assert.equal(document.cookie, `${STUDIO_UTM_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax; Secure`);
    } finally {
      if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
      else Reflect.deleteProperty(globalThis, "window");
      if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
      else Reflect.deleteProperty(globalThis, "document");
    }
  });
});
