"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { useActiveTranslator } from "@/i18n/client";
import { homecheffForgotPasswordHref } from "@/lib/identity/homecheff-origin";

type Props = {
  ssoEnabled: boolean;
  legacyEnabled: boolean;
  returnTo: string;
  localTest?: boolean;
};

/**
 * SP.2B — Honest Studio login presentation.
 * Password is NEVER collected on Studio for SSO path (HC hosted login).
 * Google / email route via HomeCheff IdP.
 *
 * interaction=login (default CTAs): HC continue-as when a session exists.
 * interaction=select_account: only "Use another account".
 */
export function LoginPageContent({ ssoEnabled, legacyEnabled, returnTo, localTest = false }: Props) {
  const t = useActiveTranslator();
  const [email, setEmail] = useState("");
  const [showEmailStep, setShowEmailStep] = useState(false);
  const [busy, setBusy] = useState<"google" | "email" | "switch" | null>(null);

  const ssoBase = `/auth/sso/start?returnTo=${encodeURIComponent(returnTo)}`;

  function startGoogle() {
    setBusy("google");
    window.location.assign(`${ssoBase}&intent=google&interaction=login`);
  }

  function startEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ssoEnabled) return;
    setBusy("email");
    const hint = email.trim();
    const qs = hint
      ? `&email=${encodeURIComponent(hint)}&intent=password&interaction=login`
      : `&intent=password&interaction=login`;
    window.location.assign(`${ssoBase}${qs}`);
  }

  function startSwitchAccount() {
    setBusy("switch");
    window.location.assign(
      `${ssoBase}&intent=login&interaction=select_account`,
    );
  }

  return (
    <main className="s2-auth">
      {localTest ? (
        <form action="/api/auth/local-test-customer" method="post">
          <button type="submit" className="s2-primary">Open lokale testomgeving als Steve</button>
          <p className="s2-muted">Alleen op deze computer, alleen de lokale test. Het gewone wachtwoord hoort hier niet.</p>
        </form>
      ) : null}
      <p className="s2-muted">{t("auth.login.brandStudio")}</p>
      <h1>{t("auth.login.welcomeBack")}</h1>
      <p>{t("auth.login.oneAccountLine")}</p>

      {ssoEnabled ? (
        <>
          <button type="button" onClick={startGoogle} disabled={busy !== null} className="s2-quiet s2-google">
            <GoogleMark />
            {busy === "google" ? t("auth.login.continuing") : t("auth.login.continueGoogle")}
          </button>
          <p className="s2-muted">{t("auth.login.or")}</p>
          {!showEmailStep ? (
            <button type="button" onClick={() => setShowEmailStep(true)} disabled={busy !== null} className="s2-primary">
              {t("auth.login.continueEmail")}
            </button>
          ) : (
            <form onSubmit={startEmail} className="s2-stack">
              <label className="s2-field" htmlFor="studio-sso-email">
                {t("auth.login.emailHintPlaceholder")}
                <input
                  id="studio-sso-email"
                  type="email"
                  name="email"
                  autoComplete="username"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder={t("auth.login.emailHintPlaceholder")}
                  data-testid="studio-sso-email-input"
                />
              </label>
              <button type="submit" disabled={busy !== null} className="s2-primary" data-testid="studio-sso-email-submit">
                {busy === "email" ? t("auth.login.continuing") : t("auth.login.continueEmail")}
              </button>
            </form>
          )}
          <button type="button" onClick={startSwitchAccount} disabled={busy !== null} className="s2-quiet">
            {t("auth.login.useAnotherAccount")}
          </button>
          <p><a href={homecheffForgotPasswordHref()}>{t("auth.login.forgotPassword")}</a></p>
          <p>
            {t("auth.login.noAccount")}{" "}
            <Link href={`/signup?next=${encodeURIComponent(returnTo)}`}>{t("auth.signup.link")}</Link>
          </p>
          {legacyEnabled ? (
            <details>
              <summary>{t("auth.login.legacySummary")}</summary>
              <AuthForm mode="login" afterLoginPath={returnTo} />
            </details>
          ) : null}
        </>
      ) : legacyEnabled ? (
        <>
          <p>{t("auth.login.nativeSubtitle")}</p>
          <AuthForm mode="login" afterLoginPath={returnTo} />
          <p><a href={homecheffForgotPasswordHref()}>{t("auth.login.forgotPassword")}</a></p>
          <p>
            {t("auth.login.noAccount")} <Link href={`/signup?next=${encodeURIComponent(returnTo)}`}>{t("auth.signup.link")}</Link>
          </p>
          <p><Link href="/studio/app">Studio</Link></p>
        </>
      ) : (
        <p>{t("auth.login.unavailable")}</p>
      )}
    </main>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.9 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.3-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 16.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 16.3 4 9.6 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.3 26.7 36 24 36c-5.3 0-9.7-3.1-11.3-7.5l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4.1 5.5l.1.1 6.2 5.2C39.2 36.4 44 31.3 44 24c0-1.2-.1-2.3-.4-3.5z"
      />
    </svg>
  );
}
