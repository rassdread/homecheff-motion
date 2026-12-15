"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { useActiveTranslator } from "@/i18n/client";
import { loginHref } from "@/lib/auth-login-href";

type SignupPageContentProps = {
  inviteFromQuery: string;
  showBootstrapHint: boolean;
  /** When true, registration is IdP-backed (HomeCheff). */
  ssoEnabled: boolean;
  registerHref: string;
};

export function SignupPageContent({
  inviteFromQuery,
  showBootstrapHint,
  ssoEnabled,
  registerHref,
}: SignupPageContentProps) {
  const t = useActiveTranslator();
  const searchParams = useSearchParams();
  const loginLink = loginHref(searchParams.get("next"));

  return (
    <main className="s2-auth">
      <p className="s2-muted">{t("auth.login.brandStudio")}</p>
      <h1>{t("auth.signup.title")}</h1>
      <p>{t("auth.signup.subtitle")}</p>
      {showBootstrapHint && !ssoEnabled ? <p>{t("auth.signup.bootstrapHint")}</p> : null}
      {ssoEnabled ? (
        <a className="s2-primary" href={registerHref}>{t("auth.signup.createAccount")}</a>
      ) : (
        <AuthForm mode="signup" inviteToken={inviteFromQuery} />
      )}
      <p>
        {t("auth.signup.hasAccount")} <Link href={loginLink}>{t("auth.login.link")}</Link>
      </p>
    </main>
  );
}
