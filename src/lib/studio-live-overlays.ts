/**
 * Generic title, commercial cards and end-card timing for live Studio films.
 * Episode-specific copy is passed in. The layout is shared.
 */

export type LiveOverlayCue = {
  start: number;
  end: number;
  text: string;
  role: "title" | "episode" | "commercial" | "brand" | "website";
};

export type LiveOverlayPlan = {
  title: string | null;
  episodeLabel: string | null;
  commercial: LiveOverlayCue[];
  endCardSeconds: number;
  branding: boolean;
};

export function planLiveOverlays(input: {
  title?: string | null;
  episodeLabel?: string | null;
  commercialStart?: number | null;
  commercialSeconds?: number | null;
  pictureSeconds: number;
  branding?: boolean;
  commercialLines?: string[];
}): LiveOverlayPlan {
  const commercialStart = input.commercialStart ?? null;
  const commercialSeconds = input.commercialSeconds ?? 0;
  const lines = (input.commercialLines ?? []).map((line) => line.trim()).filter(Boolean);
  const commercial: LiveOverlayCue[] = [];
  if (commercialStart != null && commercialSeconds > 0.6 && lines.length) {
    const slice = commercialSeconds / lines.length;
    lines.forEach((text, index) => {
      commercial.push({
        start: commercialStart + index * slice,
        end: commercialStart + (index + 1) * slice - 0.08,
        text,
        role: index === lines.length - 1 ? "brand" : "commercial",
      });
    });
  }
  return {
    title: input.title?.trim() || null,
    episodeLabel: input.episodeLabel?.trim() || null,
    commercial,
    endCardSeconds: 3,
    branding: input.branding !== false,
  };
}

export function defaultCommercialCards(spoken?: string | null): string[] {
  const text = spoken?.toLocaleLowerCase("nl") ?? "";
  if (text.includes("oliebollen") || text.includes("homeCheff") || text.includes("homecheff")) {
    return ["Ook zin in oliebollen?", "Ontdek wat er bij jou in de buurt te vinden is", "HomeCheff\nhomecheff.eu"];
  }
  if (spoken?.trim()) return [spoken.trim(), "HomeCheff\nhomecheff.eu"];
  return ["HomeCheff", "homecheff.eu"];
}

export function overlayHidesDuplicateSubtitle(overlay: LiveOverlayCue, subtitle: string): boolean {
  const left = overlay.text.replace(/\s+/g, " ").trim().toLocaleLowerCase("nl");
  const right = subtitle.replace(/\s+/g, " ").trim().toLocaleLowerCase("nl");
  return Boolean(left) && (left === right || right.startsWith(left));
}
