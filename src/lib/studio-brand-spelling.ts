/**
 * HomeCheff brand spelling for scripts, subtitles and QC.
 * Whisper may hear HomeChef. That ASR spelling is not the brand source of truth.
 */

export const HOMECHEFF_BRAND = "HomeCheff";

const BRAND_VARIANTS = /\bHomeChe(?:f{0,2}|ff+)?\b/gi;

export function normalizeHomeCheffSpelling(text: string): string {
  return text.replace(BRAND_VARIANTS, (match) => {
    if (match === "HomeCheff") return "HomeCheff";
    if (/^homecheff$/i.test(match) && match !== "HomeCheff") {
      return match[0] === "h" ? "homecheff" : "HomeCheff";
    }
    return match[0] === "h" ? "homecheff" : "HomeCheff";
  }).replace(/\bHomeChe\b/g, "HomeCheff").replace(/\bHomeChef\b/g, "HomeCheff");
}

export function brandSpellingFinding(text: string): {
  verdict: "pass" | "fail";
  heard: string[];
  note: string;
} {
  const heard = [...text.matchAll(/\bHomeChe(?:f{1,2})?\b/gi)].map((match) => match[0]);
  const wrong = heard.filter((item) => item !== "HomeCheff" && item.toLocaleLowerCase("nl") !== "homecheff");
  if (wrong.length) {
    return {
      verdict: "fail",
      heard: wrong,
      note: `Merkspelling wijkt af: ${wrong.join(", ")}. De juiste spelling is HomeCheff.`,
    };
  }
  return { verdict: "pass", heard, note: "Merkspelling HomeCheff is aanwezig of niet van toepassing." };
}

export function pronunciationNeedsHuman(input: { script: string; transcript?: string | null }): {
  verdict: "needs_human" | "unmeasured";
  note: string;
} {
  if (!input.transcript) {
    return { verdict: "unmeasured", note: "Uitspraak is niet gemeten. Whisper-spelling is geen bewijs van uitspraak." };
  }
  const scriptBrand = /HomeCheff/.test(input.script);
  const heardChef = /HomeChef\b/.test(input.transcript) && !/HomeCheff/.test(input.transcript);
  if (scriptBrand && heardChef) {
    return {
      verdict: "needs_human",
      note: "Het script gebruikt HomeCheff. De transcriptie hoorde HomeChef. Uitspraak blijft een luistercontrole; de ondertitel volgt het script.",
    };
  }
  return { verdict: "needs_human", note: "Uitspraak blijft een luistercontrole, ook als de transcriptie de scriptspelling volgt." };
}
