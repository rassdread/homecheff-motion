/**
 * Files that the next approved image edit must attach.
 * This module does not call a provider.
 * The same file can fill two roles and is sent once.
 */

export type CorrectionRole = "body" | "face" | "clothing" | "hair" | "facial-hair" | "location";

export type CorrectionImage = {
  role: CorrectionRole;
  file: string;
};

export const correctionPlates: Record<string, { images: CorrectionImage[]; extraPlate: false }> = {
  "cheff-speaking-plate": {
    extraPlate: false,
    images: [
      { role: "body", file: "phase4f4n/cheff-original.png" },
      { role: "face", file: "phase4f4n/cheff-neutral-master.png" },
      { role: "clothing", file: "phase4f4n/cheff-neutral-master.png" },
      { role: "location", file: "phase4f4l/garden.png" },
    ],
  },
  "rasta-basket-plate": {
    extraPlate: false,
    images: [
      { role: "body", file: "phase4f4n/rasta-neutral-master.png" },
      { role: "body", file: "phase4f4n/rasta-original.png" },
      { role: "hair", file: "phase4f4n/rasta-neutral-master.png" },
      { role: "clothing", file: "phase4f4n/rasta-neutral-master.png" },
      { role: "location", file: "phase4f4l/garden.png" },
    ],
  },
};

export function filesSent(images: CorrectionImage[]): string[] {
  return [...new Set(images.map((item) => item.file))];
}
