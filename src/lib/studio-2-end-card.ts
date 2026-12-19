/**
 * Brand close on the last picture.
 * A customer can keep the people in frame, hold one frame, or use a plain background.
 * The text stays editable. A full dark plate is not the over-picture close.
 */

export type EndCardMode = "solid" | "over-motion" | "over-still";

export type BrandCategory = {
  id: string;
  label: string;
  color: string;
};

export type BrandProfile = {
  name: string;
  slogan: string;
  aside?: string;
  line?: string;
  offer?: string;
  categories: BrandCategory[];
  website: string;
};

export type ProtectedRegion = {
  kind: "face" | "subject";
  x: number;
  y: number;
  width: number;
  height: number;
};

export type BrandCloseLayer = {
  id: "logo" | "slogan" | "categories" | "website";
  text: string;
  aside?: string;
  support?: string;
  supportDelay?: number;
  offer?: string;
  offerDelay?: number;
  start: number;
  fade: number;
  editable: true;
};

export type LogoLockup = {
  x: number;
  y: number;
  width: number;
  height: number;
  arrangement: "beside-name";
  placement: "above-faces" | "with-text";
  clearsFaces: boolean;
  maxMarkHeight: number;
};

export type BrandClosePlan = {
  mode: EndCardMode;
  keepSubjects: boolean;
  fullDarkPlate: boolean;
  boundedPlate: boolean;
  scrim: "none" | "soft-gradient";
  duration: number;
  readingHold: number;
  movementSeconds: number;
  musicFade: number;
  box: { x: number; y: number; width: number; height: number };
  logoLockup: LogoLockup;
  overlapsSubject: boolean;
  passed: boolean;
  categories: BrandCategory[];
  layers: BrandCloseLayer[];
};

/** The HomeCheff mark, the three real categories, and the public site. */
export const HOMECHEFF_BRAND: BrandProfile = {
  name: "HomeCheff",
  slogan: "alles uit eigen tuin",
  aside: "(bijna)",
  line: "Zelf gekookt. Zelf gemaakt. Zelf gekweekt.",
  offer: "Vind of verkoop het bij jou in de buurt.",
  categories: [
    { id: "cheff", label: "CHEFF", color: "#FB923C" },
    { id: "designer", label: "DESIGNER", color: "#C084FC" },
    { id: "grown", label: "GROWN", color: "#34D399" },
  ],
  website: "homecheff.eu",
};

const SOCIAL_SAFE = { left: 0.06, right: 0.06, top: 0.08, bottom: 0.12 };

/** "Laat mijn logo en slogan verschijnen terwijl wij nog allemaal in beeld zijn." */
export function brandCloseMode(text: string): EndCardMode | null {
  const lower = text.toLocaleLowerCase("nl");
  const wantsClose = /\b(logo|slogan|eindkaart|afsluiting|merk)\b/.test(lower);
  if (!wantsClose) return null;
  if (/\b(effen|lege achtergrond|zwarte achtergrond)\b/.test(lower)) return "solid";
  if (/\b(stilstaand|stil beeld|freeze|bevroren)\b/.test(lower)) return "over-still";
  if (/\b(in beeld|laatste beeld|allemaal)\b/.test(lower)) return "over-motion";
  return "solid";
}

function intersects(
  box: { x: number; y: number; width: number; height: number },
  region: ProtectedRegion,
): boolean {
  return box.x < region.x + region.width
    && box.x + box.width > region.x
    && box.y < region.y + region.height
    && box.y + box.height > region.y;
}

/**
 * The mark sits beside the name, in open space above the faces.
 * Side heads can stand higher than the center. The box shrinks until it
 * misses every face and stays under the top chrome.
 * A customer logo keeps its light interior: only the backdrop that touches
 * the edge is removed. A white edge is added only when the dark lines
 * would disappear into a dark backdrop.
 */
const MARK_ASPECT = 0.7;
const NAME_WIDTH_RATIO = 2.7;

export function placeLogoLockup(input: {
  frameWidth: number;
  frameHeight: number;
  protected?: ProtectedRegion[];
}): LogoLockup {
  const width = input.frameWidth;
  const height = input.frameHeight;
  const left = Math.round(width * SOCIAL_SAFE.left);
  const right = Math.round(width * (1 - SOCIAL_SAFE.right));
  const topSafe = Math.round(height * SOCIAL_SAFE.top);
  const faces = (input.protected ?? []).filter((region) => region.kind === "face");
  const center = Math.round(width / 2);
  for (let mark = Math.round(height * 0.16); mark >= 64; mark -= 2) {
    const lockupWidth = Math.min(right - left, Math.round(mark * (MARK_ASPECT + NAME_WIDTH_RATIO)));
    const x = Math.max(left, Math.min(center - Math.round(lockupWidth / 2), right - lockupWidth));
    const box = { x, y: topSafe, width: lockupWidth, height: mark };
    if (!faces.some((region) => intersects(box, region))) {
      return {
        ...box,
        arrangement: "beside-name",
        placement: "above-faces",
        clearsFaces: true,
        maxMarkHeight: mark,
      };
    }
  }
  return {
    x: left,
    y: topSafe,
    width: right - left,
    height: 0,
    arrangement: "beside-name",
    placement: "with-text",
    clearsFaces: true,
    maxMarkHeight: 0,
  };
}

/** Dark lines need a light edge only when the picture behind them is dark too. */
export function logoOutlineForContrast(backdropLuminance: number, markDarkLuminance: number): "none" | "white" {
  return Math.abs(backdropLuminance - markDarkLuminance) < 48 ? "white" : "none";
}

/**
 * A render taller than the file is soft. Wiping every light pixel also
 * removes the white parts of the mark itself.
 */
export function assessLogoSource(input: {
  sourceWidth: number;
  sourceHeight: number;
  renderHeight: number;
  removal: "edge-connected" | "every-light-pixel";
}): { sharp: boolean; keepsLightParts: boolean; cappedRenderHeight: number } {
  const cappedRenderHeight = Math.min(input.sourceWidth, input.sourceHeight);
  return {
    sharp: input.renderHeight <= cappedRenderHeight,
    keepsLightParts: input.removal === "edge-connected",
    cappedRenderHeight,
  };
}

/**
 * Puts the sentences in free space under the faces.
 * Reels and TikTok keep the top and bottom chrome clear.
 * Over a picture the plate stays local. It never covers the whole frame.
 */
export function placeBrandClose(input: {
  frameWidth: number;
  frameHeight: number;
  mode: EndCardMode;
  protected?: ProtectedRegion[];
}): Pick<BrandClosePlan, "box" | "fullDarkPlate" | "overlapsSubject" | "passed"> {
  const width = input.frameWidth;
  const height = input.frameHeight;
  const left = Math.round(width * SOCIAL_SAFE.left);
  const right = Math.round(width * (1 - SOCIAL_SAFE.right));
  const topSafe = Math.round(height * SOCIAL_SAFE.top);
  const bottomSafe = Math.round(height * (1 - SOCIAL_SAFE.bottom));
  if (input.mode === "solid") {
    return {
      box: { x: left, y: topSafe, width: right - left, height: bottomSafe - topSafe },
      fullDarkPlate: false,
      overlapsSubject: false,
      passed: true,
    };
  }
  const faces = (input.protected ?? []).filter((region) => region.kind === "face");
  const subjects = (input.protected ?? []).filter((region) => region.kind === "subject");
  const faceBottom = faces.reduce((lowest, region) => Math.max(lowest, region.y + region.height), topSafe);
  const preferred = Math.round(height * 0.36);
  const top = Math.max(faceBottom + 8, bottomSafe - preferred);
  const box = {
    x: left,
    y: Math.round(top),
    width: right - left,
    height: Math.max(0, bottomSafe - Math.round(top)),
  };
  const hitsFace = faces.some((region) => intersects(box, region));
  const overlapsSubject = subjects.some((region) => intersects(box, region));
  return {
    box,
    fullDarkPlate: false,
    overlapsSubject,
    passed: !hitsFace && box.height >= Math.round(height * 0.18),
  };
}

export function planBrandClose(
  text: string,
  brand: BrandProfile,
  frame: { frameWidth: number; frameHeight: number; protected?: ProtectedRegion[]; movementSeconds?: number },
): BrandClosePlan | null {
  const mode = brandCloseMode(text);
  if (!mode) return null;
  const placed = placeBrandClose({ ...frame, mode });
  const fade = 0.45;
  const movement = Math.max(0, frame.movementSeconds ?? 0);
  const logoStart = movement > 0 ? movement : 0.15;
  const sloganStart = movement > 0 ? movement + 0.15 : 0.75;
  const categoriesStart = sloganStart + 1.55;
  const websiteStart = categoriesStart + 0.45;
  const readingHold = 4;
  const duration = websiteStart + fade + readingHold;
  const layers: BrandCloseLayer[] = [
    { id: "logo", text: brand.name, start: logoStart, fade, editable: true },
    {
      id: "slogan",
      text: brand.slogan,
      aside: brand.aside,
      support: brand.line,
      supportDelay: 0.45,
      offer: brand.offer,
      offerDelay: 0.95,
      start: sloganStart,
      fade,
      editable: true,
    },
    {
      id: "categories",
      text: brand.categories.map((category) => category.label).join(" · "),
      start: categoriesStart,
      fade,
      editable: true,
    },
    { id: "website", text: brand.website, start: websiteStart, fade, editable: true },
  ];
  return {
    mode,
    keepSubjects: mode !== "solid",
    boundedPlate: false,
    scrim: mode === "solid" ? "none" : "soft-gradient",
    duration,
    readingHold,
    movementSeconds: movement,
    musicFade: 1.8,
    ...placed,
    logoLockup: placeLogoLockup({ ...frame }),
    categories: brand.categories,
    layers,
  };
}
