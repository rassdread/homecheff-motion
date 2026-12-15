"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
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
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Studio2Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [balance, setBalance] = useState<string>("…");
  const storedTheme = typeof window === "undefined" ? null : window.localStorage.getItem("hc-studio-theme");
  if ((storedTheme === "dark" || storedTheme === "light") && storedTheme !== theme) {
    setTheme(storedTheme);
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
          <strong>Studio</strong>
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
    </div>
  );
}
