import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { LIVE_PRODUCTION_CAPABILITY } from "@/lib/studio-live-queue";
import { readStudioAccountMarketingGrant } from "@/server/acquisition/studio-account-marketing";
import { sendStudioMetaEvents, studioMetaAccountEvent, studioMetaDeliveryConfig } from "@/server/acquisition/studio-meta";

const Signal = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("production"), jobId: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/) }),
  z.object({
    kind: z.literal("purchase"),
    centralUserId: z.string().uuid(),
    paymentId: z.string().regex(/^(pi|in)_[A-Za-z0-9_]{1,120}$/),
    occurredAt: z.string().datetime(),
    amountCents: z.number().int().positive(),
    currency: z.string().regex(/^[a-z]{3}$/),
    category: z.enum(["credit_pack", "subscription_initial", "subscription_cycle", "subscription_change"]),
    checkoutSessionId: z.string().regex(/^cs_live_[A-Za-z0-9]{1,120}$/).optional(),
  }),
]).refine((value) => value.kind === "production" || (value.category === "credit_pack"
  ? value.paymentId.startsWith("pi_")
  : value.paymentId.startsWith("in_")));

function isInternal(request: Request) {
  const expected = process.env.STUDIO_HC_INTERNAL_SECRET?.trim() || process.env.HC_INTERNAL_PROBE_SECRET?.trim();
  const provided = request.headers.get("x-studio-hc-internal-secret");
  if (!expected || !provided) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}

function status(code: number) {
  return new Response(null, { status: code, headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  if (!isInternal(request)) return status(401);
  const config = studioMetaDeliveryConfig();
  if (!config || (!config.events.has("StudioProductionStarted") && !config.events.has("Purchase"))) return status(204);
  const length = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(length) || length < 1 || length > 1024) return status(400);
  const signal = Signal.safeParse(await request.json().catch(() => null));
  if (!signal.success) return status(400);

  const data = signal.data;
  if (!config.events.has(data.kind === "production" ? "StudioProductionStarted" : "Purchase")) return status(204);
  const job = data.kind === "production" ? await prisma.studioGenerationJob.findFirst({
    where: { id: data.jobId, capability: LIVE_PRODUCTION_CAPABILITY, owner: { isActive: true } },
    select: { ownerId: true, firstProductionStartedAt: true },
  }) : null;
  const user = data.kind === "purchase" ? await prisma.user.findFirst({
    where: { centralUserId: data.centralUserId, isActive: true },
    select: { id: true },
  }) : null;
  const occurredAt = data.kind === "production" ? job?.firstProductionStartedAt : new Date(data.occurredAt);
  const userId = job?.ownerId ?? user?.id;
  const now = new Date();
  // Keep automatic retries well inside Meta's event ID deduplication window.
  if (!userId || !occurredAt || occurredAt > now || now.getTime() - occurredAt.getTime() > 36 * 3_600_000) {
    return status(204);
  }
  const firstGrant = await readStudioAccountMarketingGrant(userId, occurredAt);
  if (!firstGrant) return status(204);
  const checkout = data.kind === "purchase" && data.checkoutSessionId ? await prisma.studioMarketingCheckout.findFirst({
    where: { sessionId: data.checkoutSessionId, userId, expiresAt: { gt: now }, grantedAt: firstGrant.grantedAt },
    select: { agent: true, path: true },
  }) : null;
  const source = checkout ? { ...data, checkoutAgent: checkout.agent, checkoutPath: checkout.path } : data;
  const candidate = studioMetaAccountEvent(config, userId, source, occurredAt);
  if (!candidate) return status(204);
  const { event_id: eventId } = candidate;
  const claimUntil = new Date(now.getTime() + 10_000);
  await prisma.studioMarketingDelivery.createMany({
    data: [{ eventId, claimedUntil: now }],
    skipDuplicates: true,
  });
  const claim = await prisma.studioMarketingDelivery.updateMany({
    where: { eventId, deliveredAt: null, claimedUntil: { lte: now } },
    data: { claimedUntil: claimUntil },
  });
  if (!claim.count) return status(204);
  const grant = await readStudioAccountMarketingGrant(userId, occurredAt);
  if (!grant || grant.grantedAt.getTime() !== firstGrant.grantedAt.getTime()) return status(204);
  const event = studioMetaAccountEvent(config, userId, source, occurredAt, grant.adClick);
  if (!event) return status(204);
  if (!await sendStudioMetaEvents(config, [event])) return status(503);
  await prisma.studioMarketingDelivery.update({
    where: { eventId },
    data: { deliveredAt: new Date() },
  });
  return status(204);
}
