/**
 * Local synthetic footsteps for contact-synced Studio mixes.
 * These stay original Studio sounds and do not start a paid provider call.
 */

export type FootstepShoe = "boot" | "shoe" | "sneaker";

export function footstepFfmpegFilter(shoe: FootstepShoe, variant = 0): string {
  const tilt = variant % 2 === 0 ? 1 : 0.94;
  if (shoe === "boot") {
    const freq = Math.round(78 * tilt);
    return `sine=frequency=${freq}:duration=0.16,afade=t=in:st=0:d=0.006,afade=t=out:st=0.05:d=0.11,volume=0.72,aformat=sample_fmts=fltp:channel_layouts=mono`;
  }
  if (shoe === "sneaker") {
    const freq = Math.round(214 * tilt);
    return `sine=frequency=${freq}:duration=0.11,afade=t=in:st=0:d=0.004,afade=t=out:st=0.03:d=0.08,volume=0.46,aformat=sample_fmts=fltp:channel_layouts=mono`;
  }
  const freq = Math.round(132 * tilt);
  return `sine=frequency=${freq}:duration=0.13,afade=t=in:st=0:d=0.005,afade=t=out:st=0.04:d=0.09,volume=0.54,aformat=sample_fmts=fltp:channel_layouts=mono`;
}

export function footstepDurationSeconds(shoe: FootstepShoe): number {
  if (shoe === "boot") return 0.16;
  if (shoe === "sneaker") return 0.11;
  return 0.13;
}

export function shoeFromCueLabel(label: string): FootstepShoe {
  const text = label.toLocaleLowerCase("nl");
  if (/sneaker|gymp|rasta/.test(text)) return "sneaker";
  if (/boot|laars|cheff/.test(text)) return "boot";
  return "shoe";
}
