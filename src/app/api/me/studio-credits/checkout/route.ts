import { after, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireActiveUser } from "@/server/auth/permissions";
import {
  createCreditPackCheckout,
  createSubscriptionCheckout,
  isStripeCheckoutAvailable,
} from "@/server/studio-account/stripe-billing";
import { getStudioSubscriptionPlanBySlug } from "@/server/studio-account/studio-subscription-plan-service";
import { getStudioCreditPackBySlug } from "@/server/studio-account/studio-credit-pack-service";
import type { StudioPlanId } from "@/server/studio-account/studio-plan-config";
import { assertStudioNlSelfServiceCheckout } from "@/lib/billing/studio-nl-eligibility";
import {
  isCentralStudioPaidCheckoutEnabled,
  isCentralStudioTechnicalReady,
  useLegacyMotionStripeCheckout as legacyMotionStripeCheckout,
} from "@/lib/studio-central-billing-flags";
import { createCentralPackCheckout, createCentralStudioCheckout } from "@/lib/studio-homecheff-hc-fetch";
import {
  isNewStudioSubscriptionCheckoutEnabled,
  isNewStudioYearlyCheckoutEnabled,
  SUBSCRIPTION_CHECKOUT_PAUSED,
} from "@/lib/studio-subscription-checkout-guard";
import { readStudioUtmFromCookies } from "@/server/acquisition/read-studio-utm-cookie";
import { readStudioCheckoutCampaignTouch, upsertStudioAcquisitionFirstTouch } from "@/server/acquisition/studio-acquisition";
import { ensureStudioAccount } from "@/server/studio-account/ensure-studio-account";
import { sendStudioMetaEvents, studioMetaCheckoutEvents, studioMetaDeliveryConfig } from "@/server/acquisition/studio-meta";
import { saveStudioMarketingCheckout } from "@/server/acquisition/studio-account-marketing";

function measureCheckout(request: Request, sessionId: string, kind: "subscription" | "credit_pack") {
  const config = studioMetaDeliveryConfig();
  if (!config) return;
  const events = studioMetaCheckoutEvents(config, request, { sessionId, kind });
  if (events.length) after(async () => { await sendStudioMetaEvents(config, events); });
}

async function measureCentralCheckout(request: Request, userId: string, sessionId: string, kind: "subscription" | "credit_pack") {
  if (studioMetaDeliveryConfig()?.events.has("Purchase")) {
    await saveStudioMarketingCheckout(request, userId, sessionId).catch(() => undefined);
  }
  measureCheckout(request, sessionId, kind);
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) {
    return user;
  }

  let body: {
    type?: string;
    planId?: string;
    packId?: string;
    billingInterval?: string;
    billingCountry?: string;
    returnPath?: string;
    promoCode?: string;
    locale?: "nl" | "en";
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body.", code: "INVALID_BODY" }, { status: 400 });
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  const returnPath = body.returnPath?.trim() || "/account/billing";
  const successUrl = `${baseUrl}${returnPath}?checkout=success`;
  const cancelUrl = `${baseUrl}${returnPath}?checkout=cancel`;
  const locale = body.locale === "en" ? "en" : "nl";
  const acquisitionUtm = await readStudioUtmFromCookies();
  if (acquisitionUtm) {
    await ensureStudioAccount(user.id, user.email).catch(() => undefined);
    await upsertStudioAcquisitionFirstTouch(user.id, acquisitionUtm).catch(() => undefined);
  }

  if (body.type === "subscription") {
    const planId = body.planId as StudioPlanId;
    const plan = planId ? await getStudioSubscriptionPlanBySlug(planId) : null;
    if (!plan || !plan.isActive || planId === "free") {
      return NextResponse.json({ error: "Invalid plan.", code: "INVALID_PLAN" }, { status: 400 });
    }

    const billingCountry = (body.billingCountry ?? "NL").trim().toUpperCase();
    const nlGate = assertStudioNlSelfServiceCheckout({ billingCountry });
    if (!nlGate.ok) {
      return NextResponse.json(
        { error: nlGate.message, code: nlGate.code },
        { status: 403 },
      );
    }

    if (!isNewStudioSubscriptionCheckoutEnabled()) {
      return NextResponse.json(
        {
          error: "Nieuwe abonnementen blijven dicht tot de eigenaar checkout, catalogusprijs en geleverde HC opnieuw vrijgeeft.",
          code: SUBSCRIPTION_CHECKOUT_PAUSED,
        },
        { status: 503 },
      );
    }

    if (isCentralStudioTechnicalReady() && !isCentralStudioPaidCheckoutEnabled()) {
      return NextResponse.json(
        {
          error: "Paid Studio checkout is not available yet.",
          code: "PUBLIC_ACQUISITION_OFF",
        },
        { status: 503 },
      );
    }

    if (isCentralStudioPaidCheckoutEnabled()) {
      const linked = await prisma.user.findUnique({
        where: { id: user.id },
        select: { centralUserId: true },
      });
      const centralUserId = linked?.centralUserId?.trim() ?? "";
      if (!centralUserId) {
        return NextResponse.json(
          { error: "Central identity required.", code: "CENTRAL_USER_REQUIRED" },
          { status: 400 },
        );
      }
      if (planId !== "creator" && planId !== "pro" && planId !== "studio") {
        return NextResponse.json({ error: "Invalid plan.", code: "INVALID_PLAN" }, { status: 400 });
      }
      const billingInterval = body.billingInterval === "yearly" ? "yearly" : "monthly";
      if (billingInterval === "yearly" && !isNewStudioYearlyCheckoutEnabled()) {
        return NextResponse.json(
          {
            error: "Jaarabonnementen blijven apart voorbereid. Maandcheckout gebruikt een eigen poort.",
            code: "YEARLY_CHECKOUT_PAUSED",
          },
          { status: 503 },
        );
      }
      const central = await createCentralStudioCheckout({
        centralUserId,
        studioUserId: user.id,
        email: user.email,
        planKey: planId,
        billingCountry: nlGate.billingCountry,
        billingInterval,
        successUrl,
        cancelUrl,
        campaignTouch: await readStudioCheckoutCampaignTouch(user.id, acquisitionUtm).catch(() => null),
      });
      if (!central.ok || !central.json || !(central.json as { ok?: boolean }).ok) {
        const err = central.json as { code?: string; message?: string };
        return NextResponse.json(
          { error: err.message ?? "Checkout blocked.", code: err.code ?? "CHECKOUT_BLOCKED" },
          { status: central.status === 403 ? 403 : 503 },
        );
      }
      const data = central.json as { checkoutUrl: string; checkoutSessionId: string };
      if (data.checkoutUrl && data.checkoutSessionId) await measureCentralCheckout(request, user.id, data.checkoutSessionId, "subscription");
      return NextResponse.json({ ok: true, url: data.checkoutUrl, sessionId: data.checkoutSessionId, central: true });
    }

    if (!legacyMotionStripeCheckout()) {
      return NextResponse.json(
        {
          error: "Legacy Studio checkout is retired.",
          code: "LEGACY_STUDIO_CHECKOUT_RETIRED",
        },
        { status: 503 },
      );
    }

    if (!(await isStripeCheckoutAvailable())) {
      return NextResponse.json(
        { error: "Stripe checkout is not configured.", code: "STRIPE_NOT_CONFIGURED" },
        { status: 503 },
      );
    }

    const billingInterval = body.billingInterval === "yearly" ? "yearly" : "monthly";
    const result = await createSubscriptionCheckout({
      userId: user.id,
      email: user.email,
      planId,
      billingInterval,
      successUrl,
      cancelUrl,
      promoCode: body.promoCode,
      locale,
      acquisitionUtm,
    });
    if ("error" in result) {
      return NextResponse.json({ error: result.error, code: "CHECKOUT_FAILED" }, { status: 503 });
    }
    if (result.url) measureCheckout(request, result.sessionId, "subscription");
    return NextResponse.json({ ok: true, ...result, central: false }, { status: 200 });
  }

  if (body.type === "credit_pack") {
    if (isCentralStudioTechnicalReady() && !isCentralStudioPaidCheckoutEnabled()) {
      return NextResponse.json(
        { error: "Paid Studio checkout is not available yet.", code: "PUBLIC_ACQUISITION_OFF" },
        { status: 503 },
      );
    }
    if (isCentralStudioPaidCheckoutEnabled()) {
      const pack = await getStudioCreditPackBySlug(body.packId ?? "");
      if (!pack || !pack.active) {
        return NextResponse.json({ error: "Invalid pack.", code: "INVALID_PACK" }, { status: 400 });
      }
      const linked = await prisma.user.findUnique({
        where: { id: user.id },
        select: { centralUserId: true },
      });
      const centralUserId = linked?.centralUserId?.trim() ?? "";
      if (!centralUserId) {
        return NextResponse.json(
          { error: "Central identity required.", code: "CENTRAL_USER_REQUIRED" },
          { status: 400 },
        );
      }
      const central = await createCentralPackCheckout({
        centralUserId,
        studioUserId: user.id,
        email: user.email,
        packId: pack.slug,
        successUrl,
        cancelUrl,
        campaignTouch: await readStudioCheckoutCampaignTouch(user.id, acquisitionUtm).catch(() => null),
      });
      if (!central.ok || !central.json || !(central.json as { ok?: boolean }).ok) {
        const err = central.json as { code?: string; message?: string };
        return NextResponse.json(
          { error: err.message ?? "Checkout blocked.", code: err.code ?? "CHECKOUT_BLOCKED" },
          { status: central.status === 403 ? 403 : 503 },
        );
      }
      const data = central.json as { checkoutUrl: string; checkoutSessionId: string };
      if (data.checkoutUrl && data.checkoutSessionId) await measureCentralCheckout(request, user.id, data.checkoutSessionId, "credit_pack");
      return NextResponse.json({ ok: true, url: data.checkoutUrl, sessionId: data.checkoutSessionId, central: true });
    }
    if (!(await isStripeCheckoutAvailable())) {
      return NextResponse.json(
        { error: "Stripe checkout is not configured.", code: "STRIPE_NOT_CONFIGURED" },
        { status: 503 },
      );
    }
    const pack = await getStudioCreditPackBySlug(body.packId ?? "");
    if (!pack || !pack.active) {
      return NextResponse.json({ error: "Invalid pack.", code: "INVALID_PACK" }, { status: 400 });
    }
    const result = await createCreditPackCheckout({
      userId: user.id,
      email: user.email,
      packId: pack.slug,
      successUrl,
      cancelUrl,
      promoCode: body.promoCode,
      locale,
      acquisitionUtm,
    });
    if ("error" in result) {
      return NextResponse.json({ error: result.error, code: "CHECKOUT_FAILED" }, { status: 503 });
    }
    if (result.url) measureCheckout(request, result.sessionId, "credit_pack");
    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  }

  return NextResponse.json({ error: "Invalid checkout type.", code: "INVALID_TYPE" }, { status: 400 });
}
