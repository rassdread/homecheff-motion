/**
 * Splits a customer sentence into creative, visual and technical layers.
 * This is local reading. It does not call a language model.
 */

export type IntentLayer =
  | "creative-goal"
  | "story"
  | "literal-dialogue"
  | "visual"
  | "preference"
  | "technical"
  | "historical-correction"
  | "forbidden"
  | "new-wish"
  | "commercial";

export type PreferenceScope = "scene" | "video" | "project" | "character" | "future";

export type Reading = {
  layer: IntentLayer;
  scope: PreferenceScope;
  remember: boolean;
  text: string;
};

const TYPOS: Array<[RegExp, string]> = [
  [/\bbrok\b/g, "broek"],
  [/\bgrapig\b/g, "grappig"],
  [/\bfilmpie\b/g, "filmpje"],
  [/\bviddeo\b/g, "video"],
  [/\bpersonagee\b/g, "personage"],
  [/\bmusiek\b/g, "muziek"],
  [/\bstemme\b/g, "stem"],
];

/** Folds a few frequent slips. It does not understand arbitrary spelling. */
export function foldCustomerSpelling(value: string): string {
  let text = value.toLocaleLowerCase("nl");
  for (const [pattern, word] of TYPOS) text = text.replace(pattern, word);
  return text;
}

export function fictionalCharacterRequest(value: string): boolean {
  const text = foldCustomerSpelling(value);
  const invented = /(mascotte|fictief|verzonnen|bedenk een personage|ontwerp een|original character)/.test(text);
  const realPerson = /(van mij|myself|mijn gezicht|my face|foto van mij|photo of me)/.test(text);
  return invented && !realPerson;
}

function scopeOf(text: string): PreferenceScope {
  if (/(voortaan|vanaf nu|altijd|onthoud|remember|from now on|always)/.test(text)) return "future";
  if (/(dit personage|this character)/.test(text)) return "character";
  if (/(dit project|this project)/.test(text)) return "project";
  if (/(deze scène|deze scene|this scene|alleen deze scène)/.test(text)) return "scene";
  return "video";
}

/**
 * A newer approved look replaces an older rejected one.
 * The result stays on the named character.
 */
export function resolveOutfitPreference(history: Array<{ character: string; look: string; approved: boolean }>, character: string): string | null {
  const rows = history.filter((row) => row.character.toLocaleLowerCase("nl") === character.toLocaleLowerCase("nl") && row.approved);
  return rows.at(-1)?.look ?? null;
}

export function readIntentLayers(value: string): Reading[] {
  const text = foldCustomerSpelling(value);
  const scope = scopeOf(text);
  const remember = scope === "future";
  const readings: Reading[] = [];
  const refusesJoke = /(geen grap|niet .*grap|no joke|vertel er geen)/.test(text);
  const joke = !refusesJoke && /(grap|grappig|funny|joke)/.test(text) && /(broek|jeans|schoen|zool|winkel)/.test(text);
  const complaint = /(verandert|wisselt|steeds|changes|keeps changing|vorige versie|witte zool|te zacht|vaag)/.test(text) && /(broek|jeans|kleding|zool|schoen|stem|logo)/.test(text);
  const replaceLook = /(andere broek|andere jeans|different trousers|geef mij een andere)/.test(text);
  const keepLook = /(moet .* blijven|blijft|\bhou\b|\bhoud\b|keep|gebruik voortaan|use this)/.test(text) && /(broek|jeans|schoen|zool)/.test(text);
  if (joke) readings.push({ layer: "story", scope, remember, text: "De klant vraagt een grap over kleding." });
  if (complaint) readings.push({ layer: "historical-correction", scope: "video", remember: false, text: "Dit is een afwijking, geen verhaal." });
  if (replaceLook) readings.push({ layer: "visual", scope, remember, text: "De klant vraagt een andere kledinglook." });
  if (keepLook) readings.push({ layer: "preference", scope, remember, text: "Dit is een visuele voorkeur." });
  if (/(maak|make|bedenk|create)/.test(text) && /(video|filmpje|aflevering|reclame|mascotte|personage)/.test(text)) {
    readings.push({ layer: "creative-goal", scope: "video", remember: false, text: "De klant vraagt een productie." });
  }
  if (/(laatste zin|logo|hoger|korter|rustiger|montage)/.test(text)) {
    readings.push({ layer: "new-wish", scope, remember: false, text: "Dit wijzigt een bestaand onderdeel." });
  }
  if (/(onthoud|alleen deze scène|dit personage|rustig blijven|uitbundig)/.test(text)) {
    readings.push({ layer: "preference", scope, remember, text: "Dit blijft bij het genoemde personage of de genoemde scène." });
  }
  if (/(engels|engelse)/.test(text) && /(beelden|versie|video)/.test(text)) {
    readings.push({ layer: "new-wish", scope: "video", remember: false, text: "Dezelfde beelden, andere taal." });
  }
  if (/[“"]/.test(value) || /(zegt|zeg:|says)/.test(text)) {
    readings.push({ layer: "literal-dialogue", scope: "scene", remember: false, text: "Alleen de aangeleverde zin is dialoog." });
  }
  if (/(niet verkopen|geen cannabis|niet blowen|do not sell)/.test(text)) {
    readings.push({ layer: "forbidden", scope: "project", remember: false, text: "Dit resultaat blijft buiten de video." });
  }
  if (/(kost|prijs|hc|betalen)/.test(text)) {
    readings.push({ layer: "commercial", scope: "video", remember: false, text: "Dit raakt de prijs." });
  }
  if (readings.length === 0) readings.push({ layer: "creative-goal", scope, remember: false, text: "De zin blijft een klantopdracht." });
  return readings;
}

/** Technical continuity may become dialogue only when the customer asked for that story. */
export function technicalLineMayBeSpoken(value: string): boolean {
  return readIntentLayers(value).some((item) => item.layer === "story");
}

export const INTERPRETATION_ENGINE = {
  model: null,
  llmConnected: false,
  keyword: ["workflow", "parts", "typo-fold"],
  template: ["proposal-summary", "shot-grammar", "local-scenario-draft"],
  context: "The latest revision is read against the earlier messages. There is no open conversation memory.",
  creative: "Layers are classified locally. An original joke is not written by a model.",
  preference: "A future preference is stored only when the customer says so, and only for the named character.",
  costUsd: 0,
} as const;
