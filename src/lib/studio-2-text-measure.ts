/**
 * Shared text measurement for the Studio 2 preview and the FFmpeg export.
 * Width uses the same character estimate as the existing placement box:
 * glyph width is about 0.55 of the font size.
 */


export type MeasuredText = {
  lines: string[];
  width: number;
  height: number;
  size: number;
};

export const CUSTOMER_TEXT_LOOKS = [
  { id: "quote", nl: "Rustig", en: "Calm" },
  { id: "commercial", nl: "Zakelijk", en: "Business" },
  { id: "cta", nl: "Promotie", en: "Promotion" },
  { id: "social", nl: "Social media", en: "Social" },
  { id: "story", nl: "Filmisch", en: "Cinematic" },
] as const;

/** Size 4 is 22px on a 720px short side, and scales down with the real frame. */
export function fontPixels(size: number, frameW = 1280, frameH = 720): number {
  const short = Math.max(1, Math.min(frameW, frameH));
  return Math.max(8, Math.round((14 + size * 2) * short / 720));
}

/** Largest box that fits the container and the height limit without changing the source ratio. */
export function fitDisplayedMedia(input: {
  sourceW: number;
  sourceH: number;
  containerW: number;
  maxH: number;
}): { width: number; height: number; ratio: number } {
  const sourceW = Math.max(1, input.sourceW);
  const sourceH = Math.max(1, input.sourceH);
  const ratio = sourceW / sourceH;
  const width = Math.min(Math.max(0, input.containerW), Math.max(0, input.maxH) * ratio);
  const height = width / ratio;
  return { width, height, ratio };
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
  const font = fontPixels(input.size, frameW, frameH);
  const charW = (font * 0.55) / frameW;
  const lineH = (font * 1.25) / frameH;
  const pad = Math.max(0.02, (font * 0.45) / frameW);
  const maxWidth = Math.max(0.18, input.maxWidth ?? 0.72);
  const words = input.text.trim().split(/\s+/).filter(Boolean);
  const maxChars = Math.max(4, Math.floor((maxWidth - pad) / Math.max(charW, 0.001)));
  const lines = balancedLines(words, maxChars);
  const longest = Math.max(...lines.map((line) => line.length), 1);
  const width = Math.min(maxWidth, longest * charW + pad);
  const height = Math.min(0.42, lines.length * lineH + pad);
  return { lines, width, height, size: input.size };
}

function balancedLines(words: string[], maxChars: number): string[] {
  if (words.length === 0) return [""];
  const joined = (list: string[]) => list.join(" ");
  if (joined(words).length <= maxChars) return [joined(words)];
  let best: string[] | null = null;
  let bestScore = Infinity;
  const consider = (lines: string[]) => {
    if (lines.some((line) => line.length === 0 || line.length > maxChars)) return;
    const lengths = lines.map((line) => line.length);
    const orphan = lines.filter((line) => !line.includes(" ") && lines.length > 1).length;
    const score = lines.length * 8 + (Math.max(...lengths) - Math.min(...lengths)) + orphan * 14;
    if (score < bestScore) {
      bestScore = score;
      best = lines;
    }
  };
  for (let split = 1; split < words.length; split += 1) {
    consider([joined(words.slice(0, split)), joined(words.slice(split))]);
  }
  if (words.length > 2) {
    for (let first = 1; first < words.length - 1; first += 1) {
      for (let second = first + 1; second < words.length; second += 1) {
        consider([joined(words.slice(0, first)), joined(words.slice(first, second)), joined(words.slice(second))]);
      }
    }
  }
  if (best) return best;
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && next.length > maxChars) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

export function containedAnchor(x: number, y: number, width: number, height: number, margin = 0.08): { x: number; y: number } {
  if (width >= 1 - margin * 2 || height >= 1 - margin * 2) return { x: 0.5, y: Math.min(1 - margin, Math.max(margin, y)) };
  return {
    x: Math.min(1 - margin - width / 2, Math.max(margin + width / 2, x)),
    y: Math.min(1 - margin - height / 2, Math.max(margin + height / 2, y)),
  };
}

export type TextPaint = {
  color: string;
  background: string;
  border: string;
  shadow: string;
  animation: "fade" | "slide";
};

/**
 * The five publish styles stay. Letters follow the measured background:
 * light type on a dark picture, dark type on a light picture.
 * A plate is used only for Zakelijk on a dark picture, and it is one block.
 * Filmisch reuses the existing short slide. The others reuse the existing fade.
 */
export function customerTextLook(id: string, luma = 40): TextPaint {
  const darkScene = luma < 140;
  const ink = darkScene ? "#ffffff" : "#142033";
  const shadow = darkScene ? "0 1px 2px rgba(0,0,0,0.55)" : "0 1px 1px rgba(255,255,255,0.75)";
  if (id === "commercial") {
    return {
      color: "#142033",
      background: darkScene ? "rgba(255,255,255,0.92)" : "transparent",
      border: "transparent",
      shadow: darkScene ? "none" : shadow,
      animation: "fade",
    };
  }
  if (id === "story") return { color: ink, background: "transparent", border: "transparent", shadow, animation: "slide" };
  return { color: ink, background: "transparent", border: "transparent", shadow, animation: "fade" };
}

export function ffmpegFontColor(id: string, luma = 40): string {
  return customerTextLook(id, luma).color.replace("#", "0x");
}

export function ffmpegTextPaint(id: string, luma = 40): {
  fontcolor: string;
  borderw: number;
  bordercolor: string;
  box: string;
  shadow: string;
  animation: "fade" | "slide";
} {
  const look = customerTextLook(id, luma);
  const fontcolor = ffmpegFontColor(id, luma);
  if (look.background !== "transparent") {
    return { fontcolor, borderw: 0, bordercolor: "black@0", box: ":box=1:boxcolor=white@0.92:boxborderw=5", shadow: "", animation: look.animation };
  }
  const shadow = look.color === "#ffffff"
    ? ":shadowcolor=black@0.55:shadowx=1:shadowy=1"
    : ":shadowcolor=white@0.7:shadowx=1:shadowy=1";
  return { fontcolor, borderw: 0, bordercolor: "black@0", box: "", shadow, animation: look.animation };
}
