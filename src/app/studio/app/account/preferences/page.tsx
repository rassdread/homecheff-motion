"use client";

import Link from "next/link";
import { useState } from "react";
import { useLocale } from "@/i18n/client";
import { useStudioTheme } from "@/components/studio-2/use-studio-theme";

export default function PreferencesPage() {
  const [locale, setLocale] = useLocale();
  const [theme, setTheme] = useStudioTheme();
  const [note, setNote] = useState("");

  function saveTheme(next: "light" | "dark") {
    window.localStorage.setItem("hc-studio-theme", next);
    setTheme(next);
    setNote("Weergave opgeslagen op dit apparaat.");
  }

  function saveLocale(next: "nl" | "en") {
    setLocale(next);
    setNote("Taal opgeslagen op dit apparaat.");
  }

  return (
    <main>
      <p><Link href="/studio/app/account">Account</Link></p>
      <h1>Voorkeuren</h1>
      <h2>Taal</h2>
      <div className="s2-actions">
        <button type="button" className={locale === "nl" ? "s2-primary" : "s2-quiet"} onClick={() => saveLocale("nl")}>Nederlands</button>
        <button type="button" className={locale === "en" ? "s2-primary" : "s2-quiet"} onClick={() => saveLocale("en")}>English</button>
      </div>
      <h2>Weergave</h2>
      <div className="s2-actions">
        <button type="button" className={theme === "light" ? "s2-primary" : "s2-quiet"} onClick={() => saveTheme("light")}>Licht</button>
        <button type="button" className={theme === "dark" ? "s2-primary" : "s2-quiet"} onClick={() => saveTheme("dark")}>Donker</button>
      </div>
      {note ? <p>{note}</p> : null}
      <p className="s2-muted">Meldingen worden hier niet als aparte schakelaar getoond. Die horen bij het bestaande accountprofiel wanneer dat opslaan beschikbaar is.</p>
    </main>
  );
}
