/**
 * Stripe billing preparation — checkout only when Stripe price IDs are configured.
 */

import { prisma } from "@/lib/prisma";
import {
  getStripeClient,
  assertStripeSecretKeyConfigured,
  assertConfiguredStripePriceMatchesKeyMode,
  getStripeSecretKeyMode,
} from "@/lib/stripe-server";
import { isStripeCheckoutSessionIdMatchingMode } from "@/lib/stripe-mode";
import { ensureStudioAccount } from "@/server/studio-account/ensure-studio-account";
import {
  getStudioCreditPackBySlug,
  totalPackCredits,
  resolvePackStripePriceId,
} from "@/server/studio-account/studio-credit-pack-service";
import {
  getStudioSubscriptionPlanBySlug,
  resolvePlanStripePriceId,
} from "@/server/studio-account/studio-subscription-plan-service";
import { type StudioPlanId } from "@/server/studio-account/studio-plan-config";
import type { SubscriptionBillingInterval } from "@/lib/studio-subscription-billing";
import {
  applyPostCheckoutPromoBenefits,
  getPromoCodeStripeId,
  validatePromoCode,
} from "@/server/studio-account/studio-promo-code-service";
import { grantStudioCredits } from "@/server/studio-account/studio-wallet-service";
import { grantCentralPackHc, isHcCentralAdapterReady } from "@/server/studio-account/hc-central-adapter";
import { isStudioCentralHcSpendEnabled } from "@/server/studio-account/studio-central-hc-spend-policy";
import { studioPackHcGrant } from "@/lib/studio-hc-pack-catalog";
import { updateStudioAccountPlan } from "@/server/studio-account/ensure-studio-account";
import { applySubscriptionCancellationPolicy } from "@/server/studio-account/studio-credit-policy";
import type Stripe from "stripe";
import {
  studioUtmToStripeMetadata,
  type StudioUtmCapture,
} from "@/lib/acquisition/utm-persistence";

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export async function isStripeCheckoutAvailable(): Promise<boolean> {
  if (!isStripeConfigured()) {
    return false;
  }
  const plans = await getStudioSubscriptionPlanBySlug("creator");
  const packs = await getStudioCreditPackBySlug("pack_500");
  const hasPlan = plans ? resolvePlanStripePriceId(plans) : null;
  const hasPack = packs ? resolvePackStripePriceId(packs) : null;
  return Boolean(hasPlan || hasPack);
}

async function ensureStripeCustomer(userId: string, email: string): Promise<string> {
  const account = await ensureStudioAccount(userId, email);
  if (account.stripeCustomerId) {
    return account.stripeCustomerId;
  }

  assertStripeSecretKeyConfigured();
  const stripe = getStripeClient();
  const customer = await stripe.customers.create({
    email,
    metadata: { userId },
  });

  await prisma.studioAccount.update({
    where: { userId },
    data: { stripeCustomerId: customer.id },
  });

  return customer.id;
}

export async function createSubscriptionCheckout(input: {
  userId: string;
  email: string;
  planId: StudioPlanId;
  billingInterval?: SubscriptionBillingInterval;
  successUrl: string;
  cancelUrl: string;
  promoCode?: string;
  locale?: "nl" | "en";
  /** First-touch marketing UTMs (separate from affiliate). */
  acquisitionUtm?: StudioUtmCapture | null;
}): Promise<{ sessionId: string; url: string; promoPreview?: unknown } | { error: string }> {
  if (!isStripeConfigured()) {
    return { error: "Stripe is not configured." };
  }

  const plan = await getStudioSubscriptionPlanBySlug(input.planId);
  if (!plan || !plan.isActive) {
    return { error: `Unknown or inactive plan ${input.planId}.` };
  }

  const billingInterval: SubscriptionBillingInterval = input.billingInterval ?? "monthly";
  const basePrice =
    billingInterval === "yearly"
      ? (plan.yearlyPriceEur ?? 0)
      : (plan.monthlyPriceEur ?? 0);
  let promoPreview;
  let adjustedPrice = basePrice;
  let stripePromotionCodeId: string | null = null;

  if (input.promoCode) {
    const validation = await validatePromoCode({
      code: input.promoCode,
      userId: input.userId,
      checkoutType: "subscription",
      planSlug: plan.slug,
      billingInterval,
      basePriceEur: basePrice,
      locale: input.locale,
    });
    if (!validation.valid) {
      return { error: validation.reason ?? "Invalid promo code." };
    }
    promoPreview = validation;
    stripePromotionCodeId =
      validation.stripePromotionCodeId ?? (await getPromoCodeStripeId(input.promoCode));
    if (!stripePromotionCodeId) {
      if (validation.adjustedPriceEur != null) {
        adjustedPrice = validation.adjustedPriceEur;
      } else if (validation.subscriptionDiscountPercent) {
        adjustedPrice = Math.max(0, basePrice * (1 - validation.subscriptionDiscountPercent / 100));
      }
    }
  }

  const priceId = resolvePlanStripePriceId(plan, billingInterval);
  const customerId = await ensureStripeCustomer(input.userId, input.email);
  const stripe = getStripeClient();
  const stripeInterval = billingInterval === "yearly" ? "year" : "month";

  if (priceId && (input.planId === "creator" || input.planId === "pro" || input.planId === "studio")) {
    const { stripeAmountMatchesPublishedCatalog, SUBSCRIPTION_CHECKOUT_PRICE_MISMATCH } = await import(
      "@/lib/studio-subscription-checkout-guard"
    );
    const stripePrice = await stripe.prices.retrieve(priceId);
    if (!stripeAmountMatchesPublishedCatalog({
      plan: input.planId,
      interval: billingInterval,
      stripeUnitAmount: stripePrice.unit_amount,
    })) {
      return {
        error: `${SUBSCRIPTION_CHECKOUT_PRICE_MISMATCH}: de getoonde catalogusprijs komt niet overeen met de actieve Stripe-prijs. Nieuwe abonnementen blijven dicht tot de eigenaar de tarieven gelijkzet.`,
      };
    }
  }

  const useStripePromo = Boolean(stripePromotionCodeId && priceId);
  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = useStripePromo
    ? [{ price: priceId!, quantity: 1 }]
    : adjustedPrice < basePrice && adjustedPrice >= 0
      ? [
          {
            price_data: {
              currency: "eur",
              product_data: { name: `${plan.name} subscription (${billingInterval})` },
              unit_amount: Math.round(adjustedPrice * 100),
              recurring: { interval: stripeInterval },
            },
            quantity: 1,
          },
        ]
      : priceId
        ? [{ price: priceId!, quantity: 1 }]
        : [];

  if (lineItems.length === 0) {
    return {
      error: `Stripe ${billingInterval} price not configured for plan ${input.planId}.`,
    };
  }

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: "subscription",
    line_items: lineItems,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    allow_promotion_codes: !input.promoCode,
    ...(stripePromotionCodeId
      ? { discounts: [{ promotion_code: stripePromotionCodeId }] }
      : {}),
    metadata: {
      userId: input.userId,
      planId: input.planId,
      billingInterval,
      type: "subscription",
      ...(input.promoCode ? { promoCode: input.promoCode.trim().toUpperCase() } : {}),
      ...(stripePromotionCodeId ? { stripePromotionCodeId } : {}),
      ...studioUtmToStripeMetadata(input.acquisitionUtm),
    },
  });

  if (!session.url) {
    return { error: "Failed to create checkout session." };
  }

  return { sessionId: session.id, url: session.url, promoPreview };
}

export async function createCreditPackCheckout(input: {
  userId: string;
  email: string;
  packId: string;
  successUrl: string;
  cancelUrl: string;
  promoCode?: string;
  locale?: "nl" | "en";
  /** First-touch marketing UTMs (separate from affiliate). */
  acquisitionUtm?: StudioUtmCapture | null;
}): Promise<{ sessionId: string; url: string; promoPreview?: unknown } | { error: string }> {
  if (!isStripeConfigured()) {
    return { error: "Stripe is not configured." };
  }

  const pack = await getStudioCreditPackBySlug(input.packId);
  if (!pack || !pack.active) {
    return { error: "Unknown credit pack." };
  }

  let promoPreview;
  let adjustedPrice = pack.priceEur;
  let stripePromotionCodeId: string | null = null;
  if (input.promoCode) {
    const validation = await validatePromoCode({
      code: input.promoCode,
      userId: input.userId,
      checkoutType: "credit_pack",
      packSlug: pack.slug,
      basePriceEur: pack.priceEur,
      locale: input.locale,
    });
    if (!validation.valid) {
      return { error: validation.reason ?? "Invalid promo code." };
    }
    promoPreview = validation;
    stripePromotionCodeId =
      validation.stripePromotionCodeId ?? (await getPromoCodeStripeId(input.promoCode));
    if (!stripePromotionCodeId && validation.adjustedPriceEur != null) {
      adjustedPrice = validation.adjustedPriceEur;
    }
  }

  const priceId = resolvePackStripePriceId(pack);
  const customerId = await ensureStripeCustomer(input.userId, input.email);
  const stripe = getStripeClient();
  const keyMode = getStripeSecretKeyMode();
  const totalCredits = studioPackHcGrant(pack.slug) ?? totalPackCredits(pack);

  if (priceId) {
    try {
      await assertConfiguredStripePriceMatchesKeyMode(priceId);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Stripe mode mismatch.";
      return { error: message };
    }
  }

  const useStripePromo = Boolean(stripePromotionCodeId && priceId);
  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = useStripePromo
    ? [{ price: priceId!, quantity: 1 }]
    : adjustedPrice < pack.priceEur
      ? [
          {
            price_data: {
              currency: "eur",
              product_data: { name: pack.name },
              unit_amount: Math.round(adjustedPrice * 100),
            },
            quantity: 1,
          },
        ]
      : priceId
        ? [{ price: priceId!, quantity: 1 }]
        : [
            {
              price_data: {
                currency: "eur",
                product_data: { name: pack.name },
                unit_amount: Math.round(pack.priceEur * 100),
              },
              quantity: 1,
            },
          ];

  if (lineItems.length === 0) {
    return { error: `Stripe price not configured for pack ${input.packId}.` };
  }

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: "payment",
    line_items: lineItems,
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    allow_promotion_codes: !input.promoCode,
    ...(stripePromotionCodeId
      ? { discounts: [{ promotion_code: stripePromotionCodeId }] }
      : {}),
    metadata: {
      userId: input.userId,
      packId: pack.slug,
      packSlug: pack.slug,
      credits: String(pack.credits),
      totalCredits: String(totalCredits),
      type: "credit_pack",
      ...(input.promoCode ? { promoCode: input.promoCode.trim().toUpperCase() } : {}),
      ...(stripePromotionCodeId ? { stripePromotionCodeId } : {}),
      ...studioUtmToStripeMetadata(input.acquisitionUtm),
    },
  });

  if (!session.url) {
    return { error: "Failed to create checkout session." };
  }

  if (!isStripeCheckoutSessionIdMatchingMode(session.id, keyMode)) {
    return {
      error: `STRIPE_MODE_MIXED: checkout session ${session.id} does not match secret key mode ${keyMode}.`,
    };
  }

  return { sessionId: session.id, url: session.url, promoPreview };
}

export async function handleStripeWebhookEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed":
      await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
      break;
    case "customer.subscription.created":
    case "customer.subscription.updated":
      await handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
      break;
    case "customer.subscription.deleted":
      await handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
      break;
    case "invoice.paid":
      await handleInvoicePaid(event.data.object as Stripe.Invoice);
      break;
    case "invoice.payment_failed":
      await handleInvoicePaymentFailed(event.data.object as Stripe.Invoice);
      break;
    default:
      break;
  }
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
  const userId = session.metadata?.userId;
  const type = session.metadata?.type;
  if (!userId) return;

  if (type === "credit_pack") {
    const packSlug = session.metadata?.packSlug ?? session.metadata?.packId ?? "";
    const catalogHc = studioPackHcGrant(packSlug);
    const credits = catalogHc ?? Number(session.metadata?.totalCredits ?? session.metadata?.credits ?? 0);
    const amountTotalCents =
      typeof session.amount_total === "number" && Number.isFinite(session.amount_total)
        ? session.amount_total
        : null;
    const amountEur =
      amountTotalCents != null ? Math.round(amountTotalCents) / 100 : null;
    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id ?? null;
    const useCentralGrant =
      isStudioCentralHcSpendEnabled() &&
      isHcCentralAdapterReady() &&
      catalogHc != null &&
      credits > 0;

    if (useCentralGrant) {
      const alreadyGranted = await prisma.studioLedgerEntry.findFirst({
        where: {
          userId,
          actionType: "credit_purchase",
          AND: [
            {
              metadataJson: {
                path: ["stripeSessionId"],
                equals: session.id,
              },
            },
          ],
        },
        select: { id: true },
      });
      if (!alreadyGranted) {
        const userRow = await prisma.user.findUnique({
          where: { id: userId },
          select: { centralUserId: true },
        });
        const centralUserId = userRow?.centralUserId?.trim() || null;
        if (!centralUserId) {
          throw new Error("CENTRAL_IDENTITY_REQUIRED_FOR_PACK_GRANT");
        }
        await grantCentralPackHc({
          centralUserId,
          studioUserId: userId,
          packId: packSlug,
          stripeCheckoutSessionId: session.id,
          stripePaymentIntentId: paymentIntentId,
          stripePriceId: session.metadata?.stripePriceId ?? null,
          grossPriceCents: amountTotalCents ?? 0,
          currency: session.currency ?? "eur",
          purchasePaidAtIso: new Date().toISOString(),
        });
        const wallet = await prisma.studioWallet.findUnique({
          where: { userId },
          select: { balance: true },
        });
        await prisma.studioLedgerEntry.create({
          data: {
            userId,
            service: "billing",
            actionType: "credit_purchase",
            creditsDelta: 0,
            balanceAfter: wallet?.balance ?? 0,
            metadataJson: {
              stripeSessionId: session.id,
              packId: packSlug,
              packSlug,
              centralHcGrant: credits,
              grantAuthority: "CENTRAL_HCWALLET",
              informationalOnly: true,
              amountTotalCents,
              amountEur,
              currency: session.currency ?? "eur",
              financialCorrelationId: `stripe_pack:${session.id}`,
            },
          },
        });
      }
    } else if (credits > 0) {
      const alreadyGranted = await prisma.studioLedgerEntry.findFirst({
        where: {
          userId,
          actionType: "credit_purchase",
          AND: [
            {
              metadataJson: {
                path: ["stripeSessionId"],
                equals: session.id,
              },
            },
          ],
        },
        select: { id: true },
      });
      if (!alreadyGranted) {
        await grantStudioCredits({
          userId,
          credits,
          actionType: "credit_purchase",
          creditOrigin: "PURCHASED",
          service: "billing",
          metadataJson: {
            stripeSessionId: session.id,
            packId: session.metadata?.packId,
            packSlug: session.metadata?.packSlug,
            amountTotalCents,
            amountEur,
            currency: session.currency ?? "eur",
            financialCorrelationId: `stripe_pack:${session.id}`,
            legacyGrantAuthority: true,
          },
          lifetimeField: "lifetimePurchased",
        });
      }
    }
    if (credits > 0) {
      await prisma.studioAutoTopUpAttempt.updateMany({
        where: {
          userId,
          stripeCheckoutSessionId: session.id,
          status: { in: ["pending", "failed"] },
        },
        data: {
          status: "succeeded",
          creditsGranted: credits,
        },
      });
      await prisma.studioAccount.updateMany({
        where: { userId, autoTopUpEnabled: true },
        data: {
          autoTopUpLastSuccessAt: new Date(),
          autoTopUpStatus: "enabled",
        },
      });
    }
    const promoCode = session.metadata?.promoCode;
    if (promoCode) {
      const pack = await getStudioCreditPackBySlug(session.metadata?.packSlug ?? session.metadata?.packId ?? "");
      await applyPostCheckoutPromoBenefits({
        userId,
        promoCode,
        pack,
        stripeSessionId: session.id,
      });
    }
  }

  if (type === "subscription" && session.metadata?.promoCode) {
    const plan = await getStudioSubscriptionPlanBySlug(session.metadata.planId ?? "");
    await applyPostCheckoutPromoBenefits({
      userId,
      promoCode: session.metadata.promoCode,
      plan,
      stripeSessionId: session.id,
    });
  }
}

async function handleSubscriptionUpdated(subscription: Stripe.Subscription): Promise<void> {
  const userId = subscription.metadata?.userId;
  if (!userId) {
    const customerId =
      typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id;
    if (!customerId) return;
    const account = await prisma.studioAccount.findFirst({
      where: { stripeCustomerId: customerId },
    });
    if (!account) return;
    await syncSubscriptionToAccount(account.userId, subscription);
    return;
  }
  await syncSubscriptionToAccount(userId, subscription);
}

async function syncSubscriptionToAccount(userId: string, subscription: Stripe.Subscription): Promise<void> {
  const planId = (subscription.metadata?.planId as StudioPlanId) ?? "creator";
  const priceId = subscription.items.data[0]?.price?.id ?? null;

  await updateStudioAccountPlan({
    userId,
    planId,
    billingStatus: subscription.status === "active" ? "active" : "past_due",
    stripeSubscriptionId: subscription.id,
    stripePriceId: priceId ?? undefined,
    currentPeriodStart: new Date(subscription.current_period_start * 1000),
    currentPeriodEnd: new Date(subscription.current_period_end * 1000),
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
  });
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription): Promise<void> {
  const customerId =
    typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id;
  if (!customerId) return;

  const account = await prisma.studioAccount.findFirst({
    where: { stripeCustomerId: customerId },
  });
  if (!account) return;

  const policy = applySubscriptionCancellationPolicy({
    creditPolicyVersion: account.creditPolicyVersion,
  });

  await prisma.studioAccount.update({
    where: { userId: account.userId },
    data: {
      billingStatus: policy.billingStatus,
      stripeSubscriptionId: null,
      cancelAtPeriodEnd: false,
      accountType: "free",
      studioPlan: "free",
    },
  });
}

async function handleInvoicePaid(invoice: Stripe.Invoice): Promise<void> {
  if (!invoice.subscription) return;

  const customerId =
    typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
  if (!customerId) return;

  const account = await prisma.studioAccount.findFirst({
    where: { stripeCustomerId: customerId },
  });
  if (!account) return;

  // Subscriptions currently grant plan benefits. Monthly HC stays off until the grant flag is on
  // and a central-wallet grant path is approved. invoice.paid remains idempotent.
  await prisma.studioAccount.update({
    where: { userId: account.userId },
    data: { billingStatus: "active" },
  });
  const { decideSubscriptionHcGrant } = await import("@/lib/studio-subscription-hc-grant");
  const plan = (account.studioPlan === "creator" || account.studioPlan === "pro" || account.studioPlan === "studio")
    ? account.studioPlan
    : "free";
  const grant = decideSubscriptionHcGrant({
    plan,
    invoiceId: invoice.id,
    billingReason: invoice.billing_reason,
  });
  if (grant.grantHc > 0) {
    // Central HcWallet is the spend authority. This repo has no approved monthly grant endpoint,
    // so a positive decision is recorded as blocked instead of minting a second wallet balance.
    console.warn("SUBSCRIPTION_HC_GRANT_BLOCKED_CENTRAL_PATH", {
      userId: account.userId,
      invoiceId: invoice.id,
      grantHc: grant.grantHc,
    });
  }

  // S.8E — Record commercial subscription cash (creditsDelta 0; does not mint wallet credits).
  const amountPaidCents =
    typeof invoice.amount_paid === "number" && Number.isFinite(invoice.amount_paid)
      ? invoice.amount_paid
      : 0;
  if (amountPaidCents > 0 && invoice.id) {
    const already = await prisma.studioLedgerEntry.findFirst({
      where: {
        userId: account.userId,
        actionType: "subscription_payment",
        AND: [{ metadataJson: { path: ["stripeInvoiceId"], equals: invoice.id } }],
      },
      select: { id: true },
    });
    if (!already) {
      const wallet = await prisma.studioWallet.findUnique({
        where: { userId: account.userId },
        select: { balance: true },
      });
      await prisma.studioLedgerEntry.create({
        data: {
          userId: account.userId,
          service: "billing",
          actionType: "subscription_payment",
          creditsDelta: 0,
          balanceAfter: wallet?.balance ?? 0,
          metadataJson: {
            stripeInvoiceId: invoice.id,
            amountTotalCents: amountPaidCents,
            amountEur: Math.round(amountPaidCents) / 100,
            currency: invoice.currency ?? "eur",
            financialCorrelationId: `stripe_invoice:${invoice.id}`,
          },
        },
      });
    }
  }
}

export async function createStripeCustomerPortalSession(input: {
  userId: string;
  email: string;
  returnUrl: string;
}): Promise<{ url: string } | { error: string }> {
  if (!isStripeConfigured()) {
    return { error: "Stripe is not configured." };
  }

  const customerId = await ensureStripeCustomer(input.userId, input.email);
  const stripe = getStripeClient();
  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: input.returnUrl,
  });

  if (!session.url) {
    return { error: "Failed to create portal session." };
  }

  return { url: session.url };
}

async function handleInvoicePaymentFailed(invoice: Stripe.Invoice): Promise<void> {
  const customerId =
    typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
  if (!customerId) return;

  await prisma.studioAccount.updateMany({
    where: { stripeCustomerId: customerId },
    data: { billingStatus: "past_due" },
  });
}
