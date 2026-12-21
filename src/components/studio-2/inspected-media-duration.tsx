"use client";

import { useEffect, useState } from "react";

/** Reads duration from the media file. Zero and missing values stay unknown. */
export function useInspectedMediaDuration(src: string | null | undefined): number | null {
  const [seconds, setSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (!src) {
      queueMicrotask(() => setSeconds(null));
      return;
    }
    let cancelled = false;
    const video = document.createElement("video");
    video.preload = "metadata";
    const apply = () => {
      if (cancelled) return;
      const value = video.duration;
      setSeconds(Number.isFinite(value) && value > 0.05 ? value : null);
    };
    video.addEventListener("loadedmetadata", apply);
    video.addEventListener("error", () => {
      if (!cancelled) setSeconds(null);
    });
    video.src = src;
    return () => {
      cancelled = true;
      video.removeAttribute("src");
      video.load();
    };
  }, [src]);

  return seconds;
}

export function formatInspectedDuration(seconds: number | null, locale: "nl" | "en"): string {
  if (seconds == null) {
    return locale === "en" ? "Duration unknown" : "Duur onbekend";
  }
  const rounded = Math.round(seconds * 10) / 10;
  const text = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1).replace(".", locale === "nl" ? "," : ".");
  return locale === "en" ? `${text} seconds` : `${text} seconden`;
}
