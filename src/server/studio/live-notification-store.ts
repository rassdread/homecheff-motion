/**
 * In-app notices and simulated mail.
 * Real customer mail is never sent from this store.
 */

import { createHmac, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  dedupeNotifications,
  emailAllowed,
  notificationCopy,
  reviewHref,
  reminderDue,
  shouldSendReadyNotice,
  type NotificationKind,
  type NotificationPreferences,
  type StudioNotification,
} from "@/lib/studio-live-notifications";
import { readUserAccountProfile } from "@/server/studio/user-account-profile-blob";
import { COST_ACTION, COST_UNIT } from "@/server/provider-cost/cost-event-types";
import { recordCostEvent } from "@/server/provider-cost/provider-cost-event";
import { NOTIFICATION_USD_PER_MESSAGE } from "@/lib/studio-live-cost-ledger";

const INBOX_KIT = "studio-notification-inbox";
const OUTBOX_KIT = "studio-mail-outbox";
const PREF_KIT = "studio-notification-preferences";

type Inbox = { items: StudioNotification[] };
type Outbox = { items: Array<{ id: string; to: string; subject: string; href: string; simulated: true; createdAt: string }> };

function secret(): string {
  return process.env.AUTH_SECRET?.trim() || "studio-review-dev";
}

export function signReviewToken(input: { ownerId: string; projectId: string; stage: string; version?: number }): string {
  const nonce = randomBytes(8).toString("hex");
  const version = String(input.version ?? 0);
  const payload = `${input.ownerId}.${input.projectId}.${input.stage}.${version}.${nonce}`;
  const sig = createHmac("sha256", secret()).update(payload).digest("hex").slice(0, 24);
  return `${payload}.${sig}`;
}

export function parseReviewToken(token: string): { ownerId: string; projectId: string; stage: string; version: number | null; staleFormat: boolean } | null {
  const parts = token.split(".");
  if (parts.length === 5) {
    const [ownerId, projectId, stage, nonce, sig] = parts;
    if (!ownerId || !projectId || !stage || !nonce || !sig) return null;
    const expected = createHmac("sha256", secret()).update(`${ownerId}.${projectId}.${stage}.${nonce}`).digest("hex").slice(0, 24);
    if (expected !== sig) return null;
    return { ownerId, projectId, stage, version: null, staleFormat: true };
  }
  if (parts.length !== 6) return null;
  const [ownerId, projectId, stage, version, nonce, sig] = parts;
  if (!ownerId || !projectId || !stage || !version || !nonce || !sig) return null;
  const expected = createHmac("sha256", secret()).update(`${ownerId}.${projectId}.${stage}.${version}.${nonce}`).digest("hex").slice(0, 24);
  if (expected !== sig) return null;
  return { ownerId, projectId, stage, version: Number(version) || 0, staleFormat: false };
}

export function verifyReviewToken(token: string, ownerId: string, projectId: string, currentVersion?: number): boolean {
  const parsed = parseReviewToken(token);
  if (!parsed || parsed.ownerId !== ownerId || parsed.projectId !== projectId) return false;
  if (currentVersion != null && parsed.version != null && parsed.version !== currentVersion) return false;
  return true;
}

export function reviewTokenIsStale(token: string, currentVersion: number): boolean {
  const parsed = parseReviewToken(token);
  if (!parsed) return true;
  if (parsed.staleFormat || parsed.version == null) return true;
  return parsed.version !== currentVersion;
}

async function readKit<T>(ownerId: string, name: string, fallback: T): Promise<T> {
  const row = await prisma.studioBrandKit.findFirst({ where: { ownerId, name }, select: { kitJson: true } });
  return (row?.kitJson as T) ?? fallback;
}

async function writeKit(ownerId: string, name: string, kitJson: unknown): Promise<void> {
  const existing = await prisma.studioBrandKit.findFirst({ where: { ownerId, name }, select: { id: true } });
  if (existing) {
    await prisma.studioBrandKit.update({ where: { id: existing.id }, data: { kitJson: kitJson as object, status: "active" } });
    return;
  }
  await prisma.studioBrandKit.create({
    data: { ownerId, name, description: name, kitJson: kitJson as object },
  });
}

export async function readNotificationPreferences(ownerId: string, email: string): Promise<NotificationPreferences> {
  const stored = await readKit<Partial<NotificationPreferences> | null>(ownerId, PREF_KIT, null);
  const profile = await readUserAccountProfile({ userId: ownerId, email }).catch(() => null);
  return {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    emailNotifications: stored?.emailNotifications ?? profile?.emailNotifications ?? true,
    inAppNotifications: stored?.inAppNotifications ?? true,
    reminders: stored?.reminders ?? true,
    reminderHours: stored?.reminderHours ?? 24,
  };
}

export async function saveNotificationPreferences(ownerId: string, patch: Partial<NotificationPreferences>): Promise<NotificationPreferences> {
  const current = await readKit<NotificationPreferences>(ownerId, PREF_KIT, DEFAULT_NOTIFICATION_PREFERENCES);
  const next = { ...DEFAULT_NOTIFICATION_PREFERENCES, ...current, ...patch };
  await writeKit(ownerId, PREF_KIT, next);
  return next;
}

export async function listNotifications(ownerId: string): Promise<StudioNotification[]> {
  const inbox = await readKit<Inbox>(ownerId, INBOX_KIT, { items: [] });
  return inbox.items ?? [];
}

export async function listSimulatedMail(ownerId: string) {
  const outbox = await readKit<Outbox>(ownerId, OUTBOX_KIT, { items: [] });
  return outbox.items ?? [];
}

export async function publishStudioNotification(input: {
  ownerId: string;
  email: string;
  projectId: string;
  kind: NotificationKind;
  eventKey: string;
  internalQcPassed: boolean;
  incomplete: boolean;
  rejected: boolean;
  previewVersion?: number;
}): Promise<{ created: boolean; notification: StudioNotification | null }> {
  if ((input.kind === "preproduction_ready" || input.kind === "final_ready") && !shouldSendReadyNotice(input)) {
    return { created: false, notification: null };
  }
  const prefs = await readNotificationPreferences(input.ownerId, input.email);
  const copy = notificationCopy(input.kind);
  const token = signReviewToken({ ownerId: input.ownerId, projectId: input.projectId, stage: input.kind === "final_ready" ? "final" : "preproduction", version: input.previewVersion ?? 0 });
  const notification: StudioNotification = {
    id: `${input.eventKey}`,
    ownerId: input.ownerId,
    projectId: input.projectId,
    kind: input.kind,
    eventKey: input.eventKey,
    title: copy.title,
    body: copy.body,
    href: reviewHref(input.projectId, token, input.kind, input.previewVersion),
    createdAt: new Date().toISOString(),
    readAt: null,
    emailSimulated: false,
  };
  const inbox = await readKit<Inbox>(input.ownerId, INBOX_KIT, { items: [] });
  const deduped = dedupeNotifications(inbox.items ?? [], notification);
  if (!deduped.created) return { created: false, notification: inbox.items.find((item) => item.eventKey === input.eventKey) ?? null };
  if (prefs.inAppNotifications) {
    await writeKit(input.ownerId, INBOX_KIT, { items: deduped.list });
  }
  if (emailAllowed(prefs, input.kind)) {
    const outbox = await readKit<Outbox>(input.ownerId, OUTBOX_KIT, { items: [] });
    if (!outbox.items.some((item) => item.id === input.eventKey)) {
      outbox.items.unshift({
        id: input.eventKey,
        to: input.email,
        subject: copy.title,
        href: notification.href,
        simulated: true,
        createdAt: notification.createdAt,
      });
      await writeKit(input.ownerId, OUTBOX_KIT, { items: outbox.items.slice(0, 200) });
      notification.emailSimulated = true;
    }
  }
  await recordCostEvent({
    provider: "internal",
    actionType: COST_ACTION.INTERNAL_MERGE,
    projectId: input.projectId,
    userId: input.ownerId,
    relatedJobId: `notify:${input.eventKey}`,
    status: "completed",
    unitType: COST_UNIT.REQUEST,
    unitsUsed: 1,
    unitCostUsd: NOTIFICATION_USD_PER_MESSAGE,
    isEstimated: true,
    skipBillingSync: true,
    metadataJson: { purpose: "notification", kind: input.kind, simulatedMail: true },
  }).catch(() => undefined);
  return { created: true, notification };
}

export async function sendDueReminders(): Promise<number> {
  const owners = await prisma.animationProject.findMany({
    where: { status: { in: ["awaiting_first_approval", "awaiting_final_approval"] } },
    select: { id: true, ownerId: true, owner: { select: { email: true } }, updatedAt: true, studioHandoffJson: true },
    take: 50,
  });
  let sent = 0;
  for (const project of owners) {
    const prefs = await readNotificationPreferences(project.ownerId, project.owner.email);
    if (!prefs.reminders) continue;
    const live = project.studioHandoffJson && typeof project.studioHandoffJson === "object"
      ? (project.studioHandoffJson as { liveProduction?: { status?: string; internalQcPassed?: boolean; qcNeedsReview?: boolean } }).liveProduction
      : null;
    const status = live?.status ?? "";
    if (status !== "awaiting_first_approval" && status !== "awaiting_final_approval") continue;
    if (live?.internalQcPassed !== true || live?.qcNeedsReview === true) continue;
    const inbox = await listNotifications(project.ownerId);
    const lastReminder = inbox.find((item) => item.projectId === project.id && item.kind === "reminder");
    if (!reminderDue({ waitingSince: project.updatedAt.toISOString(), lastReminderAt: lastReminder?.createdAt, reminderHours: prefs.reminderHours })) continue;
    const published = await publishStudioNotification({
      ownerId: project.ownerId,
      email: project.owner.email,
      projectId: project.id,
      kind: "reminder",
      eventKey: `${project.id}:reminder:${Math.floor(Date.now() / (prefs.reminderHours * 3600_000))}`,
      internalQcPassed: live.internalQcPassed === true,
      incomplete: false,
      rejected: false,
    });
    if (published.created) sent += 1;
  }
  return sent;
}

export async function waitingReviewProjects(ownerId: string): Promise<Array<{ projectId: string; title: string | null; status: string }>> {
  const projects = await prisma.animationProject.findMany({
    where: { ownerId, status: { in: ["awaiting_first_approval", "awaiting_final_approval", "needs_review"] } },
    select: { id: true, title: true, status: true, studioHandoffJson: true },
    take: 50,
    orderBy: { updatedAt: "desc" },
  });
  return projects.flatMap((project) => {
    const live = project.studioHandoffJson && typeof project.studioHandoffJson === "object"
      ? (project.studioHandoffJson as { liveProduction?: { status?: string } }).liveProduction
      : null;
    const status = live?.status ?? project.status;
    if (status !== "awaiting_first_approval" && status !== "awaiting_final_approval") return [];
    return [{ projectId: project.id, title: project.title, status }];
  });
}
