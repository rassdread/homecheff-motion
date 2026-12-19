"use client";

import { useEffect } from "react";

/** One ordinary video plays at a time. Comparison players opt out with data-compare="1". */
export function SingleVideoPlayback() {
  useEffect(() => {
    const onPlay = (event: Event) => {
      const current = event.target;
      if (!(current instanceof HTMLVideoElement)) return;
      if (current.dataset.compare === "1") return;
      for (const video of document.querySelectorAll("video")) {
        if (video !== current && video.dataset.compare !== "1" && !video.paused) video.pause();
      }
    };
    document.addEventListener("play", onPlay, true);
    return () => document.removeEventListener("play", onPlay, true);
  }, []);
  return null;
}
