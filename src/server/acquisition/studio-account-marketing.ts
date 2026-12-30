import { prisma } from "@/lib/prisma";
import {
  permitsStudioMarketing,
  studioMarketingChoiceRecord,
  type StudioMarketingChoice,
} from "@/lib/acquisition/studio-account-marketing-policy";
import { studioMetaPage, validStudioMetaClick } from "@/lib/acquisition/studio-meta-policy";
import { OFFICIAL_STUDIO_ORIGIN } from "@/lib/public-origin";

export async function readStudioAccountMarketing(userId: string, occurredAt?: Date) {
  return Boolean(await readStudioAccountMarketingGrant(userId, occurredAt));
}

export async function readStudioAccountMarketingGrant(userId: string, occurredAt?: Date) {
  const record = await prisma.studioMarketingConsent.findUnique({
    where: { userId },
    select: { policy: true, grantedAt: true, expiresAt: true, revokedAt: true, adClick: true },
  });
  const now = new Date();
  const adClick = validStudioMetaClick(record?.adClick ?? null, now.getTime());
  if (record?.adClick && (!adClick || (record.expiresAt && record.expiresAt <= now))) {
    await prisma.studioMarketingConsent.updateMany({
      where: { userId, adClick: record.adClick, grantedAt: record.grantedAt },
      data: { adClick: null },
    });
  }
  return record?.grantedAt && permitsStudioMarketing(record, occurredAt ?? now, now)
    ? { adClick, grantedAt: record.grantedAt }
    : null;
}

export async function setStudioAccountMarketing(userId: string, choice: StudioMarketingChoice, adClick: string | null = null) {
  const now = new Date();
  const data = {
    ...studioMarketingChoiceRecord(choice, now),
    adClick: choice === "grant" ? validStudioMetaClick(adClick, now.getTime()) : null,
  };
  const write = prisma.studioMarketingConsent.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
  });
  if (choice === "withdraw") {
    await prisma.$transaction([write, prisma.studioMarketingCheckout.deleteMany({ where: { userId } })]);
  } else {
    await write;
  }
}

export async function saveStudioMarketingCheckout(request: Request, userId: string, sessionId: string) {
  if (!/^cs_live_[A-Za-z0-9]+$/.test(sessionId) || request.headers.get("origin") !== OFFICIAL_STUDIO_ORIGIN
    || request.headers.get("sec-fetch-site") !== "same-origin") return;
  const agent = request.headers.get("user-agent")?.slice(0, 384);
  const grant = agent ? await readStudioAccountMarketingGrant(userId) : null;
  if (!agent || !grant) return;
  const source = URL.parse(request.headers.get("referer") ?? "");
  const path = source?.origin === OFFICIAL_STUDIO_ORIGIN ? studioMetaPage(source.pathname)?.path : undefined;
  const now = new Date();
  await prisma.$transaction([
    prisma.studioMarketingCheckout.deleteMany({ where: { expiresAt: { lte: now } } }),
    prisma.studioMarketingCheckout.createMany({
      data: [{ sessionId, userId, agent, path: path ?? "/", grantedAt: grant.grantedAt, expiresAt: new Date(now.getTime() + 36 * 3_600_000) }],
      skipDuplicates: true,
    }),
  ]);
}
