/**
 * Acting notes from ordinary chat.
 * A remark steers the current request. It is stored on one character only after confirmation.
 */

export type ActingScope = "scene" | "film" | "character";

export type ActingRemark = {
  scope: ActingScope;
  confirmed: boolean;
  prompt: string;
};

export type ActingStore = Record<string, ActingRemark>;

/**
 * The owner's confirmed performance for Sergio.
 * It belongs to Sergio alone and is not copied onto Rasta or CHEFF.
 */
export const SERGIO_ACTING_PROFILE = {
  personality: "Tough, self-assured, controlled and in charge. He is the founder of HomeCheff and has natural authority.",
  energy: "Calm and dominant. No forced enthusiasm.",
  movement: "Upright, relaxed posture. Shoulders quietly back, chin slightly raised, a firm natural stance. One hand may rest in a pocket. Movements stay quiet and purposeful, with confident eye contact.",
  expression: "A relaxed, controlled face and a subtle asymmetrical smirk. The mouth closes after speaking. No visible teeth, no wide smile, no exaggerated cheerful expression. An optional short, controlled wink.",
  humor: "Dry, knowing and lightly sarcastic. He understands exactly what is meant and answers with a telling look.",
  speech: "Say 'Ik maak die regels niet, man.' Dry, confident and lightly sarcastic. Keep an existing voice. Do not generate a new clone.",
  gesture: "At most one relaxed hand gesture. No flamboyant gestures.",
  dance: "Stay quiet and dominant in the center. Move only subtly with the reggae: a calm nod on the beat, minimal shoulder movement, a small weight shift, and at most one relaxed hand gesture. Look toward the camera with control. No exaggerated dancing, bouncing, excessive smiling, flamboyant gestures, exaggerated hip movement, overacting or forced enthusiasm.",
  exuberance: "Low. Understated charisma, calm authority, relaxed masculine body language, subtle swagger and dry humor.",
  others: "Do not apply this performance to anyone else. Rasta keeps dancing smoothly and exuberantly. CHEFF keeps joining in enthusiastically and comically.",
  outfit: "Keep the dark polo with two white stripes on the collar and sleeves, dark blue jeans, and black shoes with black soles. Do not change the jeans to grey. Use the full clothing reference together with the face master.",
} as const;

export function actingProfilePrompt(profile: {
  personality: string;
  energy: string;
  movement: string;
  expression: string;
  humor: string;
  speech: string;
  gesture: string;
  dance: string;
  exuberance: string;
  others: string;
  outfit: string;
}): string {
  return [
    `Personality: ${profile.personality}`,
    `Energy: ${profile.energy}`,
    `Movement: ${profile.movement}`,
    `Expression: ${profile.expression}`,
    `Humor: ${profile.humor}`,
    `Speech: ${profile.speech}`,
    `Gesture: ${profile.gesture}`,
    `Dance: ${profile.dance}`,
    `Presence: ${profile.exuberance}`,
    `Other people: ${profile.others}`,
    `Clothes: ${profile.outfit}`,
  ].join(" ");
}

/** The saved profile applies only when the character is Sergio. */
export function savedActingForCharacter(character: { id?: string | null; name?: string | null }): string {
  const name = character.name?.trim().toLocaleLowerCase("nl") ?? "";
  const id = character.id?.trim().toLocaleLowerCase("nl") ?? "";
  if (name !== "sergio" && id !== "sergio") return "";
  return `Performance of Sergio only. ${actingProfilePrompt(SERGIO_ACTING_PROFILE)}`;
}

const NOTES: Array<{ pattern: RegExp; prompt: string }> = [
  { pattern: /(rustiger bewe|beweeg\w* (normaal )?veel rustiger|move more calmly|move more quietly)/, prompt: "Move more slowly and with less energy. Use smaller steps and quieter arms." },
  { pattern: /(zelfverzekerder|zelfverzekerd|more confident|self-assured)/, prompt: "Stand and move with quiet confidence. Keep a relaxed posture and no nervous gestures. This performance belongs to Sergio only when the character is Sergio." },
  { pattern: /(glimlach\w* (is )?overdreven|overdreven\w* glimlach|smile is too (big|wide|much)|forced smile)/, prompt: "Use a small restrained smile. Do not use a wide grin, a forced laugh, or raised eyebrows." },
  { pattern: /(zo dans ik (helemaal )?niet|that is not how i dance|niet zo dansen)/, prompt: "Do not use that dance. Keep the movement natural for this person." },
  { pattern: /(beetje meebew|alleen een beetje|only move a little|move a little with the music)/, prompt: "Only a small movement on the music. Shift the feet slightly, keep the shoulders loose, and keep the arms mostly down." },
  { pattern: /(reactie iets droger|iets droger|drier reaction|more deadpan)/, prompt: "Make the reaction drier. Use a short pause and a small one-sided smile. No broad laugh and no raised eyebrows." },
  { pattern: /(nuchter|droge humor|dry humor|licht sarcast)/, prompt: "Keep the performance calm, dry and slightly sarcastic. Expressions stay small." },
];

function scopeOf(text: string): ActingScope {
  if (/(deze scène|dit shot|this scene|this shot)/.test(text)) return "scene";
  if (/(hele film|hele video|whole film|whole video|de rest van de film)/.test(text)) return "film";
  if (/(voortaan|altijd|normaal|onthoud|bewaar|dit personage|from now on|always)/.test(text)) return "character";
  return "film";
}

function confirmed(text: string): boolean {
  return /(bevestig|ja,? onthoud|bewaar dit|confirmed|save this)/.test(text);
}

/** Turns a chat remark into a provider instruction. An empty prompt means the text is not an acting note. */
export function readActingRemark(text: string): ActingRemark | null {
  const lower = text.toLocaleLowerCase("nl");
  const prompts = NOTES.filter((note) => note.pattern.test(lower)).map((note) => note.prompt);
  if (prompts.length === 0) return null;
  const scope = scopeOf(lower);
  return {
    scope,
    confirmed: scope === "character" && confirmed(lower),
    prompt: prompts.join(" "),
  };
}

export function actingPromptFor(text: string): string {
  return readActingRemark(text)?.prompt ?? "";
}

/** Writes a lasting preference for one character. Other characters stay untouched. */
export function commitActingPreference(input: {
  characterId: string;
  remark: ActingRemark | null;
  confirmed: boolean;
  store: ActingStore;
}): ActingStore {
  if (!input.remark || input.remark.scope !== "character" || !input.confirmed) return input.store;
  return {
    ...input.store,
    [input.characterId]: { ...input.remark, confirmed: true },
  };
}

export function actingPromptForCharacter(store: ActingStore, characterId: string): string {
  return store[characterId]?.prompt ?? "";
}
