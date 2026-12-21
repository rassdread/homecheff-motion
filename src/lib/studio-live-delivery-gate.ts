/**
 * A live production is not complete when requested text layers are missing.
 * Duration match or a finished provider job is not delivery proof.
 */

export type LiveDeliveryRequest = {
  dialogue: boolean;
  subtitles: boolean;
  commercialText: boolean;
  branding: boolean;
  endCard: boolean;
};

export type LiveDeliveryAssets = {
  masterUrl?: string | null;
  standaloneUrl?: string | null;
  brandedUrl?: string | null;
  subtitledUrl?: string | null;
  srtUrl?: string | null;
  fullUrl?: string | null;
  endCard?: boolean;
  commercialText?: boolean;
};

export function liveDeliveryMissing(request: LiveDeliveryRequest, assets: LiveDeliveryAssets): string[] {
  const missing: string[] = [];
  if (!assets.masterUrl) missing.push("master");
  if (!assets.standaloneUrl) missing.push("standalone");
  if (request.subtitles && !assets.srtUrl) missing.push("srt");
  if (request.subtitles && !assets.subtitledUrl) missing.push("subtitled");
  if (request.branding && !assets.brandedUrl) missing.push("branding");
  if (request.endCard && assets.endCard !== true) missing.push("endcard");
  if (request.commercialText && assets.commercialText !== true) missing.push("commercial-text");
  if (request.subtitles && request.branding && !assets.fullUrl) missing.push("full");
  return missing;
}

export function liveDeliveryComplete(request: LiveDeliveryRequest, assets: LiveDeliveryAssets): boolean {
  return liveDeliveryMissing(request, assets).length === 0;
}

export function defaultLiveDeliveryRequest(input: { hasDialogue: boolean; hasCommercial: boolean; branding?: boolean }): LiveDeliveryRequest {
  return {
    dialogue: input.hasDialogue,
    subtitles: input.hasDialogue,
    commercialText: input.hasCommercial,
    branding: input.branding !== false,
    endCard: true,
  };
}
