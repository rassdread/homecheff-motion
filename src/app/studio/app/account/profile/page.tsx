"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/client";

type Profile = { displayName?: string; locale?: string; email?: string };

export default function ProfilePage() {
  const [locale] = useLocale();
  const en = locale === "en";
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [saved, setSaved] = useState("");
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    void fetch("/api/me/account", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          setSignedOut(true);
          return;
        }
        const body = (await response.json()) as { email?: string; profile?: Profile };
        setEmail(body.email ?? "");
        setName(body.profile?.displayName ?? "");
      })
      .catch(() => setSaved(en ? "The profile is not available right now." : "Het profiel is nu niet beschikbaar."));
  }, [en]);

  async function save() {
    const response = await fetch("/api/me/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: name }),
    });
    setSaved(response.ok ? (en ? "Saved." : "Opgeslagen.") : (en ? "The name was not saved." : "De naam is niet opgeslagen."));
  }

  return (
    <main>
      <h1>{en ? "My profile" : "Mijn profiel"}</h1>
      {signedOut ? <p><Link href="/login?next=%2Fstudio%2Fapp%2Faccount%2Fprofile">{en ? "Log in" : "Log in"}</Link> {en ? "to see your profile." : "om je profiel te zien."}</p> : null}
      {email ? <p>{email}</p> : null}
      <label className="s2-field">
        {en ? "Name" : "Naam"}
        <input value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <div className="s2-actions">
        <button type="button" className="s2-primary" onClick={() => void save()} disabled={signedOut}>{en ? "Save" : "Opslaan"}</button>
      </div>
      {saved ? <p>{saved}</p> : null}
      <p className="s2-muted">{en ? "Email and password belong to the HomeCheff account." : "E-mail en wachtwoord horen bij het centrale HomeCheff-account."}</p>
    </main>
  );
}
