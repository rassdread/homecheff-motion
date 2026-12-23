/**
 * Customer-facing Studio presets.
 * Clicking a preset opens the matching template. It never starts a paid render.
 */

import { getAllMotionActionPresets } from "@/lib/motion-action-presets";
import { customerUploadLabel, presetPreviewForCard } from "@/lib/studio-preset-labels";

export type StudioPresetCard = {
  id: string;
  title: string;
  description: string;
  group: string;
  href: string;
  previewUrl: string | null;
  requiredUploads: string[];
  optionalUploads: string[];
  startsPaidRender: false;
};

const BUSINESS_PRESETS: StudioPresetCard[] = [
  {
    id: "business-product-ad",
    title: "Productreclame",
    description: "Korte reclame met jouw productfoto’s.",
    group: "business",
    href: "/studio/app/templates/business-product-ad",
    previewUrl: presetPreviewForCard("business-product-ad", "business"),
    requiredUploads: ["Productfoto’s", "Bedrijfsnaam"],
    optionalUploads: ["Bedrijfslogo", "Eigen muziek", "Voice-over"],
    startsPaidRender: false,
  },
  {
    id: "business-location",
    title: "Bedrijfslocatie",
    description: "Video rond jouw winkel, kraam of werkruimte.",
    group: "business",
    href: "/studio/app/templates/business-location",
    previewUrl: presetPreviewForCard("business-location", "business"),
    requiredUploads: ["Locatiefoto’s", "Bedrijfsgegevens"],
    optionalUploads: ["Gezichtsfoto", "Productfoto’s"],
    startsPaidRender: false,
  },
  {
    id: "business-series-guest",
    title: "Jouw bedrijf in de serie",
    description: "Interne voorbereiding. Nog niet publiek actief.",
    group: "business",
    href: "/studio/app/series-participation",
    previewUrl: presetPreviewForCard("business-series-guest", "business"),
    requiredUploads: ["Bedrijfsprofiel", "Toestemming"],
    optionalUploads: ["Gezichtsfoto"],
    startsPaidRender: false,
  },
];

function groupOf(category: string, id: string): string {
  if (["red_carpet_moment", "fashion_runway", "fans_recognize_me"].includes(id)) return "glamour";
  if (category === "sports") return "sport";
  if (category === "comedy") return "humor";
  if (category === "dance") return "dance";
  if (category === "adventure") return "adventure";
  return "overig";
}

export function studioPresetCards(): StudioPresetCard[] {
  const motion = getAllMotionActionPresets().map((preset) => ({
    id: preset.id,
    title: preset.title,
    description: preset.shortDescription,
    group: groupOf(preset.category, preset.id),
    href: `/studio/app/templates/${encodeURIComponent(preset.id)}`,
    previewUrl: presetPreviewForCard(preset.id, groupOf(preset.category, preset.id)),
    requiredUploads: preset.requiredInputs.map((item) => customerUploadLabel(String(item))),
    optionalUploads: preset.optionalInputs.map((item) => customerUploadLabel(String(item))),
    startsPaidRender: false as const,
  }));
  return [...motion, ...BUSINESS_PRESETS];
}

export function presetClickNeverStartsPaidRender(card: StudioPresetCard): boolean {
  return card.startsPaidRender === false && !/render|generate|produce/.test(card.href);
}
