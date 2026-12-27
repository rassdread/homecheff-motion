"use client";

import { useMemo } from "react";
import { useActiveTranslator } from "@/i18n/client";
import { useCanonicalActionPreview, usePremiumAnalysisPriceQuote } from "@/hooks/use-canonical-action-preview";
import { fusionWorkflowUsesIntelligence } from "@/lib/editor-fusion-workflow-credits";
import {
  quotedWizardTotal,
  resolveWizardWorkflowPriceFromIntake,
} from "@/lib/wizard-workflow-pricing";
import {
  wizardIncludedFeatureLabelKey,
  wizardMakeActionLabelKey,
} from "@/lib/wizard-user-copy";
import { studioVisual } from "@/lib/studio-visual-tokens";
import type { EditorReferenceIntakeState } from "@/types/editor-reference-role-flow";
import type { EditorFusionIntent } from "@/types/editor-instruction-studio";

type Props = {
  intake: EditorReferenceIntakeState;
  combineIntent: EditorFusionIntent;
  isAdmin?: boolean;
};

/** Unified wizard pricing — one total price, no per-step analysis/render breakdown for users. */
export function EditorWizardWorkflowPricingPanel({ intake, combineIntent, isAdmin }: Props) {
  const t = useActiveTranslator();
  const quote = usePremiumAnalysisPriceQuote(!isAdmin);
  const renderAction = fusionWorkflowUsesIntelligence(combineIntent) ? "fusion_render" : "image_generation";
  const renderPreview = useCanonicalActionPreview(renderAction, !isAdmin, renderAction);
  const price = useMemo(
    () =>
      resolveWizardWorkflowPriceFromIntake({
        intake,
        isAdmin,
        analysisUnitPrice: quote.unitPrice ?? undefined,
        analysisUnit: quote.unit ?? undefined,
        renderUnitPrice: renderPreview.preview?.requiredCredits,
      }),
    [intake, isAdmin, quote.unit, quote.unitPrice, renderPreview.preview?.requiredCredits]
  );

  if (!isAdmin && ((quote.status !== "ready" && quote.status !== "admin") || renderPreview.status !== "ready")) {
    return (
      <section
        className={`rounded-xl border border-zinc-200 px-4 py-4 text-sm ${studioVisual.editorSurface}`}
        data-testid="wizard-workflow-pricing-panel"
      >
        <p className="text-sm text-zinc-600">{t("editor.wizardPricing.priceUnavailable" as never)}</p>
      </section>
    );
  }

  if (!price) {
    return null;
  }
  const total = quotedWizardTotal(price);

  const actionLabel = t(wizardMakeActionLabelKey(combineIntent) as never);

  return (
    <section
      className={`space-y-4 rounded-xl border border-zinc-200 px-4 py-4 text-sm ${studioVisual.editorSurface}`}
      data-testid="wizard-workflow-pricing-panel"
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
          {t("editor.wizardPricing.costTitle" as never)}
        </p>
        <p className="mt-1 text-base font-semibold text-zinc-900">
          {total.kind === "admin"
            ? t("editor.wizardPricing.adminFree" as never)
            : total.kind === "hc"
              ? t("editor.wizardPricing.totalHc" as never, { count: total.count } as never)
              : total.kind === "mixed"
                ? t("editor.wizardPricing.totalMixed" as never, total as never)
                : t("editor.wizardPricing.totalCost" as never, { credits: total.total } as never)}
        </p>
        {!price.adminBypass && price.cachedAnalysesUsed > 0 ?
          <p className="mt-1 text-xs text-emerald-700">
            {t("editor.wizardPricing.cacheReuse" as never)}
          </p>
        : null}
      </div>

      <div>
        <p className="text-xs font-semibold text-zinc-700">
          {t("editor.wizardPricing.includedTitle" as never)}
        </p>
        <ul className="mt-2 space-y-1 text-xs text-zinc-700">
          {price.includedFeatures.map((feature) => (
            <li key={feature} className="flex gap-2">
              <span aria-hidden className="text-emerald-600">
                ✓
              </span>
              <span>{t(wizardIncludedFeatureLabelKey(feature) as never)}</span>
            </li>
          ))}
        </ul>
      </div>

      {isAdmin ?
        <dl className="rounded-lg border border-dashed border-zinc-200 bg-zinc-50 px-3 py-2 text-[11px] text-zinc-600">
          <div className="flex justify-between gap-2">
            <dt>{t("editor.wizardPricing.admin.analysisCredits" as never)}</dt>
            <dd>{price.analysisCredits}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>{t("editor.wizardPricing.admin.renderCredits" as never)}</dt>
            <dd>{price.renderCredits}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt>{t("editor.wizardPricing.admin.cachedAnalyses" as never)}</dt>
            <dd>{price.cachedAnalysesUsed}</dd>
          </div>
        </dl>
      : null}

      <p className="text-xs text-zinc-500" data-testid="wizard-make-button-hint">
        {total.kind === "admin"
          ? t("editor.wizardPricing.makeActionAdmin" as never, { action: actionLabel } as never)
          : total.kind === "hc"
            ? t("editor.wizardPricing.makeActionHc" as never, {
                action: actionLabel,
                count: total.count,
              } as never)
            : total.kind === "mixed"
              ? t("editor.wizardPricing.totalMixed" as never, total as never)
              : t("editor.wizardPricing.makeAction" as never, {
                  action: actionLabel,
                  credits: total.total,
                } as never)}
      </p>
    </section>
  );
}

export function formatWizardMakeButtonLabel(input: {
  t: (key: never, params?: never) => string;
  combineIntent: EditorFusionIntent;
  totalCredits: number;
  adminBypass: boolean;
  quotedUnit?: "HC" | "credits";
  analysisCredits?: number;
  renderCredits?: number;
}): string {
  const actionLabel = input.t(wizardMakeActionLabelKey(input.combineIntent) as never);
  if (input.adminBypass) {
    return input.t("editor.wizardPricing.makeActionAdmin" as never, {
      action: actionLabel,
    } as never);
  }
  if (input.quotedUnit === "HC" && (input.analysisCredits ?? 0) > 0 && (input.renderCredits ?? 0) > 0) {
    return input.t("editor.wizardPricing.totalMixed" as never, {
      hc: String(input.analysisCredits),
      credits: String(input.renderCredits),
    } as never);
  }
  if (input.quotedUnit === "HC" && (input.analysisCredits ?? 0) > 0) {
    return input.t("editor.wizardPricing.makeActionHc" as never, {
      action: actionLabel,
      count: String(input.analysisCredits),
    } as never);
  }
  return input.t("editor.wizardPricing.makeAction" as never, {
    action: actionLabel,
    credits: String(input.totalCredits),
  } as never);
}
