import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  isBillablePremiumVisionResult,
  selectPremiumCommitDocument,
} from "./editor-vision-analysis-tier";
import { quotedWizardTotal, resolveMotionWizardWorkflowPrice, resolveWizardWorkflowPrice } from "./wizard-workflow-pricing";
import type { EditorCanvasDocument } from "@/types/homecheff-visual-editor";

function premiumDoc(overrides: Record<string, unknown> = {}): EditorCanvasDocument {
  return {
    visionV6Meta: {
      analysisTier: "premium",
      openAiPartsUsed: true,
      visionPartCount: 21,
      mergedAnalysisParts: [{ id: "part" }],
    },
    visionAnalysisRun: {
      status: "complete",
      bootstrapTimedOut: false,
    },
    ...overrides,
  } as unknown as EditorCanvasDocument;
}

test("a completed premium result with provider parts is billable", () => {
  assert.equal(isBillablePremiumVisionResult(premiumDoc()), true);
});

test("a timeout or local-only premium stamp is not billable", () => {
  assert.equal(
    isBillablePremiumVisionResult(
      premiumDoc({
        visionAnalysisRun: { status: "complete", terminalStateReason: "style_dna_timeout" },
      })
    ),
    false
  );
  assert.equal(
    isBillablePremiumVisionResult(
      premiumDoc({
        visionV6Meta: { analysisTier: "premium", openAiPartsUsed: false, visionPartCount: 0 },
      })
    ),
    false
  );
});

test("a valid pipeline result is kept when acceptance kept a non-premium provisional", () => {
  const pipeline = premiumDoc();
  const provisional = {
    visionV6Meta: { analysisTier: "basic", openAiPartsUsed: false, visionPartCount: 40 },
    visionAnalysisRun: { status: "complete", terminalStateReason: "final_weaker_than_provisional" },
  } as unknown as EditorCanvasDocument;
  const chosen = selectPremiumCommitDocument(pipeline, provisional);
  assert.equal(chosen, pipeline);
  assert.equal(selectPremiumCommitDocument(pipeline, null), pipeline);
});

test("wizard analysis prices use the server quote instead of the legacy constant", () => {
  const central = resolveWizardWorkflowPrice({
    workflowType: "character_fusion",
    referenceCount: 1,
    cachedAnalysisCount: 0,
    userIsAdmin: false,
    analysisUnitPrice: 8,
    analysisUnit: "HC",
  });
  assert.equal(central.analysisCredits, 8);
  assert.equal(central.quotedUnit, "HC");
  assert.notEqual(central.analysisCredits, 5);
  const lines = quotedWizardTotal(central);
  assert.equal(lines.kind, "hc");
  if (lines.kind === "hc") assert.equal(lines.count, String(central.totalCredits));

  const legacy = resolveWizardWorkflowPrice({
    workflowType: "character_fusion",
    referenceCount: 1,
    cachedAnalysisCount: 0,
    userIsAdmin: false,
  });
  assert.equal(legacy.analysisCredits, 5);
  assert.equal(legacy.quotedUnit, "credits");

  const motion = resolveMotionWizardWorkflowPrice({
    workflowId: "motion_ready_character",
    visionAnalysisComplete: false,
    userIsAdmin: false,
    analysisUnitPrice: 8,
    analysisUnit: "HC",
  });
  assert.equal(motion.analysisCredits, 8);
  assert.equal(motion.quotedUnit, "HC");
});

test("premium capture uses the billable document and does not capture a rejected result", () => {
  const source = readFileSync(new URL("./start-editor-image-analysis.ts", import.meta.url), "utf8");
  assert.match(source, /selectPremiumCommitDocument\(guardedResult, guardedAccepted\)/);
  assert.match(source, /isBillablePremiumVisionResult\(finalAccepted\)/);
  assert.match(
    source,
    /richEnoughToForce && \(!isPremiumRun \|\| isBillablePremiumVisionResult\(guardedResult\)\)/
  );
});

test("failure copy follows the released billing source", () => {
  const nl = readFileSync(new URL("../i18n/locales/nl.ts", import.meta.url), "utf8");
  const en = readFileSync(new URL("../i18n/locales/en.ts", import.meta.url), "utf8");
  assert.match(nl, /Je gereserveerde HC zijn vrijgegeven/);
  assert.match(en, /Your reserved HC have been released/);
  assert.match(nl, /Je credits zijn teruggezet/);
  assert.match(en, /Your credits have been refunded/);
  assert.match(nl, /nog niet bevestigd/);
  assert.match(en, /not confirmed yet/);
  const cost = readFileSync(new URL("../server/editor/editor-premium-provider-cost.ts", import.meta.url), "utf8");
  assert.match(cost, /projectId: null/);
});
