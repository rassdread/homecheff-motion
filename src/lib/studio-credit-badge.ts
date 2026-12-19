/**
 * Shared studio credit for preview and export.
 * Default place is the top-left. One place is kept for the whole film.
 * It leaves before the end logo. It is not a full-width banner.
 */

export const STUDIO_CREDIT_TEXT = "Gemaakt met HomeCheff Studio";
export const STUDIO_CREDIT_LEAD = "Gemaakt met";
export const STUDIO_CREDIT_EMPHASIS = "HomeCheff Studio";

export const STUDIO_CREDIT_RATIOS = ["9:16", "2:3", "1:1", "4:5", "16:9"] as const;

export type StudioCreditRatio = (typeof STUDIO_CREDIT_RATIOS)[number];

export type StudioCreditAnchor = "top-left" | "top-right" | "top-center" | "needs-review";

export type StudioCreditBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type StudioCreditPlan = {
  text: typeof STUDIO_CREDIT_TEXT;
  lead: typeof STUDIO_CREDIT_LEAD;
  emphasis: typeof STUDIO_CREDIT_EMPHASIS;
  ratio: StudioCreditRatio | "other";
  anchor: StudioCreditAnchor;
  box: StudioCreditBox;
  marginX: number;
  marginY: number;
  fullWidthBar: false;
  fadeInStart: number;
  fadeInSeconds: number;
  fadeOutStart: number;
  fadeOutEnd: number;
  clearsProtected: boolean;
};

const MARGIN = 0.05;

export function studioCreditRatio(width: number, height: number): StudioCreditRatio | "other" {
  const ratio = width / height;
  const near = (target: number) => Math.abs(ratio - target) < 0.04;
  if (near(9 / 16)) return "9:16";
  if (near(2 / 3)) return "2:3";
  if (near(1)) return "1:1";
  if (near(4 / 5)) return "4:5";
  if (near(16 / 9)) return "16:9";
  return "other";
}

function intersects(a: StudioCreditBox, b: StudioCreditBox): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function anchors(width: number, height: number, pillWidth: number, pillHeight: number): Array<{ anchor: Exclude<StudioCreditAnchor, "needs-review">; box: StudioCreditBox }> {
  const x = Math.round(width * MARGIN);
  const y = Math.round(height * MARGIN);
  const right = Math.round(width * (1 - MARGIN) - pillWidth);
  const center = Math.round((width - pillWidth) / 2);
  return [
    { anchor: "top-left", box: { x, y, width: pillWidth, height: pillHeight } },
    { anchor: "top-right", box: { x: Math.max(x, right), y, width: pillWidth, height: pillHeight } },
    { anchor: "top-center", box: { x: center, y, width: pillWidth, height: pillHeight } },
  ];
}

/**
 * Top-left unless a face, subtitle, logo or product already occupies that corner.
 * The next tries are top-right, then top-center. The credit never drops into the middle.
 */
export function planStudioCredit(input: {
  frameWidth: number;
  frameHeight: number;
  logoAppearsAt: number;
  duration?: number;
  holdThroughEnd?: boolean;
  protected?: StudioCreditBox[];
}): StudioCreditPlan {
  const width = input.frameWidth;
  const height = input.frameHeight;
  const pillWidth = Math.min(Math.round(width * 0.42), Math.round(width * (1 - MARGIN * 2)));
  const pillHeight = Math.max(56, Math.round(Math.min(width, height) * 0.055));
  const blocked = input.protected ?? [];
  const hits = (candidate: StudioCreditBox) => blocked.some((region) => intersects(candidate, region));
  const choices = anchors(width, height, pillWidth, pillHeight);
  const clear = choices.find((choice) => !hits(choice.box));
  const chosen = clear ?? choices[0];
  const holdThroughEnd = input.holdThroughEnd !== false;
  const fadeOutEnd = holdThroughEnd
    ? Math.max(0.8, input.duration ?? input.logoAppearsAt)
    : Math.max(0.8, input.logoAppearsAt);
  return {
    text: STUDIO_CREDIT_TEXT,
    lead: STUDIO_CREDIT_LEAD,
    emphasis: STUDIO_CREDIT_EMPHASIS,
    ratio: studioCreditRatio(width, height),
    anchor: clear ? chosen.anchor : "needs-review",
    box: chosen.box,
    marginX: MARGIN,
    marginY: MARGIN,
    fullWidthBar: false,
    fadeInStart: 0,
    fadeInSeconds: 0.55,
    fadeOutStart: Math.max(0.4, fadeOutEnd - 0.5),
    fadeOutEnd,
    clearsProtected: Boolean(clear),
  };
}
