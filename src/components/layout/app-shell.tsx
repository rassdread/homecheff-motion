import { ReactNode, Suspense } from "react";
import { AppShellChrome } from "@/components/layout/app-shell-chrome";
import { I18nHtmlLangSync } from "@/components/layout/i18n-html-lang-sync";
import { I18nHydrationSync } from "@/components/layout/i18n-hydration-sync";
import { LocaleSeedProvider } from "@/i18n/client";
import type { Locale } from "@/i18n";
import { StudioSessionIdentityGuard } from "@/components/identity/studio-session-identity-guard";
import { StudioAffiliateReferralBinder } from "@/components/affiliate/studio-affiliate-referral-binder";
import { StudioUtmCapture } from "@/components/acquisition/studio-utm-capture";
import { StudioCookieBanner } from "@/components/layout/studio-cookie-banner";
import { StudioMetaVisit } from "@/components/acquisition/studio-meta-visit";
import { studioMetaDeliveryConfig } from "@/server/acquisition/studio-meta";

type AppShellProps = {
  children: ReactNode;
  locale: Locale;
};

export function AppShell({ children, locale }: AppShellProps) {
  const events = studioMetaDeliveryConfig()?.events;
  const measureVisits = Boolean(events?.has("PageView") || events?.has("ViewContent"));
  const metaAvailable = measureVisits || Boolean(events?.has("InitiateCheckout"));
  return (
    <LocaleSeedProvider locale={locale}>
    <StudioSessionIdentityGuard>
      <div data-route-shell="app-shell" className="hc-viewport-width min-w-0 overflow-x-clip">
        <I18nHydrationSync />
        <I18nHtmlLangSync />
        <Suspense fallback={null}>
          <StudioAffiliateReferralBinder />
          <StudioUtmCapture />
          {measureVisits ? <StudioMetaVisit /> : null}
        </Suspense>
        <div className="flex min-w-0 w-full flex-col overflow-visible">
          <AppShellChrome>{children}</AppShellChrome>
        </div>
        <StudioCookieBanner metaAvailable={metaAvailable} />
      </div>
    </StudioSessionIdentityGuard>
    </LocaleSeedProvider>
  );
}
