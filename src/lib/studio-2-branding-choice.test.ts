import assert from "node:assert/strict";
import test from "node:test";
import {
  applyBrandingUpgrade,
  brandingUpgradeCharge,
  customerMayDownloadClean,
  persistBrandingChoice,
  quoteBrandingChoice,
  readStoredBrandingChoice,
  visibleLayers,
} from "@/lib/studio-2-branding-choice";
import { studioPromoTerms } from "@/lib/studio-2-reuse";

const scenarios = [
  { id: "bakkerij", originalHc: 240, logo: true, subtitle: true, endCard: true },
  { id: "restaurant", originalHc: 240, logo: true, subtitle: true, endCard: true },
  { id: "kapper", originalHc: 180, logo: true, subtitle: false, endCard: true },
  { id: "creatief", originalHc: 300, logo: true, subtitle: true, endCard: true },
  { id: "presentatie", originalHc: 200, logo: false, subtitle: true, endCard: true },
] as const;

test("branding discount stays inactive and customer prices stay equal until a definitive rate exists", () => {
  assert.equal(studioPromoTerms().active, false);
  assert.equal(studioPromoTerms().discountPercent, 0);
  for (const scenario of scenarios) {
    const branded = quoteBrandingChoice({ originalHc: scenario.originalHc, studioCredit: true });
    const clean = quoteBrandingChoice({ originalHc: scenario.originalHc, studioCredit: false });
    assert.equal(branded.discountPercent, 0);
    assert.equal(branded.finalHc, scenario.originalHc);
    assert.equal(clean.finalHc, scenario.originalHc);
    assert.equal(branded.proposalPercent, 10);
    assert.equal(branded.creditText, "Gemaakt met HomeCheff Studio");
  }
});

test("each customer scenario keeps logo, subtitles and end card when Studio branding is off", () => {
  for (const scenario of scenarios) {
    const layers = visibleLayers({
      studioCredit: false,
      customerLogo: scenario.logo,
      productMaker: true,
      subtitle: scenario.subtitle,
      commercialCta: true,
      endCard: scenario.endCard,
    });
    assert.equal(layers["studio-credit"], false);
    assert.equal(layers["customer-logo"], scenario.logo);
    assert.equal(layers.subtitle, scenario.subtitle);
    assert.equal(layers["end-card"], scenario.endCard);
    assert.equal(layers["commercial-cta"], true);
  }
});

test("a branded purchase cannot download the clean export until the upgrade is paid", () => {
  const stored = persistBrandingChoice({
    projectId: "bakkerij",
    versionId: "v1",
    studioCredit: true,
    discountHcEnjoyed: 0,
    brandingUpgraded: false,
  });
  assert.equal(customerMayDownloadClean(stored), false);
  const reopened = readStoredBrandingChoice(stored, "bakkerij", "v1");
  assert.equal(reopened.studioCredit, true);
  assert.equal(readStoredBrandingChoice({}, "bakkerij", "v1").studioCredit, false);
  assert.equal(customerMayDownloadClean(reopened), false);
  const upgrade = brandingUpgradeCharge(reopened);
  assert.equal(upgrade.allowed, true);
  assert.equal(upgrade.chargeHc, 0);
  assert.equal(upgrade.regenerate, false);
  const upgraded = applyBrandingUpgrade(reopened);
  assert.equal(upgraded.brandingUpgraded, true);
  assert.equal(customerMayDownloadClean(upgraded), true);
});

test("an unbranded purchase keeps the clean download", () => {
  const choice = persistBrandingChoice({
    projectId: "restaurant",
    versionId: "v2",
    studioCredit: false,
    discountHcEnjoyed: 0,
    brandingUpgraded: false,
  });
  assert.equal(customerMayDownloadClean(choice), true);
});
