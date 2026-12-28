/**
 * Credit authorization flow: evaluate → reserve → (execute) → capture/refund.
 * No provider call should happen before successful reservation.
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureStudioAccount } from "@/server/studio-account/ensure-studio-account";
import { evaluateCreditPolicy } from "@/server/studio-account/studio-credit-policy";
import { resolveActionCreditCost } from "@/server/studio-account/studio-pricing-rule-service";
import { getActionCost } from "@/server/studio-account/studio-action-cost-registry";
import {
  captureStudioCredits,
  ensureStudioWallet,
  refundStudioReservation,
  reserveStudioCredits,
} from "@/server/studio-account/studio-wallet-service";
import type { StudioActionType } from "@/server/studio-account/studio-action-cost-registry";
import type { SessionUser } from "@/server/auth/session";
import {
  captureCentralHc,
  extendCentralHc,
  getCentralHcWallet,
  isHcCentralAdapterReady,
  releaseCentralHc,
  reserveCentralHc,
  resolveAuthoritativeHcForAction,
} from "@/server/studio-account/hc-central-adapter";
import {
  isStudioCentralHcSpendEnabled,
  studioActionToCentralHcAction,
  isCentralHcMandatoryAction,
} from "@/server/studio-account/studio-central-hc-spend-policy";
import { legacyStudioBalanceCoversOriginalPrice } from "@/server/studio-account/studio-legacy-spend";
import { resolveStudioSpendMeter, type StudioSpendMeter } from "@/lib/studio-spend-meter";
import { isolatedCertificationAllowed, isolatedCertificationPaidAllowed } from "@/lib/studio-fase576d-isolated-certification";

export type CreditAuthorizationPreview = {
  allowed: boolean;
  requiredCredits: number;
  confirmationRequired: boolean;
  reason: string | null;
  balanceAfter: number;
  upgradeSuggestion: string | null;
  actionType: string;
  /** Wallet the same authorization will charge. */
  meter: StudioSpendMeter;
};

async function buildPolicyEvaluation(input: {
  user: Pick<SessionUser, "id" | "email" | "role">;
  actionType: StudioActionType | string;
  overrideCredits?: number;
}) {
  const account = await ensureStudioAccount(input.user.id, input.user.email);
  const wallet = await ensureStudioWallet(input.user.id);

  let balance = wallet.balance;
  let reservedBalance = wallet.reservedBalance;
  const isolatedMeter = isolatedCertificationAllowed(input.user.email);
  const centralMandatory =
    !isolatedMeter &&
    isStudioCentralHcSpendEnabled() &&
    isHcCentralAdapterReady() &&
    isCentralHcMandatoryAction(String(input.actionType));

  if (!isolatedMeter && isStudioCentralHcSpendEnabled() && isHcCentralAdapterReady()) {
    const userRow = await prisma.user.findUnique({
      where: { id: input.user.id },
      select: { centralUserId: true },
    });
    const centralUserId = userRow?.centralUserId?.trim() || null;
    if (centralUserId) {
      try {
        const central = await getCentralHcWallet(centralUserId);
        // Only central-HC actions may be judged against the HC wallet.
        // Legacy-only actions stay on the Studio credit wallet, even when HC is available.
        if (centralMandatory) {
          balance = Number(central.availableHc ?? 0);
          reservedBalance = Number(central.reservedHc ?? 0);
        }
      } catch {
        if (centralMandatory) {
          // Fail closed: do not evaluate eligibility against empty legacy StudioWallet.
          const registry = getActionCost(input.actionType);
          const policy = evaluateCreditPolicy({
            userId: input.user.id,
            role: input.user.role,
            accountType: account.accountType,
            planId: account.studioPlan,
            planVersion: account.planVersion,
            creditPolicyVersion: account.creditPolicyVersion,
            billingStatus: account.billingStatus,
            actionType: input.actionType,
            overrideCredits: input.overrideCredits,
            resolvedCreditCost: undefined,
            resolvedReservedCostUsd: registry?.reservedCostUsd,
            resolvedService: registry?.service,
            resolvedProvider: registry?.provider,
            balance: 0,
            reservedBalance: 0,
            autoChargeSmallActions: account.autoChargeSmallActions,
            confirmAboveCredits: account.confirmAboveCredits,
          });
          return {
            account,
            wallet,
            policy: {
              ...policy,
              allowed: false,
              reason: "central_wallet_unavailable",
              requiredCredits: policy.requiredCredits,
            },
          };
        }
        // Unmapped legacy actions may still use StudioWallet if central read fails.
      }
    } else if (centralMandatory) {
      const registry = getActionCost(input.actionType);
      const policy = evaluateCreditPolicy({
        userId: input.user.id,
        role: input.user.role,
        accountType: account.accountType,
        planId: account.studioPlan,
        planVersion: account.planVersion,
        creditPolicyVersion: account.creditPolicyVersion,
        billingStatus: account.billingStatus,
        actionType: input.actionType,
        overrideCredits: input.overrideCredits,
        resolvedCreditCost: undefined,
        resolvedReservedCostUsd: registry?.reservedCostUsd,
        resolvedService: registry?.service,
        resolvedProvider: registry?.provider,
        balance: 0,
        reservedBalance: 0,
        autoChargeSmallActions: account.autoChargeSmallActions,
        confirmAboveCredits: account.confirmAboveCredits,
      });
      return {
        account,
        wallet,
        policy: {
          ...policy,
          allowed: false,
          reason: "central_identity_required",
        },
      };
    }
  }

  const dbRule = await prisma.studioPricingRule.findUnique({
    where: { actionType: input.actionType },
  });
  if (dbRule && !dbRule.active) {
    const registry = getActionCost(input.actionType);
    const policy = evaluateCreditPolicy({
      userId: input.user.id,
      role: input.user.role,
      accountType: account.accountType,
      planId: account.studioPlan,
      planVersion: account.planVersion,
      creditPolicyVersion: account.creditPolicyVersion,
      billingStatus: account.billingStatus,
      actionType: input.actionType,
      overrideCredits: input.overrideCredits,
      resolvedCreditCost: undefined,
      resolvedReservedCostUsd: registry?.reservedCostUsd,
      resolvedService: registry?.service,
      resolvedProvider: registry?.provider,
      balance,
      reservedBalance,
      autoChargeSmallActions: account.autoChargeSmallActions,
      confirmAboveCredits: account.confirmAboveCredits,
    });
    return {
      account,
      wallet,
      policy: {
        ...policy,
        allowed: false,
        reason: "action_disabled",
      },
    };
  }

  const resolved = await resolveActionCreditCost({
    actionType: input.actionType,
    planId: account.studioPlan,
    overrideCredits: input.overrideCredits,
  });
  const registry = getActionCost(input.actionType);
  const studioCreditCost = Math.max(0, Math.floor(resolved?.creditCost ?? 0));
  const legacyAvailable = Math.max(0, Math.floor(wallet.balance - wallet.reservedBalance));
  const hcAction = studioActionToCentralHcAction(String(input.actionType));
  const centralReady = isStudioCentralHcSpendEnabled() && isHcCentralAdapterReady();
  const catalogHc = centralReady && hcAction ? resolveAuthoritativeHcForAction(hcAction) : null;
  const centralUnpriced = centralReady && hcAction != null && catalogHc == null;
  const centralVoice = centralReady && hcAction === "voice_generation";
  const legacyCoversOriginalPrice =
    isolatedCertificationAllowed(input.user.email) || centralVoice || centralUnpriced
      ? false
      : legacyStudioBalanceCoversOriginalPrice(legacyAvailable, studioCreditCost);

  // Catalog rows replace the legacy credit amount. Voice does not fall back to 15 credits.
  // A mapped action with no catalog row is not converted from legacy credits into HC.
  // A server override is the already quoted total: duration, resolution, or a bundle of units.
  let resolvedCreditCost = resolved?.creditCost;
  if (centralReady && hcAction && !legacyCoversOriginalPrice && catalogHc != null) {
    if (input.overrideCredits != null && Number.isFinite(input.overrideCredits) && input.overrideCredits >= 0) {
      resolvedCreditCost = Math.floor(input.overrideCredits);
    } else {
      resolvedCreditCost = catalogHc;
    }
  }

  const spendBalance = legacyCoversOriginalPrice ? legacyAvailable : balance;
  const spendReserved = legacyCoversOriginalPrice ? 0 : reservedBalance;

  const evaluated = evaluateCreditPolicy({
    userId: input.user.id,
    role: input.user.role,
    accountType: account.accountType,
    planId: account.studioPlan,
    planVersion: account.planVersion,
    creditPolicyVersion: account.creditPolicyVersion,
    billingStatus: account.billingStatus,
    actionType: input.actionType,
    overrideCredits: input.overrideCredits,
    resolvedCreditCost,
    resolvedReservedCostUsd: resolved?.reservedCostUsd,
    resolvedService: registry?.service,
    resolvedProvider: registry?.provider,
    balance: spendBalance,
    reservedBalance: spendReserved,
    autoChargeSmallActions: account.autoChargeSmallActions,
    confirmAboveCredits: account.confirmAboveCredits,
  });
  const policy = centralUnpriced
    ? { ...evaluated, allowed: false, reason: "central_price_missing" }
    : evaluated;

  return { account, wallet, policy, legacyCoversOriginalPrice, studioCreditCost };
}

export async function previewStudioCreditAuthorization(input: {
  user: Pick<SessionUser, "id" | "email" | "role">;
  actionType: StudioActionType | string;
  projectId?: string;
  overrideCredits?: number;
}): Promise<CreditAuthorizationPreview> {
  const evaluation = await buildPolicyEvaluation(input);
  const policy = evaluation.policy;
  const legacyCoversOriginalPrice =
    "legacyCoversOriginalPrice" in evaluation && evaluation.legacyCoversOriginalPrice === true;
  const hcAction = studioActionToCentralHcAction(String(policy.actionType));
  const isolatedMeter = isolatedCertificationAllowed(input.user.email);
  const centralSpendSelected =
    !isolatedMeter &&
    isStudioCentralHcSpendEnabled() &&
    isHcCentralAdapterReady() &&
    hcAction != null &&
    !legacyCoversOriginalPrice;

  return {
    allowed: policy.allowed,
    requiredCredits: policy.requiredCredits,
    confirmationRequired: policy.confirmationRequired,
    reason: policy.reason,
    balanceAfter: policy.balanceAfter,
    upgradeSuggestion: policy.upgradeSuggestion,
    actionType: policy.actionType,
    meter: resolveStudioSpendMeter({
      role: input.user.role,
      policyReason: policy.reason,
      legacyCoversOriginalPrice,
      centralSpendSelected,
    }),
  };
}

export type CreditReservation = {
  reservationId: string;
  requiredCredits: number;
  service: string;
  provider: string;
  reservedCostUsd: number;
  marginEstimate: number;
};

export async function authorizeStudioAction(input: {
  user: Pick<SessionUser, "id" | "email" | "role">;
  actionType: StudioActionType | string;
  projectId?: string;
  confirmed?: boolean;
  overrideCredits?: number;
  metadataJson?: Record<string, unknown>;
}): Promise<
  | { ok: true; reservation: CreditReservation; adminBypass?: boolean }
  | { ok: false; code: string; message: string; preview: CreditAuthorizationPreview }
> {
  const evaluation = await buildPolicyEvaluation(input);
  const policy = evaluation.policy;
  const legacyCoversOriginalPrice =
    "legacyCoversOriginalPrice" in evaluation && evaluation.legacyCoversOriginalPrice === true;

  const hcAction = studioActionToCentralHcAction(String(policy.actionType));
  const preview: CreditAuthorizationPreview = {
    allowed: policy.allowed,
    requiredCredits: policy.requiredCredits,
    confirmationRequired: policy.confirmationRequired,
    reason: policy.reason,
    balanceAfter: policy.balanceAfter,
    upgradeSuggestion: policy.upgradeSuggestion,
    actionType: policy.actionType,
    meter: resolveStudioSpendMeter({
      role: input.user.role,
      policyReason: policy.reason,
      legacyCoversOriginalPrice,
      centralSpendSelected:
        !isolatedCertificationAllowed(input.user.email) &&
        isStudioCentralHcSpendEnabled() &&
        isHcCentralAdapterReady() &&
        hcAction != null &&
        !legacyCoversOriginalPrice,
    }),
  };

  if (!policy.allowed) {
    return {
      ok: false,
      code: policy.reason ?? "not_allowed",
      message: creditDenialMessage(policy.reason),
      preview,
    };
  }

  if (input.user.role === "admin" || policy.reason === "admin_bypass") {
    return {
      ok: true,
      adminBypass: true,
      reservation: {
        reservationId: "admin-bypass",
        requiredCredits: 0,
        service: policy.service,
        provider: policy.provider,
        reservedCostUsd: 0,
        marginEstimate: 0,
      },
    };
  }

  if (policy.confirmationRequired && !input.confirmed) {
    return {
      ok: false,
      code: "confirmation_required",
      message: "Confirmation required for this action.",
      preview,
    };
  }

  try {
    const hcAction = studioActionToCentralHcAction(String(policy.actionType));
    const useCentralHc =
      !isolatedCertificationAllowed(input.user.email) &&
      isStudioCentralHcSpendEnabled() &&
      isHcCentralAdapterReady() &&
      hcAction != null;

    if (legacyCoversOriginalPrice) {
      const { reservationId } = await reserveStudioCredits({
        userId: input.user.id,
        credits: Math.floor(policy.requiredCredits),
        service: policy.service,
        provider: policy.provider,
        projectId: input.projectId,
        reservedCostUsd: policy.reservedCostUsd,
        marginEstimate: policy.marginEstimateUsd,
        metadataJson: {
          actionType: policy.actionType,
          meter: "LEGACY_STUDIO_CREDITS",
          ...input.metadataJson,
        },
      });
      return {
        ok: true,
        reservation: {
          reservationId,
          requiredCredits: policy.requiredCredits,
          service: policy.service,
          provider: policy.provider,
          reservedCostUsd: policy.reservedCostUsd,
          marginEstimate: policy.marginEstimateUsd,
        },
      };
    }

    if (useCentralHc && Math.floor(policy.requiredCredits) <= 0) {
      return {
        ok: true,
        reservation: {
          reservationId: "central-hc-zero",
          requiredCredits: 0,
          service: policy.service,
          provider: policy.provider,
          reservedCostUsd: policy.reservedCostUsd,
          marginEstimate: policy.marginEstimateUsd,
        },
      };
    }

    if (useCentralHc) {
      const userRow = await prisma.user.findUnique({
        where: { id: input.user.id },
        select: { centralUserId: true },
      });
      const centralUserId = userRow?.centralUserId?.trim() || null;
      if (!centralUserId) {
        return {
          ok: false,
          code: "central_identity_required",
          message: "Central identity required for Studio HC spend.",
          preview,
        };
      }

      // Legacy credits that do not cover the original Studio price stay in the
      // legacy wallet. Do not pass them as a cheaper substitute for HC.
      const idempotencyKey = `studio-hc-reserve:${input.user.id}:${hcAction}:${input.projectId ?? "none"}:${Date.now()}`;
      const reserved = await reserveCentralHc({
        centralUserId,
        action: hcAction!,
        operation: "STUDIO_ACTION",
        provider: policy.provider,
        jobId: input.projectId,
        idempotencyKey,
        overrideHc: Math.floor(policy.requiredCredits),
        legacyStudioCredits: 0,
        ttlMs: hcAction === "studio_orchestrator_production" ? 15 * 60 * 1000 : undefined,
      });

      if (
        reserved &&
        typeof reserved === "object" &&
        "billed" in reserved &&
        (reserved as { billed?: string }).billed === "LEGACY_STUDIO_CREDITS"
      ) {
        return {
          ok: false,
          code: "central_hc_required",
          message: "Legacy Studio credits were not reserved and canonical HC was not reserved.",
          preview,
        };
      }

      const reservationId = extractCentralReservationId(reserved);
      if (!reservationId) {
        return {
          ok: false,
          code: "reservation_failed",
          message: "Central HC reservation missing id",
          preview,
        };
      }

      return {
        ok: true,
        reservation: {
          reservationId: `central-hc:${centralUserId}:${reservationId}`,
          requiredCredits: policy.requiredCredits,
          service: policy.service,
          provider: policy.provider,
          reservedCostUsd: policy.reservedCostUsd,
          marginEstimate: policy.marginEstimateUsd,
        },
      };
    }

    if (isolatedCertificationPaidAllowed(input.user.email)) {
      const { reservationId } = await reserveStudioCredits({
        userId: input.user.id,
        credits: Math.floor(policy.requiredCredits),
        service: policy.service,
        provider: policy.provider,
        projectId: input.projectId,
        reservedCostUsd: policy.reservedCostUsd,
        marginEstimate: policy.marginEstimateUsd,
        metadataJson: {
          actionType: policy.actionType,
          meter: "ISOLATED_CERT_WALLET",
          ...input.metadataJson,
        },
      });
      return {
        ok: true,
        reservation: {
          reservationId,
          requiredCredits: policy.requiredCredits,
          service: policy.service,
          provider: policy.provider,
          reservedCostUsd: policy.reservedCostUsd,
          marginEstimate: policy.marginEstimateUsd,
        },
      };
    }

    if (isCentralHcMandatoryAction(String(policy.actionType)) && isStudioCentralHcSpendEnabled()) {
      return {
        ok: false,
        code: "central_hc_required",
        message: "Central HC adapter is required for this action.",
        preview,
      };
    }

    const { reservationId } = await reserveStudioCredits({
      userId: input.user.id,
      credits: Math.floor(policy.requiredCredits),
      service: policy.service,
      provider: policy.provider,
      projectId: input.projectId,
      reservedCostUsd: policy.reservedCostUsd,
      marginEstimate: policy.marginEstimateUsd,
      metadataJson: {
        actionType: policy.actionType,
        ...input.metadataJson,
      },
    });

    return {
      ok: true,
      reservation: {
        reservationId,
        requiredCredits: policy.requiredCredits,
        service: policy.service,
        provider: policy.provider,
        reservedCostUsd: policy.reservedCostUsd,
        marginEstimate: policy.marginEstimateUsd,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Reservation failed";
    return {
      ok: false,
      code:
        message === "INSUFFICIENT_CREDITS" || message.includes("INSUFFICIENT")
          ? "insufficient_credits"
          : "reservation_failed",
      message,
      preview,
    };
  }
}

function extractCentralReservationId(reserved: unknown): string | null {
  if (!reserved || typeof reserved !== "object") return null;
  const row = reserved as {
    reservationId?: unknown;
    reservation?: { id?: unknown } | null;
  };
  if (typeof row.reservationId === "string" && row.reservationId.trim()) {
    return row.reservationId.trim();
  }
  if (row.reservation && typeof row.reservation === "object") {
    const id = row.reservation.id;
    if (typeof id === "string" && id.trim()) return id.trim();
  }
  return null;
}

function parseCentralHcReservation(reservationId: string): {
  centralUserId: string;
  reservationId: string;
} | null {
  if (!reservationId.startsWith("central-hc:")) return null;
  const parts = reservationId.split(":");
  if (parts.length < 3) return null;
  return { centralUserId: parts[1]!, reservationId: parts.slice(2).join(":") };
}

export async function extendStudioActionReservation(input: {
  reservationId: string;
}): Promise<{ ok: true; expiresAt: string | null; amountHc: number } | { ok: false; code: string }> {
  const central = parseCentralHcReservation(input.reservationId);
  if (!central) {
    return { ok: false, code: "RESERVATION_NOT_CENTRAL" };
  }
  try {
    const result = await extendCentralHc(central);
    return { ok: true, expiresAt: result.expiresAt, amountHc: result.amountHc };
  } catch (error) {
    return { ok: false, code: error instanceof Error ? error.message : "EXTEND_FAILED" };
  }
}

export async function captureStudioActionReservation(input: {
  userId: string;
  reservation: CreditReservation;
  projectId?: string;
  providerCostUsd?: number;
  providerCostEventId?: string;
  metadataJson?: Record<string, unknown>;
}): Promise<void> {
  if (input.reservation.reservationId === "admin-bypass" || input.reservation.reservationId === "central-hc-zero") {
    return;
  }
  if (input.reservation.requiredCredits <= 0) {
    return;
  }

  const central = parseCentralHcReservation(input.reservation.reservationId);
  if (central) {
    await captureCentralHc({
      centralUserId: central.centralUserId,
      reservationId: central.reservationId,
      idempotencyKey: `studio-hc-capture:${central.reservationId}`,
    });
    return;
  }

  await captureStudioCredits({
    userId: input.userId,
    credits: input.reservation.requiredCredits,
    reservationId: input.reservation.reservationId,
    service: input.reservation.service,
    provider: input.reservation.provider,
    projectId: input.projectId,
    providerCostUsd: input.providerCostUsd,
    reservedCostUsd: input.reservation.reservedCostUsd,
    marginEstimate: input.reservation.marginEstimate,
    metadataJson: {
      ...input.metadataJson,
      providerCostEventId: input.providerCostEventId,
    },
  });
}

export async function refundStudioActionReservation(input: {
  userId: string;
  reservation: CreditReservation;
  projectId?: string;
  failedGeneration?: boolean;
  metadataJson?: Record<string, unknown>;
}): Promise<void> {
  if (input.reservation.reservationId === "admin-bypass" || input.reservation.reservationId === "central-hc-zero") {
    return;
  }
  if (input.reservation.requiredCredits <= 0) {
    return;
  }

  const central = parseCentralHcReservation(input.reservation.reservationId);
  if (central) {
    await releaseCentralHc({
      centralUserId: central.centralUserId,
      reservationId: central.reservationId,
      idempotencyKey: `studio-hc-release:${central.reservationId}`,
    });
    return;
  }

  await refundStudioReservation({
    userId: input.userId,
    credits: input.reservation.requiredCredits,
    reservationId: input.reservation.reservationId,
    service: input.reservation.service,
    provider: input.reservation.provider,
    projectId: input.projectId,
    failedGeneration: input.failedGeneration,
    metadataJson: input.metadataJson,
  });
}

const CREDIT_DENIAL_I18N: Record<"nl" | "en", Record<string, string>> = {
  nl: {
    free_account_provider_action:
      "Voor AI-functies heb je credits nodig. Koop credits of start een abonnement.",
    insufficient_credits: "Onvoldoende Studio Credits.",
    confirmation_required: "Bevestiging vereist voor deze actie.",
    central_wallet_unavailable: "HomeCheff HC-tegoed is tijdelijk niet beschikbaar. Probeer het zo opnieuw.",
    central_identity_required: "Koppel je HomeCheff-account om HC te gebruiken.",
    central_hc_required: "Deze actie vereist HomeCheff HC (niet legacy Studio Credits).",
    central_price_missing: "Deze actie heeft nog geen centrale HC-prijs en wordt niet uitgevoerd.",
    default: "Deze actie is niet toegestaan.",
  },
  en: {
    free_account_provider_action:
      "AI features need credits. Buy credits or start a subscription.",
    insufficient_credits: "Insufficient Studio Credits.",
    confirmation_required: "Confirmation required for this action.",
    central_wallet_unavailable: "HomeCheff HC balance is temporarily unavailable. Try again shortly.",
    central_identity_required: "Link your HomeCheff account to use HC.",
    central_hc_required: "This action requires HomeCheff HC (not legacy Studio Credits).",
    central_price_missing: "This action has no central HC price yet and will not run.",
    default: "This action is not allowed.",
  },
};

export function creditDenialMessage(code: string | null, locale: "nl" | "en" = "nl"): string {
  const table = CREDIT_DENIAL_I18N[locale] ?? CREDIT_DENIAL_I18N.nl;
  return table[code ?? ""] ?? table.default;
}

export function studioCreditDeniedResponse(
  code: string,
  message: string,
  preview?: CreditAuthorizationPreview
): NextResponse {
  return NextResponse.json(
    {
      error: message,
      code,
      creditGate: true,
      preview,
    },
    { status: code === "confirmation_required" ? 402 : 403 }
  );
}

/** Helper for API routes — returns NextResponse if blocked, null if authorized. */
export async function gateStudioAction(input: {
  user: Pick<SessionUser, "id" | "email" | "role">;
  actionType: StudioActionType | string;
  projectId?: string;
  confirmed?: boolean;
  overrideCredits?: number;
}): Promise<
  | { blocked: NextResponse }
  | { authorized: true; reservation: CreditReservation; adminBypass?: boolean }
> {
  const result = await authorizeStudioAction(input);
  if (!result.ok) {
    return {
      blocked: studioCreditDeniedResponse(result.code, result.message, result.preview),
    };
  }
  return {
    authorized: true,
    reservation: result.reservation,
    adminBypass: result.adminBypass,
  };
}

/** Map action types to routes for integration tests. */
export const ACTION_TYPE_ROUTE_MAP: Record<string, string[]> = {
  ai_analysis: ["/api/studio/storyboards/[id]/analyze-vision"],
  scene_generation: ["/api/studio/storyboards/[id]/scenes/[sceneId]/images"],
  motion_render: ["/api/instant-premium/create-and-generate", "/api/animations/projects"],
  image_generation: ["/api/editor/instruction/variant"],
  fusion_render: ["/api/editor/instruction/variant"],
  publish_mp4_export: ["/api/publish/export"],
  lipsync_talking_avatar: ["/api/studio/simple/lipsync"],
};

export async function verifyLedgerMatchesWallet(userId: string): Promise<{
  ok: boolean;
  walletBalance: number;
  ledgerNet: number;
}> {
  const wallet = await prisma.studioWallet.findUnique({ where: { userId } });
  if (!wallet) {
    return { ok: true, walletBalance: 0, ledgerNet: 0 };
  }

  const entries = await prisma.studioLedgerEntry.findMany({
    where: { userId },
    select: { creditsDelta: true, actionType: true, metadataJson: true },
  });

  let net = 0;
  for (const e of entries) {
    if (e.actionType === "usage_reservation" || e.actionType === "usage_refund") {
      continue;
    }
    net += e.creditsDelta;
  }

  return {
    ok: net === wallet.balance,
    walletBalance: wallet.balance,
    ledgerNet: net,
  };
}
