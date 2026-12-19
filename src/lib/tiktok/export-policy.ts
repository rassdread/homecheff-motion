export const TIKTOK_EXPORT_KIND = "tiktok-api" as const;

export type TikTokMusicChoice = {
  commercialMusicId: string;
  title: string;
  artist: string;
  songClipId: string;
  clipKind: "trending" | "full";
  previewUrl: string | null;
  previousMusicLabel: string | null;
  selectedAt: string;
};

export function tiktokExportPolicy() {
  return {
    addStudioWatermark: false,
    brandingDiscountApplies: false,
    bakeCommercialMusicIntoDownload: false,
    keepOriginalMaster: true,
    keepDialogueAndSfx: true,
    removeOriginalBackgroundMusic: true,
    customerMayDownloadCleanTikTokExport: false,
    officialMusicOnlyViaDirectPost: true,
    beatSyncPromised: false,
  };
}

export function customerMayDownloadTikTokExport(): boolean {
  return false;
}
