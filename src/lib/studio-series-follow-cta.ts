/**
 * Optional follow call-to-action on the existing series end card.
 * Official HomeCheff episodes use the locked two-line close.
 * Customer series can switch the line on and edit their own text.
 */

import { isOfficialHomeCheffSeriesTitle, COMMERCIAL_TEXT_STYLE } from "@/lib/studio-official-series-outro";

export const DEFAULT_SERIES_FOLLOW_CTA_LEAD = "Benieuwd naar onze andere avonturen?";
export const DEFAULT_SERIES_FOLLOW_CTA = "Volg ons voor meer afleveringen!";
export const SERIES_FOLLOW_CTA_SECONDS = 4;
export const SERIES_FOLLOW_CTA_FADE_SECONDS = 0.45;
export const SERIES_FOLLOW_CTA_GREEN = "#12A870";
export const OFFICIAL_FOLLOW_CTA_OVERLAYS = {
  portrait1620: "public/studio/official-series-outro/follow-cta-1080x1620.png",
  portrait1920: "public/studio/official-series-outro/follow-cta-1080x1920.png",
} as const;

const LEGACY_FOLLOW_CTA = "Volg ons voor meer afleveringen!";

export type SeriesFollowCtaPlan = {
  enabled: boolean;
  officialLayout: boolean;
  lead: string | null;
  text: string;
  startSeconds: number;
  endSeconds: number;
  fadeSeconds: number;
  x: "center";
  yRatio: number;
  leadFill: "white";
  followFill: string;
  bold: true;
  outline: true;
  blackBackground: false;
  spoken: false;
  extraEndCard: false;
  emojiIncluded: false;
};

export function defaultSeriesFollowCtaEnabled(input: {
  title?: string | null;
  officialSeries?: boolean;
  enabled?: boolean | null;
}): boolean {
  if (typeof input.enabled === "boolean") return input.enabled;
  return input.officialSeries === true || isOfficialHomeCheffSeriesTitle(input.title);
}

export function usesOfficialFollowCtaLayout(input: {
  title?: string | null;
  officialSeries?: boolean;
  text?: string | null;
}): boolean {
  const official = input.officialSeries === true || isOfficialHomeCheffSeriesTitle(input.title);
  if (!official) return false;
  const text = (input.text ?? "").trim();
  return !text || text === LEGACY_FOLLOW_CTA || text === DEFAULT_SERIES_FOLLOW_CTA || text === `${DEFAULT_SERIES_FOLLOW_CTA_LEAD}\n${DEFAULT_SERIES_FOLLOW_CTA}`;
}

export function seriesFollowCtaPlan(input: {
  durationSeconds: number;
  title?: string | null;
  officialSeries?: boolean;
  enabled?: boolean | null;
  text?: string | null;
}): SeriesFollowCtaPlan {
  const enabled = defaultSeriesFollowCtaEnabled(input);
  const officialLayout = usesOfficialFollowCtaLayout(input);
  const text = officialLayout ? DEFAULT_SERIES_FOLLOW_CTA : ((input.text ?? "").trim() || DEFAULT_SERIES_FOLLOW_CTA);
  const endSeconds = Math.max(0, input.durationSeconds);
  const startSeconds = Math.max(0, endSeconds - SERIES_FOLLOW_CTA_SECONDS);
  return {
    enabled,
    officialLayout,
    lead: officialLayout ? DEFAULT_SERIES_FOLLOW_CTA_LEAD : null,
    text,
    startSeconds,
    endSeconds,
    fadeSeconds: SERIES_FOLLOW_CTA_FADE_SECONDS,
    x: "center",
    yRatio: officialLayout ? 0.61 : 0.628,
    leadFill: "white",
    followFill: officialLayout ? SERIES_FOLLOW_CTA_GREEN : "white",
    bold: true,
    outline: true,
    blackBackground: false,
    spoken: false,
    extraEndCard: false,
    emojiIncluded: false,
  };
}

export function officialFollowCtaOverlayPath(height: number): string {
  return height <= 1620 ? OFFICIAL_FOLLOW_CTA_OVERLAYS.portrait1620 : OFFICIAL_FOLLOW_CTA_OVERLAYS.portrait1920;
}

export function seriesFollowCtaDrawtext(input: {
  fontBold: string;
  plan: SeriesFollowCtaPlan;
}): string | null {
  if (!input.plan.enabled || !input.plan.text) return null;
  const start = input.plan.startSeconds.toFixed(3);
  const fadeEnd = (input.plan.startSeconds + input.plan.fadeSeconds).toFixed(3);
  const alpha = `if(lt(t,${start}),0,if(lt(t,${fadeEnd}),(t-${start})/${input.plan.fadeSeconds.toFixed(3)},1))`;
  const line = (text: string, y: string, size: number, color: string) => {
    const safe = text.replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "\\'");
    return [
      `drawtext=fontfile='${input.fontBold}'`,
      `text='${safe}'`,
      "x=(w-text_w)/2",
      `y=${y}`,
      `fontsize=${size}`,
      `fontcolor=${color}`,
      `borderw=${COMMERCIAL_TEXT_STYLE.outlineWidth}`,
      "bordercolor=black@0.78",
      `shadowx=${COMMERCIAL_TEXT_STYLE.shadowX}`,
      `shadowy=${COMMERCIAL_TEXT_STYLE.shadowY}`,
      "shadowcolor=black@0.42",
      `alpha='${alpha}'`,
      `enable='gte(t,${start})'`,
    ].join(":");
  };
  if (input.plan.officialLayout && input.plan.lead) {
    return [
      line(input.plan.lead, "h*0.568", 30, "white"),
      line(input.plan.text, "h*0.610", 42, SERIES_FOLLOW_CTA_GREEN),
    ].join(",");
  }
  return line(input.plan.text, `h*${input.plan.yRatio}`, 34, "white");
}
