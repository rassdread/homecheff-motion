/**
 * Customer production notifications.
 * A retry with the same event key never creates a second notice.
 * Rejected or incomplete work never becomes a ready notice.
 */

export type NotificationKind =
  | "preproduction_ready"
  | "final_ready"
  | "preview_changed"
  | "action_needed"
  | "production_delay"
  | "reminder";

export type NotificationPreferences = {
  emailNotifications: boolean;
  inAppNotifications: boolean;
  reminders: boolean;
  reminderHours: number;
};

export type StudioNotification = {
  id: string;
  ownerId: string;
  projectId: string;
  kind: NotificationKind;
  eventKey: string;
  title: string;
  body: string;
  href: string;
  createdAt: string;
  readAt: string | null;
  emailSimulated: boolean;
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  emailNotifications: true,
  inAppNotifications: true,
  reminders: true,
  reminderHours: 24,
};

export function notificationCopy(kind: NotificationKind): { title: string; body: string } {
  if (kind === "preproduction_ready") {
    return { title: "Je beelden en geluid staan klaar om te beoordelen.", body: "Bekijk de voorlopige storyboardvideo en keur de beelden en het geluid goed voordat de animatie start." };
  }
  if (kind === "final_ready") {
    return { title: "Je video staat klaar om te beoordelen.", body: "De definitieve video staat klaar voor jouw beoordeling." };
  }
  if (kind === "preview_changed") {
    return { title: "Gewijzigd voorbeeld beschikbaar", body: "Er staat een nieuw voorbeeld klaar." };
  }
  if (kind === "action_needed") {
    return { title: "Actie nodig", body: "Studio wacht op jouw beoordeling of een keuze." };
  }
  if (kind === "production_delay") {
    return { title: "Productievertraging", body: "De productie duurt langer dan gepland. Je hoeft de pagina niet open te houden." };
  }
  return { title: "Herinnering", body: "Er wacht nog een beoordeling op je." };
}

export function reviewHref(projectId: string, token: string, kind: NotificationKind, version?: number): string {
  const stage = kind === "final_ready" ? "final" : "preproduction";
  const versionQuery = version != null ? `&version=${encodeURIComponent(String(version))}` : "";
  return `/studio/app/projects/${encodeURIComponent(projectId)}/review?stage=${stage}&token=${encodeURIComponent(token)}${versionQuery}`;
}

export function shouldSendReadyNotice(input: {
  kind: NotificationKind;
  internalQcPassed: boolean;
  incomplete: boolean;
  rejected: boolean;
  qcNeedsReview?: boolean;
}): boolean {
  if (input.rejected || input.incomplete || !input.internalQcPassed || input.qcNeedsReview === true) return false;
  return input.kind === "preproduction_ready" || input.kind === "final_ready" || input.kind === "preview_changed";
}

export function dedupeNotifications(existing: StudioNotification[], next: StudioNotification): { list: StudioNotification[]; created: boolean } {
  if (existing.some((item) => item.eventKey === next.eventKey)) {
    return { list: existing, created: false };
  }
  return { list: [next, ...existing].slice(0, 200), created: true };
}

export function emailAllowed(preferences: NotificationPreferences, kind: NotificationKind): boolean {
  if (!preferences.emailNotifications) return false;
  if (kind === "reminder" && !preferences.reminders) return false;
  return true;
}

export function reminderDue(input: {
  waitingSince: string;
  lastReminderAt?: string | null;
  now?: Date;
  reminderHours: number;
}): boolean {
  const now = input.now ?? new Date();
  const waiting = Date.parse(input.waitingSince);
  if (!Number.isFinite(waiting)) return false;
  const hours = Math.max(1, input.reminderHours);
  if (now.getTime() - waiting < hours * 60 * 60 * 1000) return false;
  if (!input.lastReminderAt) return true;
  const last = Date.parse(input.lastReminderAt);
  return Number.isFinite(last) && now.getTime() - last >= hours * 60 * 60 * 1000;
}
