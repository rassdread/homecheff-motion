/**
 * HomeCheff Official Series Outro.
 * Official series data stays on official HomeCheff episodes.
 * Customer productions use the adaptable end card with their own branding.
 */

export const OFFICIAL_SERIES_OUTRO_NAME = "HomeCheff Official Series Outro";
export const OFFICIAL_SERIES_OUTRO_VERSION = 1;

export const SOCIAL_SAFE_AREA = {
  left: 0.06,
  right: 0.06,
  top: 0.08,
  bottom: 0.14,
} as const;

export const COMMERCIAL_TEXT_STYLE = {
  fill: "white",
  outline: "black@0.78",
  outlineWidth: 3,
  shadowX: 2,
  shadowY: 3,
  shadow: "black@0.42",
  blackBackground: false,
} as const;

export type OfficialSeriesOutroCopy = {
  lead: string;
  headline: string;
  website: string;
};

export type CustomerEndCardBrand = {
  name: string;
  logoPath?: string | null;
  lead?: string | null;
  headline?: string | null;
  website?: string | null;
  accent?: string | null;
};

export const OFFICIAL_SERIES_OUTRO_COPY: OfficialSeriesOutroCopy = {
  lead: "En deze video?",
  headline: "Die maak je zelf met HomeCheff Studio",
  website: "homecheff.eu",
};

export const OFFICIAL_SERIES_ASSETS = {
  logoLockup: "public/studio/official-series-outro/logo-lockup.png",
  categories: "public/studio/official-series-outro/categories.png",
  creditOutline: "public/studio/official-series-outro/credit-outline.png",
  transparentMark: "public/studio/official-series-outro/mark-transparent.png",
} as const;

export const OFFICIAL_CREDIT_PLACEMENT = {
  xRatio: 0.06,
  yRatio: 0.08,
} as const;

const OFFICIAL_EPISODE_TITLE = /alles uit eigen tuin|onder de lampen|dennenboom/i;

export function isOfficialHomeCheffSeriesTitle(title: string | null | undefined): boolean {
  return OFFICIAL_EPISODE_TITLE.test(title ?? "");
}

export function officialSeriesOutroPlan(input: {
  title?: string | null;
  officialSeries?: boolean;
}): {
  name: string;
  version: number;
  official: boolean;
  copy: OfficialSeriesOutroCopy | null;
  usesOfficialLogo: boolean;
  usesOfficialCategories: boolean;
  blackTextBackgrounds: false;
} {
  const official = input.officialSeries === true || isOfficialHomeCheffSeriesTitle(input.title);
  return {
    name: OFFICIAL_SERIES_OUTRO_NAME,
    version: OFFICIAL_SERIES_OUTRO_VERSION,
    official,
    copy: official ? OFFICIAL_SERIES_OUTRO_COPY : null,
    usesOfficialLogo: official,
    usesOfficialCategories: official,
    blackTextBackgrounds: false,
  };
}

export function customerEndCardPlan(brand: CustomerEndCardBrand): {
  officialSeriesData: false;
  name: string;
  lead: string | null;
  headline: string | null;
  website: string | null;
  logoPath: string | null;
  blackTextBackgrounds: false;
} {
  return {
    officialSeriesData: false,
    name: brand.name.trim(),
    lead: brand.lead?.trim() || null,
    headline: brand.headline?.trim() || null,
    website: brand.website?.trim() || null,
    logoPath: brand.logoPath?.trim() || null,
    blackTextBackgrounds: false,
  };
}

export function commercialDrawtextStyle(font: string): string {
  return [
    `fontfile='${font}'`,
    "fontcolor=white",
    `borderw=${COMMERCIAL_TEXT_STYLE.outlineWidth}`,
    "bordercolor=black@0.78",
    `shadowx=${COMMERCIAL_TEXT_STYLE.shadowX}`,
    `shadowy=${COMMERCIAL_TEXT_STYLE.shadowY}`,
    "shadowcolor=black@0.42",
  ].join(":");
}

export function outroSafeBox(frameWidth: number, frameHeight: number): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const x = Math.round(frameWidth * SOCIAL_SAFE_AREA.left);
  const y = Math.round(frameHeight * SOCIAL_SAFE_AREA.top);
  return {
    x,
    y,
    width: Math.round(frameWidth * (1 - SOCIAL_SAFE_AREA.left - SOCIAL_SAFE_AREA.right)),
    height: Math.round(frameHeight * (1 - SOCIAL_SAFE_AREA.top - SOCIAL_SAFE_AREA.bottom)),
  };
}
