"use client";

import { useEffect, useState } from "react";
import {
  previewStudioAiHomeCredits,
  type StudioCreditPreviewResponse,
} from "@/lib/studio-ai-home-client";
import type { CanonicalPreviewStatus } from "@/lib/canonical-premium-spend-gate";

type Preview = StudioCreditPreviewResponse["preview"];

type LoadedPreview = {
  key: string;
  preview: Preview | null;
  failed: boolean;
};

export function useCanonicalActionPreview(
  actionType: string,
  enabled: boolean,
  refreshKey: string
): { status: CanonicalPreviewStatus; preview: Preview | null } {
  const [loaded, setLoaded] = useState<LoadedPreview | null>(null);
  const key = `${actionType}:${refreshKey}`;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let cancelled = false;
    void previewStudioAiHomeCredits(actionType).then((result) => {
      if (cancelled) {
        return;
      }
      if (!result.ok || !result.preview?.meter) {
        setLoaded({ key, preview: null, failed: true });
        return;
      }
      setLoaded({ key, preview: result.preview, failed: false });
    });
    return () => {
      cancelled = true;
    };
  }, [actionType, enabled, key]);

  if (!enabled) {
    return { status: "idle", preview: null };
  }
  if (!loaded || loaded.key !== key) {
    return { status: "loading", preview: null };
  }
  if (loaded.failed || !loaded.preview) {
    return { status: "error", preview: null };
  }
  return { status: "ready", preview: loaded.preview };
}
