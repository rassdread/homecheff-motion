/**
 * Customer-facing preset labels. Technical field names stay out of the normal cards.
 */

const LABELS: Record<string, string> = {
  person: "Jouw foto",
  face: "Gezichtsfoto",
  football_outfit: "Sportkleding",
  outfit: "Kleding",
  product: "Productfoto",
  location: "Locatiefoto",
  logo: "Bedrijfslogo",
  music: "Eigen muziek",
  voice: "Stem of voice-over",
};

export function customerUploadLabel(value: string): string {
  const key = value.trim().toLowerCase().replace(/\s+/g, "_");
  if (LABELS[key]) return LABELS[key];
  if (/^[a-z0-9_]+$/.test(value) && value.includes("_")) {
    return value.replace(/_/g, " ");
  }
  return value;
}

export function presetPreviewForGroup(group: string): string {
  if (group === "business") return "/studio/layers-v73/market.png";
  if (group === "sport") return "/studio/layers-v73/studio.png";
  if (group === "humor") return "/brand/homecheff-mark.png";
  return "/studio/layers-v73/endcard.png";
}
