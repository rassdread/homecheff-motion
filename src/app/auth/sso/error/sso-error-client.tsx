"use client";

import Link from "next/link";
import {
  STUDIO_SSO_ERROR_CODES,
  type StudioSsoErrorCode,
} from "@/lib/identity/sso/errors";
import { useActiveTranslator } from "@/i18n/client";
import type { TranslationKey } from "@/i18n";

function isErrorCode(raw: string | undefined): raw is StudioSsoErrorCode {
  return Boolean(raw && (STUDIO_SSO_ERROR_CODES as readonly string[]).includes(raw));
}

function messageKey(code: StudioSsoErrorCode): TranslationKey {
  return `auth.sso.error.${code}` as TranslationKey;
}

function titleKey(code: StudioSsoErrorCode): TranslationKey {
  if (code === "IDENTITY_MAPPING_CONFLICT" || code === "IDENTITY_EMAIL_COLLISION") {
    return "auth.sso.error.title.collision";
  }
  if (code === "IDENTITY_NOT_LINKED") {
    return "auth.sso.error.title.notLinked";
  }
  if (code === "RETRY_LATER") {
    return "auth.sso.error.title.retry";
  }
  return "auth.sso.error.title.generic";
}

export default function StudioSsoErrorClient({
  codeRaw,
  hasLegacySession,
}: {
  codeRaw: string | undefined;
  hasLegacySession: boolean;
}) {
  const t = useActiveTranslator();
  const code = isErrorCode(codeRaw) ? codeRaw : "EXCHANGE_FAILED";
  const isCollision =
    code === "IDENTITY_MAPPING_CONFLICT" || code === "IDENTITY_EMAIL_COLLISION";
  const showClaim = isCollision || (code === "IDENTITY_NOT_LINKED" && hasLegacySession);

  return (
    <main className="s2-auth">
          <p className="s2-muted">{t("auth.login.brandStudio")}</p>
          <h1>{t(titleKey(code))}</h1>
          <p>{t(messageKey(code))}</p>
          <p className="s2-muted" aria-hidden>
            {code}
          </p>
          <div className="s2-actions">
            {showClaim || isCollision ? (
              <>
                {showClaim ? (
                  <Link className="s2-primary" href="/auth/sso/start?intent=claim&returnTo=%2Faccount%2Fsettings">
                    {t("auth.sso.error.cta.linkStudio")}
                  </Link>
                ) : null}
                <Link className="s2-quiet" href="/auth/sso/start?interaction=select_account&returnTo=%2F">
                  {t("auth.sso.error.cta.otherAccount")}
                </Link>
                <Link className="s2-quiet" href="/login">{t("auth.login.backToLogin")}</Link>
              </>
            ) : (
              <>
                <Link className="s2-primary" href="/auth/sso/start?interaction=select_account&returnTo=%2F">
                  {t("auth.sso.error.cta.otherAccount")}
                </Link>
                <Link className="s2-quiet" href="/auth/sso/start?returnTo=%2F">{t("auth.login.tryAgain")}</Link>
                <Link className="s2-quiet" href="/login">{t("auth.login.backToLogin")}</Link>
                <Link className="s2-quiet" href="/studio/app">Studio</Link>
              </>
            )}
          </div>
    </main>
  );
}
