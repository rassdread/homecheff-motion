"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";
import { useStudioTheme } from "@/components/studio-2/use-studio-theme";

export default function PreferencesPage() {
  const [locale, setLocale] = useLocale();
  const [theme, setTheme] = useStudioTheme();
  const [note, setNote] = useState("");
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [inAppNotifications, setInAppNotifications] = useState(true);
  const [reminders, setReminders] = useState(true);
  const [reminderHours, setReminderHours] = useState(24);

  useEffect(() => {
    void fetch("/api/studio/notifications", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const body = await response.json() as { preferences?: { emailNotifications?: boolean; inAppNotifications?: boolean; reminders?: boolean; reminderHours?: number } };
        if (typeof body.preferences?.emailNotifications === "boolean") setEmailNotifications(body.preferences.emailNotifications);
        if (typeof body.preferences?.inAppNotifications === "boolean") setInAppNotifications(body.preferences.inAppNotifications);
        if (typeof body.preferences?.reminders === "boolean") setReminders(body.preferences.reminders);
        if (typeof body.preferences?.reminderHours === "number") setReminderHours(body.preferences.reminderHours);
      })
      .catch(() => undefined);
  }, []);

  async function saveNotifications(patch: { emailNotifications?: boolean; inAppNotifications?: boolean; reminders?: boolean; reminderHours?: number }) {
    const response = await fetch("/api/studio/notifications", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    });
    setNote(response.ok ? (en ? "Notification preferences saved." : "Meldingsvoorkeuren opgeslagen.") : (en ? "Preferences were not saved." : "Voorkeuren zijn niet opgeslagen."));
  }

  const en = locale === "en";

  function saveTheme(next: "light" | "dark") {
    window.localStorage.setItem("hc-studio-theme", next);
    setTheme(next);
    setNote(en ? "Appearance saved on this device." : "Weergave opgeslagen op dit apparaat.");
  }

  function saveLocale(next: "nl" | "en") {
    setLocale(next);
    setNote(next === "en" ? "Language saved on this device." : "Taal opgeslagen op dit apparaat.");
  }

  return (
    <main>
      <h1>{en ? "Preferences" : "Voorkeuren"}</h1>
      <h2>{en ? "Language" : "Taal"}</h2>
      <div className="s2-actions">
        <button type="button" className={locale === "nl" ? "s2-primary" : "s2-quiet"} onClick={() => saveLocale("nl")}>Nederlands</button>
        <button type="button" className={locale === "en" ? "s2-primary" : "s2-quiet"} onClick={() => saveLocale("en")}>English</button>
      </div>
      <h2>{en ? "Appearance" : "Weergave"}</h2>
      <div className="s2-actions">
        <button type="button" className={theme === "light" ? "s2-primary" : "s2-quiet"} onClick={() => saveTheme("light")}>{en ? "Light" : "Licht"}</button>
        <button type="button" className={theme === "dark" ? "s2-primary" : "s2-quiet"} onClick={() => saveTheme("dark")}>{en ? "Dark" : "Donker"}</button>
      </div>
      {note ? <p>{note}</p> : null}
      <h2>{en ? "Notifications" : "Meldingen"}</h2>
      <div className="s2-actions" style={{ flexDirection: "column", alignItems: "flex-start", gap: 12 }}>
        <label><input type="checkbox" checked={inAppNotifications} onChange={(event) => { setInAppNotifications(event.target.checked); void saveNotifications({ inAppNotifications: event.target.checked }); }} /> {en ? "In-app notifications" : "Meldingen in Studio"}</label>
        <label><input type="checkbox" checked={emailNotifications} onChange={(event) => { setEmailNotifications(event.target.checked); void saveNotifications({ emailNotifications: event.target.checked }); }} /> {en ? "Email notifications" : "E-mailmeldingen"}</label>
        <label><input type="checkbox" checked={reminders} onChange={(event) => { setReminders(event.target.checked); void saveNotifications({ reminders: event.target.checked }); }} /> {en ? "Reminders" : "Herinneringen"}</label>
        <label>{en ? "Reminder hours" : "Herinnering na uren"} <input type="number" min={1} max={168} value={reminderHours} onChange={(event) => { const next = Math.max(1, Number(event.target.value) || 24); setReminderHours(next); void saveNotifications({ reminderHours: next }); }} /></label>
      </div>
    </main>
  );
}
