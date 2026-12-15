"use client";

import Link from "next/link";
import { useLocale } from "@/i18n/client";
import { homecheffForgotPasswordHref } from "@/lib/identity/homecheff-origin";

export default function SecurityPage() {
  const [locale] = useLocale();
  const en = locale === "en";
  return (
    <main>
      <h1>{en ? "Security" : "Beveiliging"}</h1>
      <p>{en ? "Email, password and account recovery stay with the existing HomeCheff account. Studio does not store that password." : "E-mail, wachtwoord en accountherstel lopen via het bestaande HomeCheff-account. Studio bewaart dat wachtwoord niet."}</p>
      <div className="s2-stack">
        <a className="s2-row" href={homecheffForgotPasswordHref()}><span>{en ? "Reset password" : "Wachtwoord herstellen"}</span></a>
        <Link className="s2-row" href="/signup"><span>{en ? "Create an account" : "Account aanmaken"}</span></Link>
      </div>
    </main>
  );
}
