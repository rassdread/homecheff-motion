"use client";

import { useEffect, useState } from "react";

export function useTikTokInternalAccess(): boolean {
  return useTikTokInternalAccessState() === "allowed";
}

export function useTikTokInternalAccessState(): "loading" | "allowed" | "denied" {
  const [state, setState] = useState<"loading" | "allowed" | "denied">("loading");
  useEffect(() => {
    let cancelled = false;
    void fetch("/api/studio/tiktok/access", { cache: "no-store" })
      .then(async (response) => {
        if (cancelled) return;
        if (!response.ok) {
          setState("denied");
          return;
        }
        const body = (await response.json()) as { allowed?: boolean };
        setState(body.allowed === true ? "allowed" : "denied");
      })
      .catch(() => {
        if (!cancelled) setState("denied");
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}
