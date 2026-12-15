"use client";

import Link from "next/link";
import { useState } from "react";
import { useLocale } from "@/i18n/client";
import { useStudioTheme } from "@/components/studio-2/use-studio-theme";

export default function PreferencesPage() {
  const [locale, setLocale] = useLocale();
  const [theme, setTheme] = useStudioTheme();
  const [note, setNote] = useState("");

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
      <p><Link href="/studio/app/account">Account</Link></p>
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
      <p className="s2-muted">{en ? "Notifications are not a separate switch here. They belong with the existing account profile when that save is available." : "Meldingen worden hier niet als aparte schakelaar getoond. Die horen bij het bestaande accountprofiel wanneer dat opslaan beschikbaar is."}</p>
    </main>
  );
}
