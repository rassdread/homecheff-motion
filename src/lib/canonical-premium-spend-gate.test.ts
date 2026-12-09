import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { resolveCanonicalPremiumSpendGate } from "./canonical-premium-spend-gate";
import { resolveStudioSpendMeter } from "./studio-spend-meter";

const centralWallet = {
  resolved: true,
  source: "central_hc" as const,
  spendable: 4404,
  legacyAvailable: 0,
};

const serverPrice = {
  requiredCredits: 8,
  allowed: true,
  reason: null,
  meter: "central_hc" as const,
};

test("central user with 4404 HC and 0 legacy credits follows the server price", () => {
  const gate = resolveCanonicalPremiumSpendGate({
    identityReady: true,
    wallet: centralWallet,
    preview: serverPrice,
    previewStatus: "ready",
  });
  assert.equal(gate.allowed, true);
  assert.equal(gate.requiredCredits, 8);
  assert.equal(gate.unit, "HC");
  assert.equal(gate.availability, "ready");
  assert.notEqual(gate.requiredCredits, 5);
});

test("missing user identity does not fall through to a legacy zero balance or a 5-credit price", () => {
  const gate = resolveCanonicalPremiumSpendGate({
    identityReady: false,
    wallet: { resolved: true, source: "legacy_studio_wallet", spendable: 0, legacyAvailable: 0 },
    preview: null,
    previewStatus: "idle",
  });
  assert.equal(gate.allowed, false);
  assert.equal(gate.availability, "loading");
  assert.equal(gate.unit, null);
  assert.equal(gate.requiredCredits, 0);
});

test("insufficient central HC stays on the central price and unit", () => {
  const gate = resolveCanonicalPremiumSpendGate({
    identityReady: true,
    wallet: { ...centralWallet, spendable: 7 },
    preview: { ...serverPrice, allowed: false, reason: "insufficient_credits" },
    previewStatus: "ready",
  });
  assert.equal(gate.allowed, false);
  assert.equal(gate.reason, "no_credits");
  assert.equal(gate.requiredCredits, 8);
  assert.equal(gate.unit, "HC");
});

test("legacy user with enough legacy credits keeps the legacy price and unit", () => {
  const gate = resolveCanonicalPremiumSpendGate({
    identityReady: true,
    wallet: {
      resolved: true,
      source: "legacy_studio_wallet",
      spendable: 10,
      legacyAvailable: 10,
    },
    preview: { requiredCredits: 5, allowed: true, reason: null, meter: "legacy_credits" },
    previewStatus: "ready",
  });
  assert.equal(gate.allowed, true);
  assert.equal(gate.requiredCredits, 5);
  assert.equal(gate.unit, "credits");
});

test("admin exemption does not require a balance or a preview", () => {
  const gate = resolveCanonicalPremiumSpendGate({
    identityReady: true,
    isAdmin: true,
    wallet: null,
    preview: null,
    previewStatus: "idle",
  });
  assert.equal(gate.allowed, true);
  assert.equal(gate.reason, "admin_bypass");
  assert.equal(gate.requiredCredits, 0);
  assert.equal(gate.adminTestLabel, "Admin test — geen credits");
});

test("an unresolved central wallet is unavailable instead of a fictional zero balance", () => {
  const gate = resolveCanonicalPremiumSpendGate({
    identityReady: true,
    wallet: { resolved: true, source: "unavailable", spendable: null, legacyAvailable: 0 },
    preview: serverPrice,
    previewStatus: "ready",
  });
  assert.equal(gate.allowed, false);
  assert.equal(gate.availability, "unavailable");
  assert.equal(gate.unit, null);
});

test("a missing or stale pricing preview blocks the paid action", () => {
  const missing = resolveCanonicalPremiumSpendGate({
    identityReady: true,
    wallet: centralWallet,
    preview: null,
    previewStatus: "error",
  });
  const stale = resolveCanonicalPremiumSpendGate({
    identityReady: true,
    wallet: centralWallet,
    preview: { requiredCredits: 8, allowed: true, reason: null },
    previewStatus: "ready",
  });
  const loading = resolveCanonicalPremiumSpendGate({
    identityReady: true,
    wallet: centralWallet,
    preview: serverPrice,
    previewStatus: "loading",
  });
  assert.equal(missing.allowed, false);
  assert.equal(missing.availability, "unavailable");
  assert.equal(stale.allowed, false);
  assert.equal(stale.availability, "unavailable");
  assert.equal(loading.allowed, false);
  assert.equal(loading.availability, "loading");
});

test("a balance change during the editor session updates eligibility", () => {
  const before = resolveCanonicalPremiumSpendGate({
    identityReady: true,
    wallet: centralWallet,
    preview: serverPrice,
    previewStatus: "ready",
  });
  const after = resolveCanonicalPremiumSpendGate({
    identityReady: true,
    wallet: { ...centralWallet, spendable: 0 },
    preview: { ...serverPrice, allowed: false, reason: "insufficient_credits" },
    previewStatus: "ready",
  });
  assert.equal(before.allowed, true);
  assert.equal(after.allowed, false);
  assert.equal(after.requiredCredits, before.requiredCredits);
  assert.equal(after.unit, "HC");
});

test("the displayed price is the preview price, including when the local spendable is still high", () => {
  const gate = resolveCanonicalPremiumSpendGate({
    identityReady: true,
    wallet: centralWallet,
    preview: { ...serverPrice, allowed: false, reason: "action_disabled", requiredCredits: 8 },
    previewStatus: "ready",
  });
  assert.equal(gate.allowed, false);
  assert.equal(gate.requiredCredits, 8);
  assert.equal(gate.unit, "HC");
});

test("spend meter follows admin, then legacy coverage, then central HC", () => {
  assert.equal(
    resolveStudioSpendMeter({
      role: "admin",
      legacyCoversOriginalPrice: false,
      centralSpendSelected: true,
    }),
    "admin_exempt"
  );
  assert.equal(
    resolveStudioSpendMeter({
      policyReason: "admin_bypass",
      legacyCoversOriginalPrice: false,
      centralSpendSelected: true,
    }),
    "admin_exempt"
  );
  assert.equal(
    resolveStudioSpendMeter({
      role: "user",
      legacyCoversOriginalPrice: true,
      centralSpendSelected: false,
    }),
    "legacy_credits"
  );
  assert.equal(
    resolveStudioSpendMeter({
      role: "user",
      legacyCoversOriginalPrice: false,
      centralSpendSelected: true,
    }),
    "central_hc"
  );
});

test("instruction studio passes the signed-in user into the credit check", () => {
  const source = readFileSync(
    new URL("../components/editor/editor-instruction-studio-workspace.tsx", import.meta.url),
    "utf8"
  );
  assert.match(source, /userId,/);
  assert.doesNotMatch(source, /userId:\s*null/);
  assert.doesNotMatch(source, /userId=\{null\}/);
  const hook = readFileSync(new URL("../hooks/use-editor-vision-analysis-run.ts", import.meta.url), "utf8");
  assert.doesNotMatch(hook, /PREMIUM_VISION_ANALYSIS_HC_TARGET/);
  assert.match(hook, /resolveCanonicalPremiumSpendGate/);
});

test("Dutch and English premium labels use a dynamic HC price", () => {
  const nl = readFileSync(new URL("../i18n/locales/nl.ts", import.meta.url), "utf8");
  const en = readFileSync(new URL("../i18n/locales/en.ts", import.meta.url), "utf8");
  assert.match(nl, /"editor\.visionAnalysis\.premiumAnalyzeWithHc": "Uitgebreid analyseren — \{count\} HC"/);
  assert.match(en, /"editor\.visionAnalysis\.premiumAnalyzeWithHc": "Extended analysis — \{count\} HC"/);
  assert.doesNotMatch(nl, /premiumAnalyzeWithHc": "[^"]*8/);
  assert.doesNotMatch(en, /premiumAnalyzeWithHc": "[^"]*8/);
  const panel = readFileSync(
    new URL("../components/editor/editor-vision-parts-panel.tsx", import.meta.url),
    "utf8"
  );
  assert.match(panel, /premiumAnalyzeWithHc/);
  assert.match(panel, /premiumPriceUnavailable/);
});
