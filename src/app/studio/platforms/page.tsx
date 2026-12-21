"use client";

import { useEffect, useSyncExternalStore } from "react";
import { ALWAYS_START_LAST_KEY, LAST_PLATFORM_KEY, PLATFORM_CHOICES, isLocalUnifiedHost, nextLaunchPlatform, parsePlatform, platformSwitchHref, type HomecheffPlatform } from "@/lib/homecheff-unified-app";

function subscribeAlways(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("hc-always-start-last", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("hc-always-start-last", onStoreChange);
  };
}

function readAlwaysLast() {
  return window.localStorage.getItem(ALWAYS_START_LAST_KEY) === "1";
}

export default function PlatformsPage() {
  const alwaysLast = useSyncExternalStore(subscribeAlways, readAlwaysLast, () => false);
  useEffect(() => {
    const last = parsePlatform(window.localStorage.getItem(LAST_PLATFORM_KEY));
    const always = window.localStorage.getItem(ALWAYS_START_LAST_KEY) === "1";
    const next = nextLaunchPlatform({ lastPlatform: last, alwaysStartLast: always, firstOpen: !last });
    const stay = new URLSearchParams(window.location.search).get("stay");
    if (!stay && next !== "chooser") window.location.replace(platformSwitchHref(next, { local: isLocalUnifiedHost(window.location.hostname) }));
  }, []);

  function choose(platform: HomecheffPlatform) {
    window.localStorage.setItem(LAST_PLATFORM_KEY, platform);
    window.location.assign(platformSwitchHref(platform, { local: isLocalUnifiedHost(window.location.hostname) }));
  }

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: 24 }}>
      <h1>HomeCheff</h1>
      <p>Kies het platform waarmee je verder wilt.</p>
      <div style={{ display: "grid", gap: 12 }}>
        {PLATFORM_CHOICES.map((choice) => (
          <button key={choice.id} type="button" onClick={() => choose(choice.id)} style={{ minHeight: 72, borderRadius: 16, border: "1px solid #d7dee8", background: "white", textAlign: "left", padding: 16 }}>
            <strong>{choice.label}</strong>
          </button>
        ))}
      </div>
      <label style={{ display: "block", marginTop: 16 }}>
        <input
          type="checkbox"
          checked={alwaysLast}
          onChange={(event) => {
            window.localStorage.setItem(ALWAYS_START_LAST_KEY, event.target.checked ? "1" : "0");
            window.dispatchEvent(new Event("hc-always-start-last"));
          }}
        />{" "}
        Altijd starten met mijn laatste platform
      </label>
    </main>
  );
}
