export type TikTokSeasonId =
  | "new-year"
  | "valentine"
  | "carnival"
  | "easter"
  | "kings-day"
  | "summer"
  | "halloween"
  | "sinterklaas"
  | "christmas";

export type TikTokSeasonDefinition = {
  id: TikTokSeasonId;
  chip: string;
  nl: string;
  en: string;
  countries: string[];
  languages: Array<"nl" | "en">;
  startMonth: number;
  startDay: number;
  endMonth: number;
  endDay: number;
  /** Inclusive end date override, used for Christmas 2026/2027. */
  hideAfter?: string;
  apiGenre: string | null;
  searchTerms: string[];
};

export const TIKTOK_SEASONS: TikTokSeasonDefinition[] = [
  {
    id: "new-year",
    chip: "🎆",
    nl: "Oud en Nieuw",
    en: "New Year",
    countries: ["NL", "ALL"],
    languages: ["nl", "en"],
    startMonth: 12,
    startDay: 27,
    endMonth: 1,
    endDay: 2,
    apiGenre: "HOLIDAY_MUSIC",
    searchTerms: ["new year", "oud en nieuw", "nye", "firework"],
  },
  {
    id: "valentine",
    chip: "💘",
    nl: "Valentijnsdag",
    en: "Valentine",
    countries: ["NL", "ALL"],
    languages: ["nl", "en"],
    startMonth: 2,
    startDay: 7,
    endMonth: 2,
    endDay: 15,
    apiGenre: "R&B/SOUL",
    searchTerms: ["valentine", "valentijn", "love"],
  },
  {
    id: "carnival",
    chip: "🎭",
    nl: "Carnaval",
    en: "Carnival",
    countries: ["NL"],
    languages: ["nl", "en"],
    startMonth: 2,
    startDay: 1,
    endMonth: 3,
    endDay: 5,
    apiGenre: "DANCE_POP",
    searchTerms: ["carnaval", "carnival", "alaaf"],
  },
  {
    id: "easter",
    chip: "🐣",
    nl: "Pasen",
    en: "Easter",
    countries: ["NL", "ALL"],
    languages: ["nl", "en"],
    startMonth: 3,
    startDay: 20,
    endMonth: 4,
    endDay: 25,
    apiGenre: "HOLIDAY_MUSIC",
    searchTerms: ["easter", "pasen", "paas"],
  },
  {
    id: "kings-day",
    chip: "🧡",
    nl: "Koningsdag",
    en: "King's Day",
    countries: ["NL"],
    languages: ["nl", "en"],
    startMonth: 4,
    startDay: 20,
    endMonth: 4,
    endDay: 28,
    apiGenre: "ALL",
    searchTerms: ["koningsdag", "oranje", "kings day"],
  },
  {
    id: "summer",
    chip: "☀️",
    nl: "Zomer",
    en: "Summer",
    countries: ["NL", "ALL"],
    languages: ["nl", "en"],
    startMonth: 6,
    startDay: 21,
    endMonth: 9,
    endDay: 1,
    apiGenre: "POP",
    searchTerms: ["summer", "zomer", "beach"],
  },
  {
    id: "halloween",
    chip: "🎃",
    nl: "Halloween",
    en: "Halloween",
    countries: ["NL", "ALL"],
    languages: ["nl", "en"],
    startMonth: 10,
    startDay: 15,
    endMonth: 11,
    endDay: 1,
    apiGenre: "SOUNDTRACK",
    searchTerms: ["halloween", "spooky", "horror"],
  },
  {
    id: "sinterklaas",
    chip: "🎁",
    nl: "Sinterklaas",
    en: "Sinterklaas",
    countries: ["NL"],
    languages: ["nl"],
    startMonth: 11,
    startDay: 12,
    endMonth: 12,
    endDay: 5,
    apiGenre: "HOLIDAY_MUSIC",
    searchTerms: ["sinterklaas", "sint", "piet"],
  },
  {
    id: "christmas",
    chip: "🎄",
    nl: "Kerst",
    en: "Christmas",
    countries: ["NL", "ALL"],
    languages: ["nl", "en"],
    startMonth: 12,
    startDay: 1,
    endMonth: 1,
    endDay: 6,
    hideAfter: "2027-01-06",
    apiGenre: "HOLIDAY_MUSIC",
    searchTerms: ["christmas", "kerst", "xmas", "holiday", "reggae christmas", "jingle"],
  },
];

function dateValue(year: number, month: number, day: number): number {
  return Date.UTC(year, month - 1, day);
}

function inWindow(now: Date, season: TikTokSeasonDefinition): boolean {
  if (season.hideAfter) {
    const hide = new Date(`${season.hideAfter}T23:59:59.999Z`);
    if (now.getTime() > hide.getTime() && season.id === "christmas" && now.getUTCFullYear() >= 2027) {
      return false;
    }
  }
  const year = now.getUTCFullYear();
  const current = dateValue(year, now.getUTCMonth() + 1, now.getUTCDate());
  const start = dateValue(year, season.startMonth, season.startDay);
  const end = dateValue(year, season.endMonth, season.endDay);
  if (season.startMonth <= season.endMonth) {
    return current >= start && current <= end;
  }
  return current >= start || current <= end;
}

export function activeTikTokSeasons(input: {
  now?: Date;
  countryCode?: string;
  language?: "nl" | "en";
}): TikTokSeasonDefinition[] {
  const now = input.now ?? new Date();
  const country = (input.countryCode || "NL").toUpperCase();
  const language = input.language ?? "nl";
  return TIKTOK_SEASONS.filter((season) => {
    if (!inWindow(now, season)) return false;
    if (season.hideAfter && season.id === "christmas") {
      const hide = new Date(`${season.hideAfter}T23:59:59.999+01:00`);
      if (now.getTime() > hide.getTime()) return false;
    }
    const countryOk = season.countries.includes("ALL") || season.countries.includes(country) || country === "ALL";
    const languageOk = season.languages.includes(language);
    return countryOk && languageOk;
  });
}

export function christmasChipVisible(now = new Date()): boolean {
  return activeTikTokSeasons({ now, countryCode: "NL", language: "nl" }).some((season) => season.id === "christmas");
}
