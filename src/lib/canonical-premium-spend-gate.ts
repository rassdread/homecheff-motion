import type { PremiumVisionAnalysisGateResult } from "@/lib/editor-vision-analysis-tier";
import type { StudioSpendMeter } from "@/lib/studio-spend-meter";

export type CanonicalWalletView = {
  resolved: boolean;
  source: "central_hc" | "legacy_studio_wallet" | "unavailable";
  spendable: number | null;
  legacyAvailable: number;
};

export type CanonicalActionPreview = {
  requiredCredits: number;
  allowed: boolean;
  reason: string | null;
  meter?: StudioSpendMeter;
};

export type CanonicalPreviewStatus = "idle" | "loading" | "ready" | "error";

export type CanonicalPremiumSpendGate = PremiumVisionAnalysisGateResult & {
  availability: "loading" | "unavailable" | "ready";
  unit: "HC" | "credits" | null;
};

function blocked(
  availability: CanonicalPremiumSpendGate["availability"],
  reason: PremiumVisionAnalysisGateResult["reason"]
): CanonicalPremiumSpendGate {
  return {
    allowed: false,
    reason,
    requiredCredits: 0,
    availability,
    unit: null,
  };
}

/**
 * Follow the server preview. A missing preview, an unresolved wallet, or a
 * meter that does not match the wallet is not treated as a zero balance.
 */
export function resolveCanonicalPremiumSpendGate(input: {
  identityReady: boolean;
  isAdmin?: boolean;
  wallet: CanonicalWalletView | null;
  preview: CanonicalActionPreview | null;
  previewStatus: CanonicalPreviewStatus;
}): CanonicalPremiumSpendGate {
  if (input.isAdmin) {
    return {
      allowed: true,
      reason: "admin_bypass",
      adminTestLabel: "Admin test — geen credits",
      requiredCredits: 0,
      availability: "ready",
      unit: null,
    };
  }

  if (!input.identityReady || input.previewStatus === "idle" || input.previewStatus === "loading") {
    return blocked("loading", "unavailable");
  }

  const preview = input.preview;
  if (input.previewStatus === "error" || !preview || !preview.meter) {
    return blocked("unavailable", "unavailable");
  }

  if (preview.meter === "admin_exempt" || preview.reason === "admin_bypass") {
    return {
      allowed: true,
      reason: "admin_bypass",
      adminTestLabel: "Admin test — geen credits",
      requiredCredits: 0,
      availability: "ready",
      unit: null,
    };
  }

  const wallet = input.wallet;
  if (!wallet?.resolved || wallet.source === "unavailable" || wallet.spendable == null) {
    return blocked("unavailable", "unavailable");
  }

  if (preview.meter === "central_hc" && wallet.source !== "central_hc") {
    return blocked("unavailable", "unavailable");
  }
  if (preview.meter === "legacy_credits" && wallet.source === "central_hc") {
    return blocked("unavailable", "unavailable");
  }

  const unit = preview.meter === "central_hc" ? "HC" : "credits";
  const available =
    preview.meter === "legacy_credits" ? wallet.legacyAvailable : wallet.spendable;
  const requiredCredits = preview.requiredCredits;
  if (preview.allowed && available >= requiredCredits) {
    return {
      allowed: true,
      reason: "credits_available",
      requiredCredits,
      availability: "ready",
      unit,
    };
  }
  return {
    allowed: false,
    reason: requiredCredits > 0 ? "no_credits" : "unavailable",
    requiredCredits,
    availability: "ready",
    unit,
  };
}
