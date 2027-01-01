import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { hcForContribution, netEurPerHc } from "./image-edit-commercial";
import {
  classifyCustomerAction,
  publicPricingMentionsClosedRates,
  scanCustomerPricingCoverage,
} from "./studio-customer-pricing-coverage";
import { activeActionHc, quoteMotionProjectHc } from "./studio-production-price-catalog";
import { STUDIO_INTRO_HC_CATALOG } from "./studio-intro-pricing-catalog";
import { customerChatBudgetFor } from "./studio-customer-chat-budget";

const ROOT = process.cwd();
const introOn = { STUDIO_INTRO_PRICING_V567C: "on" };

function withIntro<T>(fn: () => T): T {
  const previous = process.env.STUDIO_INTRO_PRICING_V567C;
  process.env.STUDIO_INTRO_PRICING_V567C = "on";
  try {
    return fn();
  } finally {
    if (previous == null) delete process.env.STUDIO_INTRO_PRICING_V567C;
    else process.env.STUDIO_INTRO_PRICING_V567C = previous;
  }
}

test("assistant interpretation stays on the chat budget and OCR uses the inventory rate", () => {
  withIntro(() => {
    assert.equal(classifyCustomerAction("assistant_interpret").classification, "chat_budget");
    assert.equal(activeActionHc("assistant_interpret"), 0);
    assert.equal(classifyCustomerAction("ocr_scan").classification, "paid");
    assert.equal(activeActionHc("ocr_scan"), 3);
    assert.equal(customerChatBudgetFor("creator").monthlyUsd, 2);
    assert.equal(customerChatBudgetFor("pro").monthlyUsd, 8);
  });
  const net = netEurPerHc({
    packEur: 19.99,
    packHc: 1000,
    vatRate: 0.21,
    cardPercent: 0.015,
    cardFixedEur: 0.25,
  });
  assert.equal(
    STUDIO_INTRO_HC_CATALOG.ocr_scan,
    hcForContribution({ providerUsd: 0.012, usdToEur: 0.9366, netEurPerHc: net, contributionMargin: 0.65 }),
  );
  void introOn;
});

test("assistant interpret does not debit HC and OCR stays a billed provider scan", () => {
  const interpret = readFileSync(join(ROOT, "src/app/api/assistant/interpret/route.ts"), "utf8");
  assert.match(interpret, /reserveCustomerLlmBudget/);
  assert.match(interpret, /hcConsumed: 0/);
  assert.doesNotMatch(interpret, /runBilledProviderRoute/);
  const chat = readFileSync(join(ROOT, "src/app/api/studio/customer-interpretation/route.ts"), "utf8");
  assert.match(chat, /hcConsumed: 0/);
  const ocr = readFileSync(join(ROOT, "src/app/api/instant-premium/images/[imageId]/detect-text/route.ts"), "utf8");
  assert.match(ocr, /actionType: "ocr_scan"/);
  assert.match(ocr, /unitCostUsd: 0.012/);
});

test("every reachable customer action has an explicit price class", () => {
  withIntro(() => {
    const coverage = scanCustomerPricingCoverage(ROOT);
    assert.equal(coverage.unpriced.length, 0, coverage.unpriced.join(", "));
    assert.ok(coverage.routes.length > 100);
    assert.equal(coverage.actions.find((row) => row.action === "assistant_interpret")?.classification, "chat_budget");
    assert.equal(coverage.actions.find((row) => row.action === "ocr_scan")?.hc, 3);
    assert.equal(coverage.actions.find((row) => row.action === "studio_orchestrator_production")?.classification, "bundle");
    assert.equal(coverage.actions.find((row) => row.action === "publish_mp4_export")?.classification, "zero_hc");
    assert.equal(coverage.presets.length, 70);
    assert.equal(coverage.presets.find((row) => row.id === "street_interview")?.hc, 287);
    assert.equal(coverage.presets.find((row) => row.id === "business-series-guest")?.classification, "unavailable");
    const billed = coverage.routes.filter((route) => route.billed);
    assert.ok(billed.length >= 20);
    for (const route of billed) {
      assert.ok(route.classifications.length > 0, route.route);
      for (const row of route.classifications) {
        assert.ok(["zero_hc", "chat_budget", "paid", "bundle", "unavailable"].includes(row.classification), route.route);
        if (row.classification === "paid") assert.ok((row.hc ?? 0) > 0, `${route.route}:${row.action}`);
      }
    }
  });
});

test("motion and bulk quotes keep the catalog total instead of one flattened unit", () => {
  withIntro(() => {
    assert.equal(quoteMotionProjectHc({ resolution: "720p", durationSeconds: 5, transitions: 1 }), 55);
    assert.equal(quoteMotionProjectHc({ resolution: "1080p", durationSeconds: 5, transitions: 1 }), 62);
    assert.equal(quoteMotionProjectHc({ resolution: "1080p", durationSeconds: 8, transitions: 1 }), 79);
    assert.equal(quoteMotionProjectHc({ resolution: "1080p", durationSeconds: 5, transitions: 2 }), 124);
  });
  const auth = readFileSync(join(ROOT, "src/server/studio-account/studio-credit-authorization.ts"), "utf8");
  assert.match(auth, /input\.overrideCredits >= 0/);
  const bulk = readFileSync(join(ROOT, "src/app/api/editor/instruction/variant/bulk/route.ts"), "utf8");
  assert.match(bulk, /activeActionHc\("image_generation"\)/);
});

test("public pricing lists the closed OCR and chat-budget rates", () => {
  const page = readFileSync(join(ROOT, "src/app/pricing/page.tsx"), "utf8");
  assert.equal(publicPricingMentionsClosedRates(page), true);
});
