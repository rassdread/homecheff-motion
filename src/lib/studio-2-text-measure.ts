/**
 * Shared text measurement for the Studio 2 preview and the FFmpeg export.
 * Width uses the same character estimate as the existing placement box:
 * glyph width is about 0.55 of the font size.
 */

import { applyTextTemplate, resolvePublishColorHex, type PublishTextTemplate } from "@/lib/publish-text-styling";

export type MeasuredText = {
  lines: string[];
  width: number;
  height: number;
  size: number;
};

const LOOKS: Record<string, PublishTextTemplate> = {
  quote: "quote",
  social: "social",
  commercial: "commercial",
  cta: "cta",
  story: "story",
};

export const CUSTOMER_TEXT_LOOKS = [
  { id: "quote", nl: "Rustig" },
  { id: "commercial", nl: "Zakelijk" },
  { id: "cta", nl: "Promotie" },
  { id: "social", nl: "Social media" },
  { id: "story", nl: "Filmisch" },
] as const;

export function fontPixels(size: number): number {
  return Math.round(14 + size * 2);
}

export function frameForFormat(format: string, width: number, height: number): { w: number; h: number } {
  if (format === "16:9") return { w: 1280, h: 720 };
  if (format === "9:16") return { w: 720, h: 1280 };
  if (format === "1:1") return { w: 720, h: 720 };
  if (format === "4:5") return { w: 720, h: 900 };
  return { w: Math.max(2, width || 1280), h: Math.max(2, height || 720) };
}

export function measureCustomerText(input: {
  text: string;
  size: number;
  frameW: number;
  frameH: number;
  maxWidth?: number;
}): MeasuredText {
  const frameW = Math.max(1, input.frameW);
  const frameH = Math.max(1, input.frameH);
  const font = fontPixels(input.size);
  const charW = (font * 0.55) / frameW;
  const lineH = (font * 1.25) / frameH;
  const maxWidth = Math.max(0.12, input.maxWidth ?? 0.72);
  const words = input.text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && next.length * charW + 0.04 > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  if (lines.length === 0) lines.push("");
  const longest = Math.max(...lines.map((line) => line.length), 1);
  const width = Math.min(maxWidth, longest * charW + 0.04);
  const height = Math.min(0.46, lines.length * lineH + 0.04);
  return { lines, width, height, size: input.size };
}

export function customerTextLook(id: string): { color: string; background: string; border: string; animation: string } {
  const template = LOOKS[id];
  if (!template) {
    return { color: "#ffffff", background: "rgba(4, 20, 40, 0.55)", border: "rgba(0, 0, 0, 0.65)", animation: "none" };
  }
  const preset = applyTextTemplate(template);
  const color = resolvePublishColorHex(preset);
  const dark = color === "#111111" || color === "#006D52" || color === "#0067B1";
  const background = preset.background === "none"
    ? "transparent"
    : preset.background === "white_transparent"
      ? "rgba(255,255,255,0.78)"
      : preset.background === "brand"
        ? "rgba(0, 109, 82, 0.86)"
        : "rgba(4, 20, 40, 0.55)";
  return {
    color,
    background,
    border: dark ? "rgba(255,255,255,0.85)" : "rgba(0,0,0,0.65)",
    animation: preset.animation,
  };
}

export function ffmpegFontColor(id: string): string {
  return customerTextLook(id).color.replace("#", "0x");
}
