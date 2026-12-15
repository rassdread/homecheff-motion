"use client";

import { useSyncExternalStore } from "react";

const THEME_KEY = "hc-studio-theme";
const THEME_EVENT = "hc-studio-theme";

export type StudioTheme = "light" | "dark";

function readTheme(): StudioTheme {
  const requested = new URLSearchParams(window.location.search).get("theme");
  if (requested === "dark" || requested === "light") return requested;
  return window.localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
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
