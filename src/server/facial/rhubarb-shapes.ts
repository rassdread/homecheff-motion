/**
 * Official Rhubarb Lip Sync 1.14.0 mouth shapes.
 * Descriptions follow the Preston Blair set in the Rhubarb 1.14.0 readme.
 * Expression is not a shape. A closed rest is X, not a smile.
 */

export const RHUBARB_SHAPES = ["A", "B", "C", "D", "E", "F", "G", "H", "X"] as const;

export type RhubarbShape = (typeof RHUBARB_SHAPES)[number];

export type RhubarbShapeSpec = {
  shape: RhubarbShape;
  /** Basic A–F are required. G, H and X are extended and optional in Rhubarb. */
  extended: boolean;
  lipClosure: boolean;
  teeth: boolean;
  tongue: boolean;
  /** 0 closed, 1 as wide as D. */
  openness: number;
  /** 0 spread, 1 puckered. */
  rounded: number;
  summary: string;
};

export const RHUBARB_SHAPE_SPECS: Record<RhubarbShape, RhubarbShapeSpec> = {
  A: {
    shape: "A",
    extended: false,
    lipClosure: true,
    teeth: false,
    tongue: false,
    openness: 0,
    rounded: 0.1,
    summary: "Closed lips for P, B and M, with slight pressure between the lips.",
  },
  B: {
    shape: "B",
    extended: false,
    lipClosure: false,
    teeth: true,
    tongue: false,
    openness: 0.22,
    rounded: 0.15,
    summary: "Slightly open, clenched teeth. Most consonants, and EE as in bee.",
  },
  C: {
    shape: "C",
    extended: false,
    lipClosure: false,
    teeth: true,
    tongue: false,
    openness: 0.55,
    rounded: 0.2,
    summary: "Open mouth for EH and AE. Also the in-between from A or B toward D.",
  },
  D: {
    shape: "D",
    extended: false,
    lipClosure: false,
    teeth: true,
    tongue: false,
    openness: 1,
    rounded: 0.25,
    summary: "Wide open mouth for AA as in father.",
  },
  E: {
    shape: "E",
    extended: false,
    lipClosure: false,
    teeth: false,
    tongue: false,
    openness: 0.45,
    rounded: 0.72,
    summary: "Slightly rounded for AO and ER. Also the in-between from C or D toward F.",
  },
  F: {
    shape: "F",
    extended: false,
    lipClosure: false,
    teeth: false,
    tongue: false,
    openness: 0.28,
    rounded: 1,
    summary: "Puckered lips for UW, OW and W.",
  },
  G: {
    shape: "G",
    extended: true,
    lipClosure: false,
    teeth: true,
    tongue: false,
    openness: 0.18,
    rounded: 0.05,
    summary: "Upper teeth on the lower lip for F and V. Optional.",
  },
  H: {
    shape: "H",
    extended: true,
    lipClosure: false,
    teeth: true,
    tongue: true,
    openness: 0.7,
    rounded: 0.2,
    summary: "Tongue raised behind the upper teeth for a long L. Optional.",
  },
  X: {
    shape: "X",
    extended: true,
    lipClosure: true,
    teeth: false,
    tongue: false,
    openness: 0,
    rounded: 0.05,
    summary: "Relaxed closed rest during a pause. Almost A, with less lip pressure.",
  },
};

export function isRhubarbShape(value: string): value is RhubarbShape {
  return (RHUBARB_SHAPES as readonly string[]).includes(value);
}

export function rhubarbShapeSpec(shape: RhubarbShape): RhubarbShapeSpec {
  return RHUBARB_SHAPE_SPECS[shape];
}

/** Jaw drop follows openness. A lip closure keeps the jaw shut. */
export function jawOpenAmount(shape: RhubarbShape): number {
  const spec = RHUBARB_SHAPE_SPECS[shape];
  return spec.lipClosure ? 0 : spec.openness;
}
