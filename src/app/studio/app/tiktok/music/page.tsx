"use client";

import { TikTokInternalGate } from "@/components/studio-2/tiktok-internal-gate";
import { TikTokMusicLibrary } from "@/components/studio-2/tiktok-music-library";
import { useLocale } from "@/i18n/client";

export default function TikTokMusicPage() {
  const [locale] = useLocale();
  return (
    <TikTokInternalGate en={locale === "en"}>
      <TikTokMusicLibrary />
    </TikTokInternalGate>
  );
}
