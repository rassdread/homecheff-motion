import type { CustomerProposal, ProposalReference } from "./studio-2-customer-proposal";
import { readCustomerIntent } from "./studio-2-customer-intent";
import { quoteLiveCustomerProduction } from "./studio-live-customer-quote";
import { liveProductionWantsNewMusic } from "./studio-music-intent";

export function productCommercialRequest(messages: string[], refs: unknown[]) {
  const text = messages.join("\n");
  if (!/product|webshop/i.test(text)) return false;
  const intent = readCustomerIntent(text);
  return intent.deliverable === "video" && intent.workflow === "new_video" && intent.seconds === 24 &&
    /commercial|promotie|reclame|zakelijk|presentatie|presentation|promo|advert/i.test(text) &&
    (refs.filter(r => r && typeof r === "object" && "kind" in r && r.kind === "image").length === 4 ||
      /\b(vier|four|4)\b.{0,45}product/i.test(text));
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
    const [, camera, technique] = styles.find(([pattern]) => pattern.test(name ?? "")) ?? styles[segment - 1]!;
    return { id: "product-" + segment, productImageId: id, title: name?.trim() || "Product " + segment,
      seconds: 6, camera, gaze: technique + " " + preserve, speech: null, lipsync: "none" as const, reuse: false };
  });
  const voice = base.parts.includes("voice_over") && !base.exclusions.includes("speech");
  const music = !base.exclusions.includes("music") && liveProductionWantsNewMusic(messages);
  const quote = quoteLiveCustomerProduction(shots.map(s => ({ seconds: s.seconds, plateEdit: true })), { music });
  const summary = [
    say("Vier productscènes van zes seconden", "Four six-second product scenes"), "9:16 · 1080p",
    music && say("Muziek van ritmische opening via zachte puls en strijkers naar akoestisch slot", "Music from rhythmic opening through soft pulse and strings to acoustic close"),
    voice && say("Voice-over op aanvraag, stem nog te verifiëren", "Requested narration, voice to be verified"),
  ].filter(Boolean).join(" · ");
  const scenes = shots.map(s => s.title + " · 6s · " + s.gaze);
  const costs: CustomerProposal["costs"] = quote.lines.map(({ id, action, hc }) =>
    ({ id, action, hc, status: "priced", proposalHc: null, executed: false }));
  if (voice) costs.push({ id: "voice", action: "voice_generation", hc: null, status: "unpriced", proposalHc: null, executed: false });
  for (const [prefix, action] of [["plate", "image_edit"], ["motion", "motion_render_5s_1080p_turbo"], ["vision", "premium_vision_analysis"]] as const) {
    for (const { segment } of bound) {
      const id = prefix + "-" + segment;
      if (!costs.some(line => line.id === id)) costs.push({ id, action, hc: null, status: "unpriced", proposalHc: null, executed: false });
    }
  }
  if (music && !costs.some(line => line.id === "music")) costs.push({ id: "music", action: "music_generation", hc: null, status: "unpriced", proposalHc: null, executed: false });
  return { ...base, summary, shots, scenes, referencesReceived: bound, seconds: 24, aspect: "9:16",
    creativeFocus: "product", singleScene: false, basicAction: null, method: "img2video", lines: [], episode: null,
    dryRun: null, checks: [], questions: [], confirmable: false, totalKnown: false, totalHc: quote.totalHc, costs,
    parts: base.parts.filter(p => !["characters", "dialogue", "speak", "lipsync"].includes(p)),
    continuity: [preserve], preparation: preserve, techniques: shots.map(s => s.gaze), motionLines: scenes.join("\n"),
    production: { choice: "single_speaker", experimental: false, sentence: summary },
    direction: { ...base.direction, shot: summary, movement: shots.map(s => s.camera).join(", "), modules: [], sentence: summary, directorPrompt: scenes.join("\n") },
    interpretation: { ...base.interpretation, summary, questions: [], scenarios: [], patches: [] },
    referencePlan: { roles: bound.map(r => ({ role: "product-" + r.segment, source: r.id })), missing: [], paidCallAllowed: false },
  };
}
