"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useActiveTranslator } from "@/i18n/client";
import { clearAllEditorProjectIsolationState } from "@/lib/editor-project-isolation";
import { useCanonicalActionPreview } from "@/hooks/use-canonical-action-preview";
import { useStudioWalletSummary } from "@/hooks/use-studio-wallet-summary";
import { resolveCanonicalPremiumSpendGate } from "@/lib/canonical-premium-spend-gate";
import { PREMIUM_VISION_ANALYSIS_ACTION } from "@/lib/editor-premium-vision-credits";
import type { EditorCanvasDocument } from "@/types/homecheff-visual-editor";

type Props = {
  document: EditorCanvasDocument;
  onDocumentChange: (document: EditorCanvasDocument) => void;
  /** Preferred: shared hook entry for premium deep-analyze. */
  onRunPremiumAnalysis?: () => Promise<unknown>;
  /** Called before navigating away for a fresh project. */
  onNewProject?: () => void;
  isAdmin?: boolean;
  userId?: string | null;
  compact?: boolean;
  className?: string;
};

export function EditorProjectIsolationControls({
  document,
  onDocumentChange: _onDocumentChange,
  onRunPremiumAnalysis,
  onNewProject,
  isAdmin = false,
  userId = null,
  compact = false,
  className = "",
}: Props) {
  const t = useActiveTranslator();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const wallet = useStudioWalletSummary(Boolean(userId));
  const pricePreview = useCanonicalActionPreview(
    PREMIUM_VISION_ANALYSIS_ACTION,
    Boolean(userId) && !isAdmin,
    `${wallet.resolved}:${wallet.canonicalSource}:${wallet.canonicalSpendable}`
  );
  const premiumGate = useMemo(
    () =>
      resolveCanonicalPremiumSpendGate({
        identityReady: Boolean(userId),
        isAdmin,
        wallet: {
          resolved: wallet.resolved,
          source: wallet.canonicalSource,
          spendable: wallet.canonicalSpendable,
          legacyAvailable: wallet.canonical.legacyStudioAvailable,
        },
        preview: pricePreview.preview,
        previewStatus: pricePreview.status,
      }),
    [
      isAdmin,
      pricePreview.preview,
      pricePreview.status,
      userId,
      wallet.canonical.legacyStudioAvailable,
      wallet.canonicalSource,
      wallet.canonicalSpendable,
      wallet.resolved,
    ]
  );
  const premiumUnit = premiumGate.unit;
  const premiumPriceReady = premiumGate.availability === "ready" && premiumUnit != null;
  const premiumAdmin = Boolean(premiumGate.adminTestLabel);
  const premiumPriceKey =
    premiumUnit === "HC"
      ? "editor.visionAnalysis.premiumAnalyzeWithHc"
      : "editor.visionAnalysis.premiumAnalyzeWithCredits";
  const premiumHintKey =
    premiumUnit === "HC"
      ? "editor.visionAnalysis.premiumAnalyzeHintWithHc"
      : "editor.visionAnalysis.premiumAnalyzeHintWithCredits";

  const handleNewProject = () => {
    clearAllEditorProjectIsolationState(document.sessionId, document.instructionStudioState?.hcProjectId);
    if (onNewProject) {
      onNewProject();
      return;
    }
    router.push("/editor/start");
  };

  const handlePremiumAnalyze = async () => {
    if (!premiumGate.allowed || !onRunPremiumAnalysis) {
      return;
    }
    setBusy(true);
    try {
      await onRunPremiumAnalysis();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <button
        type="button"
        disabled={busy}
        onClick={handleNewProject}
        className={`rounded-full border border-zinc-200 bg-white font-semibold text-zinc-800 shadow-sm hover:bg-zinc-50 disabled:opacity-60 ${
          compact ? "px-3 py-1 text-xs" : "px-4 py-2 text-sm"
        }`}
        title={t("editor.isolation.newProjectHint" as never)}
      >
        {t("editor.isolation.newProject" as never)}
      </button>
      {onRunPremiumAnalysis ? (
        <button
          type="button"
          disabled={busy || !document.backgroundUrl?.trim() || !premiumGate.allowed}
          onClick={() => void handlePremiumAnalyze()}
          className={`rounded-full border border-violet-200 bg-violet-50 font-semibold text-violet-900 hover:bg-violet-100 disabled:opacity-60 ${
            compact ? "px-3 py-1 text-xs" : "px-4 py-2 text-sm"
          }`}
          title={
            premiumAdmin
              ? t("editor.visionAnalysis.premiumAnalyze" as never)
              : premiumPriceReady
                ? t(premiumHintKey as never, { count: premiumGate.requiredCredits })
                : t("editor.visionAnalysis.premiumPriceUnavailable" as never)
          }
          data-testid="editor-isolation-premium-analyze-button"
        >
          {busy
            ? t("editor.visionAnalysis.premiumAnalyzeInProgress" as never)
            : premiumAdmin
              ? t("editor.visionAnalysis.premiumAnalyze" as never)
              : premiumPriceReady
                ? t(premiumPriceKey as never, { count: premiumGate.requiredCredits })
                : t("editor.visionAnalysis.premiumPriceUnavailable" as never)}
        </button>
      ) : null}
    </div>
  );
}
