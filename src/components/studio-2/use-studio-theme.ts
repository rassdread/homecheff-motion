"use client";

import { useSyncExternalStore } from "react";

const THEME_KEY = "hc-studio-theme";
const THEME_EVENT = "hc-studio-theme";

export type StudioTheme = "light" | "dark";

/** Light is the default. The operating-system color scheme is not consulted. */
export function studioThemeFromStorage(stored: string | null, query: string | null): StudioTheme {
  if (query === "dark" || query === "light") return query;
  return stored === "dark" ? "dark" : "light";
}

function readTheme(): StudioTheme {
  const requested = new URLSearchParams(window.location.search).get("theme");
  return studioThemeFromStorage(window.localStorage.getItem(THEME_KEY), requested);
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener(THEME_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(THEME_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

export function useStudioTheme(): [StudioTheme, (next: StudioTheme) => void] {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "light" as const);
  function setTheme(next: StudioTheme) {
    window.localStorage.setItem(THEME_KEY, next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }
  return [theme, setTheme];
}
