/**
 * Choose the creative copy language from the customer's own words.
 * Independent of the interface language.
 */

const DUTCH_WORDS = /\b(de|het|een|van|voor|niet|met|jouw|dit|wat|maak|buurt|geen)\b/gi;
const ENGLISH_WORDS = /\b(the|and|for|with|your|this|what|make|not|from)\b/gi;

export function resolveProductionCopyLocale(text: string): "nl" | "en" {
  const dutch = text.match(DUTCH_WORDS)?.length ?? 0;
  const english = text.match(ENGLISH_WORDS)?.length ?? 0;
  if (dutch > english) return "nl";
  if (english > dutch) return "en";
  return "en";
}
