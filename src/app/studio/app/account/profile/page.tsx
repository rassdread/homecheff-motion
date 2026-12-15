"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Profile = { displayName?: string; locale?: string; email?: string };

export default function ProfilePage() {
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
      .catch(() => setSaved("Het profiel is nu niet beschikbaar."));
  }, []);

  async function save() {
    const response = await fetch("/api/me/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: name }),
    });
    setSaved(response.ok ? "Opgeslagen." : "De naam is niet opgeslagen.");
  }

  return (
    <main>
      <p><Link href="/studio/app/account">Account</Link></p>
      <h1>Mijn profiel</h1>
      {signedOut ? <p><Link href="/login?next=%2Fstudio%2Fapp%2Faccount%2Fprofile">Log in</Link> om je profiel te zien.</p> : null}
      {email ? <p>{email}</p> : null}
      <label className="s2-field">
        Naam
        <input value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <div className="s2-actions">
        <button type="button" className="s2-primary" onClick={() => void save()} disabled={signedOut}>Opslaan</button>
      </div>
      {saved ? <p>{saved}</p> : null}
      <p className="s2-muted">E-mail en wachtwoord horen bij het centrale HomeCheff-account.</p>
    </main>
  );
}
