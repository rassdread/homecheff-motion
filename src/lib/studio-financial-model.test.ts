import assert from "node:assert/strict";
import test from "node:test";
import {
  billedDuration,
  CODE_QUOTE_PROVIDER_USD,
  correctedProductionQuoteUsd,
  explainProviderCostGap,
  motionProviderUsd,
  retailContribution,
  scenarioMoney,
  UNVERIFIED_PACK_ASSUMPTION,
} from "@/lib/studio-financial-model";

test("motion durations round to the selected increment and the ledger gap is explained", () => {
  assert.equal(billedDuration(6.7, 5) + billedDuration(6.9, 5), 20);
  assert.equal(billedDuration(6.7, 1) + billedDuration(6.9, 1), 14);
  assert.equal(motionProviderUsd(14), 0.84);
  assert.equal(motionProviderUsd(20), 1.2);
  const gap = explainProviderCostGap();
  assert.equal(gap.unresolvedUsd, 0);
  assert.equal(gap.explainedUsd, 2.6142);
  assert.equal(correctedProductionQuoteUsd(2.3621), 1.5282);
  assert.equal(correctedProductionQuoteUsd(CODE_QUOTE_PROVIDER_USD), 1.5226);
});

test("scenario money uses the pack assumption and keeps contribution distinct from markup", () => {
  const money = scenarioMoney(
    { id: "A", customerHc: 1038, providerUsd: 2.3621, internalUsd: 0 },
    UNVERIFIED_PACK_ASSUMPTION,
  );
  assert.equal(money.retailEur, 20.72);
  const atFive = retailContribution(4.99, 2.3621, UNVERIFIED_PACK_ASSUMPTION);
  assert.equal(atFive.contributionEur > 0, true);
  assert.equal(money.contributionMargin > 0, true);
  assert.notEqual(money.contributionMargin, money.markup);
});
