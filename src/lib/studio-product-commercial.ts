import type { CustomerProposal, ProposalReference } from "./studio-2-customer-proposal";
import { productCommercialRequest } from "./studio-2-customer-intent";
import type { LiveCustomerQuote } from "./studio-live-customer-quote";
import { liveProductionWantsNewMusic } from "./studio-music-intent";

export { productCommercialRequest };

// Approved package, independent of standalone image-edit or preset tariffs.
export function commercialPackage(music: boolean): LiveCustomerQuote {
  const lines = [{ id: "four-products", action: "product_commercial_24s", hc: 659, reused: false }];
  if (music) lines.push({ id: "music", action: "product_commercial_music", hc: 15, reused: false });
  return { priced: true, lines, totalHc: lines.reduce((sum, line) => sum + line.hc, 0) };
}

export function productMusic(messages: string[]) {
  return liveProductionWantsNewMusic(messages.map(m => /^new music$/i.test(m.trim()) ? "Nieuwe muziek" : m));
}

// Only pass explicitly selected, owner-checked records. Never use inferred cast as product sources.
export function productPreview(base: CustomerProposal, messages: string[], refs: ProposalReference[], en: boolean): CustomerProposal | null {
  if (!productCommercialRequest(messages, refs) || refs.length !== 4 || base.aspect === "16:9" ||
      new Set(refs.map(r => r.id.trim())).size !== 4 || refs.some(r => !r.id.trim() || r.kind !== "image" ||
        (r.role != null && r.role !== "product" && r.role !== "reference"))) return null;
  const bound = refs.map((r, i) => ({ ...r, role: "product" as const, segment: r.segment ?? i + 1 }))
    .sort((a, b) => a.segment - b.segment);
  if (bound.some((r, i) => r.segment !== i + 1)) return null;

  const say = (nl: string, english: string) => en ? english : nl;
  const styles = [
    [/sneaker|schoen|shoe/i, "wide", say("Dynamische onthulling met een snelle lage boog.", "Dynamic reveal with a fast low arc.")],
    [/burger/i, "close_up", say("Filmische macro met een langzame focusverlegging.", "Cinematic macro with a slow focus pull.")],
    [/parfum|perfume/i, "detail_shot", say("Luxe presentatie met strijklicht en een rustige dolly-in.", "Luxury presentation with grazing light and a slow push-in.")],
    [/vaas|vase/i, "medium", say("Ambachtelijke onthulling met een verticale tilt langs de textuur.", "Artisanal reveal tilting up along the texture.")],
  ] as const;
  const preserve = say("Behoud vorm, kleur en materiaal van de foto.", "Preserve the shape, colour and material in the photo.");
  const shots = bound.map(({ id, name, segment }) => {
    const choice = messages.flatMap(m => m.split("\n")).reverse()
      .map(line => line.match(/^(?:product|sc[eè]ne)\s*([1-4])\s*[·:-]\s*(dynamisch|dynamic|macro|luxe|luxury|ambachtelijk|artisanal)$/i))
      .find(match => match && Number(match[1]) === segment)?.[2]?.toLowerCase();
    const index = choice ? ["dynamisch", "macro", "luxe", "ambachtelijk", "dynamic", "macro", "luxury", "artisanal"].indexOf(choice) % 4 : -1;
    const [, camera, technique] = styles[index] ?? styles.find(([pattern]) => pattern.test(name ?? "")) ?? styles[segment - 1]!;
    return { id: "product-" + segment, productImageId: id, title: name?.trim() || "Product " + segment,
      seconds: 6, camera, gaze: technique + " " + preserve, speech: null, lipsync: "none" as const, reuse: false };
  });
  const music = productMusic(messages);
  const quote = commercialPackage(music);
  const summary = [
    say("Vier productscènes van zes seconden", "Four six-second product scenes"), "9:16 · 1080p",
    music ? say("Met instrumentale muziek", "With instrumental music") : say("Zonder muziek", "Without music"),
  ].filter(Boolean).join(" · ");
  const scenes = shots.map(s => s.title + " · 6s · " + s.gaze);
  const costs: CustomerProposal["costs"] = quote.lines.map(({ id, action, hc }) =>
    ({ id, action, hc, status: "priced", proposalHc: null, executed: false }));
  return { ...base, productMusic: music, summary, shots, scenes, referencesReceived: bound, seconds: 24, aspect: "9:16",
    creativeFocus: "product", singleScene: false, basicAction: null, method: "img2video", lines: [], episode: null,
    dryRun: null, checks: [], questions: [], confirmable: false, totalKnown: false, totalHc: quote.totalHc, costs,
    parts: base.parts.filter(p => !["characters", "dialogue", "speak", "lipsync", "voice", "voice_over"].includes(p)),
    continuity: [preserve], preparation: preserve, techniques: shots.map(s => s.gaze), motionLines: scenes.join("\n"),
    production: { choice: "single_speaker", experimental: false, sentence: summary },
    direction: { ...base.direction, shot: summary, movement: shots.map(s => s.camera).join(", "), modules: [], sentence: summary, directorPrompt: scenes.join("\n") },
    interpretation: { ...base.interpretation, summary, questions: [], scenarios: [], patches: [] },
    referencePlan: { roles: bound.map(r => ({ role: "product-" + r.segment, source: r.id })), missing: [], paidCallAllowed: false },
  };
}
