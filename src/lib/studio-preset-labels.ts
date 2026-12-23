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
  background: "Achtergrondfoto",
  stadium_background: "Stadionfoto",
  microphone: "Microfoonfoto",
  reporter: "Foto van de reporter",
  skateboard: "Skateboardfoto",
  snowboard: "Snowboardfoto",
  sports_car: "Sportwagenfoto",
  trophy: "Bekerfoto",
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
  if (group === "business") return "/studio/presets/business.svg";
  if (group === "sport") return "/studio/presets/sport.svg";
  if (group === "humor") return "/studio/presets/humor.svg";
  if (group === "glamour") return "/studio/presets/glamour.svg";
  if (group === "dance") return "/studio/presets/dance.svg";
  if (group === "adventure") return "/studio/presets/adventure.svg";
  return "/studio/presets/story.svg";
}

export function presetPreviewForCard(id: string, group: string): string {
  if (id === "business-product-ad" || id === "business-location") return "/studio/presets/business.svg";
  if (id === "goal_celebration" || id === "championship_celebration" || id === "stadium_entrance") return "/studio/presets/sport.svg";
  if (id === "beach_comedy_scene" || id === "street_interview") return "/studio/presets/humor.svg";
  return presetPreviewForGroup(group);
}
