"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HomeCheffBrandMark } from "@/components/brand/homecheff-brand-mark";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Studio2Ecosystem } from "@/components/studio-2/studio-2-ecosystem";
import { useStudioTheme } from "@/components/studio-2/use-studio-theme";
import { studioBalanceLabel } from "@/lib/studio-2-balance-label";
import { useLocale } from "@/i18n/client";
import { alignStudioLocaleWhenUnset } from "@/i18n";
import { studioLoginHref } from "@/lib/studio-2-access";
import { studioBackTarget } from "@/lib/studio-2-back";
import "./studio-2.css";

const NAV = [
  { href: "/studio/app", label: { nl: "Studio", en: "Studio" } },
  { href: "/studio/app/projects", label: { nl: "Mijn producties", en: "My productions" } },
  { href: "/studio/app/library", label: { nl: "Bibliotheek", en: "Library" } },
  { href: "/studio/app/account", label: { nl: "Account", en: "Account" } },
] as const;

function current(pathname: string, href: string): boolean {
  if (href === "/studio/app") {
    return pathname === "/studio/app" || pathname.startsWith("/studio/app/presets") || pathname.startsWith("/studio/app/proposal") || pathname.startsWith("/studio/creative") || pathname.startsWith("/animate/instant") || pathname === "/studio";
  }
  if (href === "/studio/app/projects") {
    return pathname.startsWith("/studio/app/projects") || pathname.startsWith("/videos") || pathname.startsWith("/projects") || (pathname.startsWith("/animate/") && !pathname.startsWith("/animate/instant")) || pathname.startsWith("/motion") || pathname.startsWith("/publish/") || pathname.startsWith("/editor/");
  }
  if (href === "/studio/app/library") {
    return (
      pathname.startsWith("/studio/app/library") ||
      pathname.startsWith("/studio/characters") ||
      pathname.startsWith("/studio/assets") ||
      pathname.startsWith("/studio/locations") ||
      pathname.startsWith("/studio/worlds") ||
      pathname.startsWith("/studio/props") ||
      pathname.startsWith("/studio/photo-video")
    );
  }
  if (href === "/studio/app/account") {
    return pathname.startsWith("/studio/app/account") || pathname.startsWith("/account") || pathname.startsWith("/mijn-verbruik") || pathname === "/login" || pathname === "/signup";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Studio2Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const search = useSyncExternalStore(
    () => () => undefined,
    () => window.location.search,
    () => "",
  );
  const back = studioBackTarget(pathname, search);
  const [locale] = useLocale();
  const [theme, setTheme] = useStudioTheme();
  const [balance, setBalance] = useState<string>("…");
  const [balanceNeedsLogin, setBalanceNeedsLogin] = useState(false);
  const [balanceAttempt, setBalanceAttempt] = useState(0);
  const [ecosystemOpen, setEcosystemOpen] = useState(false);
  const ecosystemOpener = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    alignStudioLocaleWhenUnset();
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/me/hc-wallet", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          if (!cancelled) {
            setBalanceNeedsLogin(true);
            setBalance(locale === "en" ? "Sign in" : "Inloggen");
          }
          return;
        }
        if (!response.ok) throw new Error("unavailable");
        const body = (await response.json()) as { availableHc?: number | null; centralAvailable?: boolean };
        if (cancelled) return;
        setBalanceNeedsLogin(false);
        setBalance(studioBalanceLabel({
          availableHc: typeof body.availableHc === "number" ? body.availableHc : null,
          centralAvailable: body.centralAvailable !== false,
          locale,
        }));
      })
      .catch(() => {
        if (!cancelled) setBalance(locale === "en" ? "Balance unavailable" : "Saldo niet beschikbaar");
      });
    return () => {
      cancelled = true;
    };
  }, [pathname, balanceAttempt, locale]);

  useEffect(() => {
    const refresh = () => setBalanceAttempt((value) => value + 1);
    window.addEventListener("hc-studio-wallet", refresh);
    return () => window.removeEventListener("hc-studio-wallet", refresh);
  }, []);

  function openEcosystem(event: React.MouseEvent<HTMLButtonElement>) {
    ecosystemOpener.current = event.currentTarget;
    setEcosystemOpen(true);
  }

  function closeEcosystem() {
    setEcosystemOpen(false);
    ecosystemOpener.current?.focus();
  }

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    window.localStorage.setItem("hc-studio-theme", next);
  }

  return (
    <div className="s2" data-theme={theme}>
      <aside className="s2-rail" aria-label="Hoofdmenu">
        <Link href="/studio/app" className="s2-mark" aria-label="HomeCheff Studio">
          <HomeCheffBrandMark size="sm" priority />
          <span className="s2-mark-name">Studio</span>
        </Link>
        <button type="button" className="s2-eco" aria-label={locale === "en" ? "More from HomeCheff" : "Meer van HomeCheff"} aria-expanded={ecosystemOpen} aria-haspopup="dialog" onClick={openEcosystem}>
          {locale === "en" ? "More" : "Meer"}
        </button>
        {NAV.map((item) => (
          <Link key={item.href} href={item.href} aria-current={current(pathname, item.href) ? "page" : undefined}>
            {item.label[locale]}
          </Link>
        ))}
        <div className="s2-grow" />
        <button type="button" className="s2-balance" onClick={() => {
          if (balanceNeedsLogin) {
            window.location.assign(studioLoginHref(`${pathname}${search}`));
            return;
          }
          setBalanceAttempt((value) => value + 1);
        }}>{balance}</button>
        <button type="button" className="s2-theme" onClick={toggleTheme}>
          {theme === "dark" ? (locale === "en" ? "Light" : "Licht") : (locale === "en" ? "Dark" : "Donker")}
        </button>
      </aside>
      <div className="s2-stage">
        <div className="s2-top">
          <Link href="/studio/app" className="s2-mobile-mark" aria-label="HomeCheff Studio">
            <HomeCheffBrandMark size="sm" priority />
          </Link>
          <button type="button" className="s2-quiet s2-eco-open" aria-expanded={ecosystemOpen} aria-haspopup="dialog" onClick={openEcosystem}>{locale === "en" ? "More from HomeCheff" : "Meer van HomeCheff"}</button>
          <button type="button" className="s2-quiet" onClick={() => {
            if (balanceNeedsLogin) {
              window.location.assign(studioLoginHref(`${pathname}${search}`));
              return;
            }
            setBalanceAttempt((value) => value + 1);
          }}>{balance}</button>
        </div>
        <div className="s2-view">
          {back ? <Link className="s2-back" href={back.href}>← {locale === "en" ? back.en : back.nl}</Link> : null}
          {children}
        </div>
      </div>
      <nav className="s2-tabbar" aria-label="Hoofdmenu">
        {NAV.map((item) => (
          <Link key={item.href} href={item.href} aria-current={current(pathname, item.href) ? "page" : undefined}>
            {item.label[locale]}
          </Link>
        ))}
      </nav>
      <Studio2Ecosystem open={ecosystemOpen} onClose={closeEcosystem} />
    </div>
  );
}
