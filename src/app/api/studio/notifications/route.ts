import { NextResponse } from "next/server";
import { requireActiveUser } from "@/server/auth/permissions";
import {
  listNotifications,
  listSimulatedMail,
  readNotificationPreferences,
  saveNotificationPreferences,
  waitingReviewProjects,
} from "@/server/studio/live-notification-store";

export async function GET() {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const [items, preferences, waiting, simulatedMail] = await Promise.all([
    listNotifications(user.id),
    readNotificationPreferences(user.id, user.email),
    waitingReviewProjects(user.id),
    listSimulatedMail(user.id),
  ]);
  return NextResponse.json({ ok: true, items, preferences, waiting, simulatedMail, realMailSent: 0 });
}

export async function POST(request: Request) {
  const user = await requireActiveUser();
  if (user instanceof NextResponse) return user;
  const body = (await request.json().catch(() => null)) as {
    emailNotifications?: boolean;
    inAppNotifications?: boolean;
    reminders?: boolean;
    reminderHours?: number;
  } | null;
  const preferences = await saveNotificationPreferences(user.id, {
    emailNotifications: body?.emailNotifications,
    inAppNotifications: body?.inAppNotifications,
    reminders: body?.reminders,
    reminderHours: body?.reminderHours,
  });
  return NextResponse.json({ ok: true, preferences, realMailSent: 0 });
}
