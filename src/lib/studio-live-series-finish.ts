/**
 * Reusable series finish.
 * Commercial cards, badge and end card stay separately configurable layers.
 */

export type SeriesFinishLayer = {
  id: "badge" | "market" | "studio" | "endcard";
  file: string;
  configurable: true;
};

export type SeriesFinishProfile = {
  id: string;
  subtitle: {
    font: string;
    size: number;
    color: string;
    background: string;
    opacity: number;
    radius: number;
    lineGap: number;
    marginV: number;
    raisedMarginV: number;
  };
  layers: SeriesFinishLayer[];
  commercialCards: Array<{ id: "market" | "studio"; lines: string[] }>;
  endCard: { lines: string[]; logo: true };
  followCta: { enabled: boolean; lead: string; text: string; seconds: 4 };
  badgePermanent: true;
};

export const SERIES_FINISH_V73: SeriesFinishProfile = {
  id: "homecheff-series-v73",
  subtitle: {
    font: "Arial",
    size: 46,
    color: "#FFFFFF",
    background: "#1C1C1C",
    opacity: 0.8,
    radius: 14,
    lineGap: 0,
    marginV: 310,
    raisedMarginV: 620,
  },
  layers: [
    { id: "badge", file: "public/studio/layers-v73/credit-badge.png", configurable: true },
    { id: "market", file: "public/studio/layers-v73/market.png", configurable: true },
    { id: "studio", file: "public/studio/layers-v73/studio.png", configurable: true },
    { id: "endcard", file: "public/studio/layers-v73/endcard.png", configurable: true },
  ],
  commercialCards: [
    { id: "market", lines: ["Zelf gekookt, gemaakt of gekweekt?", "Ontdek en verkoop op HomeCheff", "homecheff.eu"] },
    { id: "studio", lines: ["En deze video?", "Die maak je zelf met HomeCheff Studio", "homecheff.eu"] },
  ],
  endCard: { lines: ["HomeCheff", "homecheff.eu"], logo: true },
  followCta: { enabled: true, lead: "Benieuwd naar onze andere avonturen?", text: "Volg ons voor meer afleveringen!", seconds: 4 },
  badgePermanent: true,
};

export function hideSubtitleOnEndCard<T extends { start: number; end: number }>(cue: T, poseStart: number): T | null {
  if (cue.start >= poseStart - 0.04) return null;
  if (cue.end > poseStart) return { ...cue, end: Math.max(cue.start + 0.2, poseStart - 0.04) };
  return cue;
}
