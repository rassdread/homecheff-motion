"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Studio2Ecosystem } from "@/components/studio-2/studio-2-ecosystem";
import "./studio-2.css";

const NAV = [
  { href: "/studio/app", label: "Studio" },
  { href: "/studio/app/projects", label: "Projecten" },
  { href: "/studio/app/library", label: "Bibliotheek" },
  { href: "/studio/app/account", label: "Account" },
] as const;

function current(pathname: string, href: string): boolean {
  if (href === "/studio/app") {
    return pathname === "/studio/app" || pathname.startsWith("/studio/app/presets") || pathname.startsWith("/studio/creative");
  }
  if (href === "/studio/app/projects") {
    return pathname.startsWith("/studio/app/projects") || pathname.startsWith("/videos");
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
    return pathname.startsWith("/studio/app/account") || pathname.startsWith("/account") || pathname === "/login" || pathname === "/signup";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Studio2Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [balance, setBalance] = useState<string>("…");
  const [ecosystemOpen, setEcosystemOpen] = useState(false);
  const requestedTheme = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("theme");
  const storedTheme = requestedTheme === "dark" || requestedTheme === "light"
    ? requestedTheme
    : typeof window === "undefined" ? null : window.localStorage.getItem("hc-studio-theme");
  if ((storedTheme === "dark" || storedTheme === "light") && storedTheme !== theme) {
    setTheme(storedTheme);
    if (typeof window !== "undefined") window.localStorage.setItem("hc-studio-theme", storedTheme);
  }

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/me/hc-wallet", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("unavailable");
        const body = (await response.json()) as { availableHc?: number | null };
        if (cancelled) return;
        setBalance(typeof body.availableHc === "number" ? `${body.availableHc} HC` : "Onbekend");
      })
      .catch(() => {
        if (!cancelled) setBalance("Onbekend");
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    window.localStorage.setItem("hc-studio-theme", next);
  }

  return (
    <div className="s2" data-theme={theme}>
      <aside className="s2-rail" aria-label="Hoofdmenu">
        <Link href="/studio/app" className="s2-mark" aria-label="Studio">
          H
        </Link>
        <button type="button" className="s2-eco" aria-label="Meer van HomeCheff" onClick={() => setEcosystemOpen(true)}>
          Meer
        </button>
        {NAV.map((item) => (
          <Link key={item.href} href={item.href} aria-current={current(pathname, item.href) ? "page" : undefined}>
            {item.label}
          </Link>
        ))}
        <div className="s2-grow" />
        <div className="s2-balance">{balance}</div>
        <button type="button" className="s2-theme" onClick={toggleTheme}>
          {theme === "dark" ? "Licht" : "Donker"}
        </button>
      </aside>
      <div className="s2-stage">
        <div className="s2-top">
          <button type="button" className="s2-quiet" onClick={() => setEcosystemOpen(true)}>Meer van HomeCheff</button>
          <span>{balance}</span>
        </div>
        <div className="s2-view">{children}</div>
      </div>
      <nav className="s2-tabbar" aria-label="Hoofdmenu">
        {NAV.map((item) => (
          <Link key={item.href} href={item.href} aria-current={current(pathname, item.href) ? "page" : undefined}>
            {item.label}
          </Link>
        ))}
      </nav>
      <Studio2Ecosystem open={ecosystemOpen} onClose={() => setEcosystemOpen(false)} />
    </div>
  );
}
