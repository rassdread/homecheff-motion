/**
 * Shared recipe contract for customer presets.
 * One structure, preset-specific configuration. Safe for the customer UI.
 */

import { getMotionActionPreset, isMotionActionPresetId } from "@/lib/motion-action-presets";
import type { MotionActionPresetId } from "@/types/motion-action-presets";
import { resolveMotionPresetStoryboard } from "@/lib/motion-preset-storyboards";
import { activeActionHc, quoteCompletePresetHc } from "@/lib/studio-production-price-catalog";
import { selectPresetSoundtrack, type PresetSoundtrack } from "@/lib/studio-preset-soundtrack";
import {
  presetActionPlatePrompt,
  presetActionPrompt,
  presetActionQuestionId,
  presetActionsFor,
  selectedPresetAction,
  withdrawnPresetActionRequest,
} from "@/lib/studio-preset-actions";

export type PresetChoice = { id: string; nl: string; en: string; prompt: string };

export type PresetQuestion = {
  id: string;
  nl: string;
  en: string;
  choices: PresetChoice[];
};

export type PresetRecipe = {
  id: MotionActionPresetId;
  title: string;
  outcomeNl: string;
  outcomeEn: string;
  seconds: number;
  preparePlate: boolean;
  clothingNl: string;
  clothingEn: string;
  environment: string;
  questions: PresetQuestion[];
  defaults: Record<string, string>;
  soundtrack: PresetSoundtrack | null;
  generatedAmbience: { prompt: string; durationSeconds: number } | null;
};

export type PresetQuoteLine = { id: string; action: string; hc: number };

const AUTO: PresetChoice = {
  id: "studio",
  nl: "Laat Studio kiezen",
  en: "Let Studio choose",
  prompt: "Studio chooses a fitting professional option.",
};

function choice(id: string, nl: string, en: string, prompt: string): PresetChoice {
  return { id, nl, en, prompt };
}

function question(id: string, nl: string, en: string, choices: PresetChoice[]): PresetQuestion {
  return { id, nl, en, choices: [...choices, AUTO] };
}

const CAMERA = question("camera", "Camera", "Camera", [
  choice("follow", "Meelopend", "Tracking", "tracking camera that follows the action"),
  choice("slow", "Slow motion", "Slow motion", "slow-motion sports camera"),
  choice("wide", "Wijd actiebeeld", "Wide action", "wide camera that keeps the full body and the whole action in frame"),
  choice("tv", "Televisieperspectief", "Broadcast view", "television sports broadcast camera"),
]);

const SOUND_NONE = choice("none", "Geen muziek en geen geluid", "No music and no sound", "silent picture, no music and no generated ambience");

const SOUND_SPORT = question("sound", "Geluid", "Sound", [
  choice("crowd", "Juichend publiek", "Cheering crowd", "audible cheering stadium crowd"),
  choice("music", "Muziek", "Music", "catalog music bed"),
  choice("both", "Beide", "Both", "catalog music and audible cheering crowd"),
  SOUND_NONE,
]);

const SOUND_ACTION = question("sound", "Geluid", "Sound", [
  choice("ambient", "Omgevingsgeluid", "Ambience", "activity-matched ambience"),
  choice("music", "Muziek", "Music", "catalog music bed"),
  choice("both", "Beide", "Both", "catalog music and activity-matched ambience"),
  SOUND_NONE,
]);

const SOUND_DANCE = question("sound", "Geluid", "Sound", [
  choice("music", "Muziek", "Music", "dance music matching the movement rhythm"),
  choice("both", "Muziek en zaalgeluid", "Music and room tone", "dance music with light room ambience"),
  SOUND_NONE,
]);

function actionQuestion(presetId: string): PresetQuestion | null {
  const actions = presetActionsFor(presetId);
  const id = presetActionQuestionId(presetId);
  if (!id || !actions.length) return null;
  return question(
    id,
    id === "celebration" ? "Viering" : "Actie",
    id === "celebration" ? "Celebration" : "Action",
    actions.map((item) => choice(item.id, item.nl, item.en, item.path)),
  );
}

function venueQuestion(presetId: string): PresetQuestion {
  if (presetId === "skateboard_trick") {
    return question("venue", "Locatie", "Venue", [
      choice("park", "Skatepark", "Skate park", "outdoor skate park with ramps and open concrete"),
      choice("street", "Straat", "Street", "urban street with pavement and open riding space"),
      choice("plaza", "Plein", "Plaza", "open city plaza with smooth ground"),
      choice("own", "Eigen locatiereferentie", "Own venue reference", "use the customer's venue reference"),
    ]);
  }
  if (presetId === "snowboard_jump") {
    return question("venue", "Locatie", "Venue", [
      choice("piste", "Skipiste", "Ski piste", "groomed snowy ski piste"),
      choice("mountain", "Berghelling", "Mountain slope", "open snowy mountain slope"),
      choice("snowpark", "Snowpark", "Snow park", "snow park with a small kicker"),
      choice("own", "Eigen locatiereferentie", "Own venue reference", "use the customer's venue reference"),
    ]);
  }
  if (presetId === "basketball_dunk_celebration") {
    return question("venue", "Locatie", "Venue", [
      choice("indoor", "Sporthal", "Indoor court", "indoor basketball court"),
      choice("outdoor", "Buitenveld", "Outdoor court", "outdoor basketball court"),
      choice("arena", "Arena", "Arena", "packed basketball arena"),
      choice("own", "Eigen locatiereferentie", "Own venue reference", "use the customer's venue reference"),
    ]);
  }
  if (presetId === "cycling_finish") {
    return question("venue", "Locatie", "Venue", [
      choice("road", "Finishweg", "Finish straight", "road cycling finish straight"),
      choice("city", "Stadsfinish", "City finish", "city road finish with barriers"),
      choice("own", "Eigen locatiereferentie", "Own venue reference", "use the customer's venue reference"),
    ]);
  }
  return question("venue", "Locatie", "Venue", [
    choice("day", "Dagwedstrijd", "Day match", "daylight match in a stadium"),
    choice("night", "Avondwedstrijd", "Night match", "night match under stadium floodlights"),
    choice("big", "Groot stadion", "Large stadium", "large packed stadium"),
    choice("own", "Eigen locatiereferentie", "Own venue reference", "use the customer's venue reference"),
  ]);
}

function sportQuestions(presetId: string): PresetQuestion[] {
  const action = actionQuestion(presetId);
  const football = presetId === "goal_celebration" || presetId === "championship_celebration" ||
    presetId === "stadium_entrance" || presetId === "penalty_kick" || presetId === "goalkeeper_save" ||
    presetId === "team_celebration";
  const clothing = presetId === "skateboard_trick"
    ? question("clothing", "Kleding", "Clothing", [
      choice("kit", "Passende skatewear", "Matching skatewear", "skate shoes, loose skate clothing and a visible skateboard"),
      choice("own", "Eigen outfitreferentie", "Own outfit reference", "use the customer's outfit reference"),
    ])
    : presetId === "snowboard_jump"
      ? question("clothing", "Kleding", "Clothing", [
        choice("kit", "Snowboardkleding", "Snowboard clothing", "snowboard jacket, pants, boots and bindings"),
        choice("own", "Eigen outfitreferentie", "Own outfit reference", "use the customer's outfit reference"),
      ])
      : presetId === "basketball_dunk_celebration"
        ? question("clothing", "Kleding", "Clothing", [
          choice("kit", "Basketbaltenue", "Basketball kit", "basketball jersey, shorts and sneakers"),
          choice("own", "Eigen shirtreferentie", "Own shirt reference", "use the customer's shirt reference"),
        ])
        : question("clothing", "Kleding", "Clothing", [
          choice("kit", football ? "Passend tenue" : "Passende sportkleding", football ? "Matching kit" : "Matching sportswear", "matching sport kit and sport shoes"),
          choice("colors", "Teamkleuren", "Team colours", "sport kit in clear team colours"),
          choice("own", "Eigen shirtreferentie", "Own shirt reference", "use the customer's shirt reference"),
        ]);
  return [
    ...(action ? [action] : []),
    clothing,
    venueQuestion(presetId),
    CAMERA,
    football ? SOUND_SPORT : SOUND_ACTION,
  ];
}

function questionsFor(category: string, id: string): PresetQuestion[] {
  if (category === "sports") return sportQuestions(id);
  if (category === "dance") {
    const action = actionQuestion(id);
    return [
      ...(action ? [action] : []),
      question("clothing", "Kleding", "Clothing", [
        choice("stage", "Podiumkleding", "Stage outfit", "stage-ready dance outfit"),
        choice("casual", "Eigen kleding behouden", "Keep own clothes", "keep the clothing from the source photo"),
      ]),
      question("venue", "Omgeving", "Setting", [
        choice("stage", "Podium", "Stage", "lit performance stage"),
        choice("studio", "Dansstudio", "Dance studio", "bright dance studio"),
      ]),
      CAMERA,
      SOUND_DANCE,
    ];
  }
  if (id === "red_carpet_moment" || id === "fashion_runway" || id === "fans_recognize_me") {
    return [
      question("clothing", "Kleding", "Clothing", [
        choice("formal", "Formele gelegenheidskleding", "Formal outfit", "formal event clothing"),
        choice("own", "Eigen kleding behouden", "Keep own clothes", "keep the clothing from the source photo"),
      ]),
      question("venue", "Omgeving", "Setting", [
        choice("carpet", "Rode loper", "Red carpet", "red carpet with photographers"),
        choice("runway", "Catwalk", "Runway", "fashion runway"),
      ]),
      CAMERA,
      question("sound", "Geluid", "Sound", [
        choice("crowd", "Publiek en camera's", "Crowd and cameras", "crowd murmur and camera shutters"),
        choice("music", "Muziek", "Music", "catalog music bed"),
        choice("both", "Beide", "Both", "catalog music with crowd and camera ambience"),
        SOUND_NONE,
      ]),
    ];
  }
  if (category === "adventure") {
    const action = actionQuestion(id);
    return [
      ...(action ? [action] : []),
      question("venue", "Omgeving", "Setting", [
        choice("recipe", "Omgeving van de preset", "Preset setting", "the preset environment"),
        choice("own", "Eigen locatiereferentie", "Own location reference", "use the customer's location reference"),
      ]),
      CAMERA,
      question("sound", "Geluid", "Sound", [
        choice("ambient", "Omgevingsgeluid", "Ambience", "location ambience"),
        choice("music", "Muziek", "Music", "catalog music bed"),
        choice("both", "Beide", "Both", "catalog music and location ambience"),
        SOUND_NONE,
      ]),
    ];
  }
  const action = actionQuestion(id);
  return [
    ...(action ? [action] : []),
    question("venue", "Omgeving", "Setting", [
      choice("recipe", "Omgeving van de preset", "Preset setting", "the preset environment"),
    ]),
    CAMERA,
    question("sound", "Geluid", "Sound", [
      choice("music", "Muziek", "Music", "catalog music bed"),
      choice("both", "Muziek en passende effecten", "Music and matching effects", "catalog music and action-matched effects"),
      SOUND_NONE,
    ]),
  ];
}

function defaultsFor(questions: PresetQuestion[]): Record<string, string> {
  return Object.fromEntries(questions.map((item) => [item.id, item.choices[0]!.id]));
}

function clothingFor(category: string, id: string): { nl: string; en: string } {
  if (id === "skateboard_trick") return { nl: "passende skatewear en skateschoenen", en: "matching skatewear and skate shoes" };
  if (id === "snowboard_jump") return { nl: "snowboardkleding, boots en bindingen", en: "snowboard clothing, boots and bindings" };
  if (id === "basketball_dunk_celebration") return { nl: "basketbaltenue en sneakers", en: "basketball kit and sneakers" };
  if (category === "sports") return { nl: "passend sporttenue en sportschoenen", en: "matching sport kit and sport shoes" };
  if (category === "dance") return { nl: "podiumkleding die bij de dans past", en: "stage clothing that fits the dance" };
  if (id === "red_carpet_moment" || id === "fashion_runway") return { nl: "formele gelegenheidskleding", en: "formal event clothing" };
  return { nl: "kleding die bij de scène past, met behoud van identiteit", en: "scene-appropriate clothing while keeping identity" };
}

function ambienceFor(category: string, environment: string, sound: string | undefined, presetId = ""): PresetRecipe["generatedAmbience"] {
  if (sound === "music" || sound === "none") return null;
  if (presetId === "skateboard_trick") return { prompt: "Skateboard wheels on concrete and light outdoor street ambience, no music, no speech", durationSeconds: 8 };
  if (presetId === "snowboard_jump") return { prompt: "Snowboard carving through snow with mountain wind, no music, no speech", durationSeconds: 8 };
  if (presetId === "basketball_dunk_celebration") return { prompt: "Indoor basketball arena crowd and sneaker squeaks, no music, no speech", durationSeconds: 8 };
  if (presetId === "cycling_finish") return { prompt: "Road cycling finish crowd and freewheel whir, no music, no speech", durationSeconds: 8 };
  if (category === "sports" || /stadium|stadion|football|voetbal/i.test(environment)) {
    return { prompt: "Loud cheering football stadium crowd roar, no music, no speech", durationSeconds: 8 };
  }
  if (category === "dance") return sound === "both" ? { prompt: "Light indoor dance studio room tone, no music", durationSeconds: 8 } : null;
  if (/carpet|runway|fashion/i.test(environment) || category === "glamour") {
    return { prompt: "Red carpet crowd murmur and camera shutters, no speech", durationSeconds: 8 };
  }
  if (category === "adventure") return { prompt: `Natural ambience for ${environment}, no music, no speech`, durationSeconds: 8 };
  return { prompt: `Action-matched ambience for ${environment}, no speech`, durationSeconds: 8 };
}

export function studioPresetRecipe(id: string): PresetRecipe | null {
  if (!isMotionActionPresetId(id)) return null;
  const preset = getMotionActionPreset(id);
  if (!preset) return null;
  const questions = questionsFor(preset.category, preset.id);
  const clothing = clothingFor(preset.category, preset.id);
  return {
    id: preset.id,
    title: preset.title,
    outcomeNl: preset.userFacingDescription,
    outcomeEn: preset.shortDescription,
    seconds: preset.recommendedDurationSeconds,
    preparePlate: true,
    clothingNl: clothing.nl,
    clothingEn: clothing.en,
    environment: preset.sceneSettings.environment,
    questions,
    defaults: defaultsFor(questions),
    soundtrack: selectPresetSoundtrack(preset.id),
    generatedAmbience: ambienceFor(preset.category, preset.sceneSettings.environment, defaultsFor(questions).sound, preset.id),
  };
}

export function unmatchedPresetChoice(recipe: PresetRecipe, messages: string[]): string | null {
  const withdrawn = withdrawnPresetActionRequest(messages);
  if (withdrawn) return withdrawn;
  const lines = messages.join("\n").split("\n");
  for (const item of recipe.questions) {
    let answer = "";
    for (const line of lines) {
      const match = line.match(new RegExp(`^\\s*(?:${item.nl}|${item.en}|${item.id})\\s*:\\s*(.+)`, "i"));
      if (match?.[1]) answer = match[1].trim();
    }
    if (!answer) continue;
    const picked = item.choices.find((choiceItem) =>
      answer.toLowerCase() === choiceItem.id || answer.toLowerCase() === choiceItem.nl.toLowerCase() || answer.toLowerCase() === choiceItem.en.toLowerCase());
    if (!picked) return answer;
  }
  return null;
}

export function readPresetChoiceAnswers(recipe: PresetRecipe, messages: string[]): Record<string, string> {
  const lines = messages.join("\n").split("\n");
  const selected = { ...recipe.defaults };
  for (const item of recipe.questions) {
    let answer = "";
    for (const line of lines) {
      const match = line.match(new RegExp(`^\\s*(?:${item.nl}|${item.en}|${item.id})\\s*:\\s*(.+)`, "i"));
      if (match?.[1]) answer = match[1].trim().toLowerCase();
    }
    if (!answer) continue;
    const picked = item.choices.find((choiceItem) =>
      answer === choiceItem.id || answer === choiceItem.nl.toLowerCase() || answer === choiceItem.en.toLowerCase());
    if (picked) selected[item.id] = picked.id;
  }
  return selected;
}

export function readPresetChoices(recipe: PresetRecipe, messages: string[]): Record<string, string> {
  const answers = readPresetChoiceAnswers(recipe, messages);
  return Object.fromEntries(Object.entries(answers).map(([id, value]) => [id, value === "studio" ? recipe.defaults[id]! : value]));
}

export function presetFreeText(recipe: PresetRecipe, messages: string[]): string[] {
  return messages.map((message) => message.trim()).filter((message) => {
    if (!message) return false;
    if (/personalisatievragen|personalisation questions|personaliseer|personalise/i.test(message)) return false;
    if (/^ik wil een video|^i want /i.test(message)) return false;
    if (/doelpuntviering|goal celebration video/i.test(message)) return false;
    return !recipe.questions.some((item) => new RegExp(`^(?:${item.nl}|${item.en}|${item.id})\\s*:`, "i").test(message));
  });
}

export function presetChoicePrompt(recipe: PresetRecipe, choices: Record<string, string>): string {
  return recipe.questions.map((item) => {
    const picked = item.choices.find((choiceItem) => choiceItem.id === (choices[item.id] ?? recipe.defaults[item.id])) ?? item.choices[0]!;
    return `${item.en}: ${picked.prompt}`;
  }).join(". ");
}

export function presetPlatePrompt(recipe: PresetRecipe, choices: Record<string, string>, en = false): string {
  const clothingQuestion = recipe.questions.find((item) => item.id === "clothing");
  const picked = clothingQuestion?.choices.find((item) => item.id === (choices.clothing ?? recipe.defaults.clothing));
  const keepOwnClothes = picked?.id === "casual" || (picked?.id === "own" && /keep the clothing|eigen kleding behouden/i.test(`${picked.en} ${picked.nl}`));
  const clothing = keepOwnClothes
    ? (en ? "Keep the clothing from the source photo." : "Behoud de kleding van de bronfoto.")
    : picked
      ? `${en ? picked.en : picked.nl}. ${picked.prompt}`
      : (en ? recipe.clothingEn : recipe.clothingNl);
  const action = selectedPresetAction(recipe.id, choices);
  return [
    `Prepare one photoreal start frame for ${recipe.title}.`,
    "Keep the same recognizable person, face, age and body.",
    "Preserve the original skin tone, facial features, hair structure, age appearance, body build and recognizability. Clothing and setting may change. Identity must not.",
    `Clothing: ${clothing}.`,
    `Environment: ${recipe.environment}.`,
    action ? presetActionPlatePrompt(action) : "",
    presetChoicePrompt(recipe, choices),
    picked?.id === "own" && !keepOwnClothes ? "Use the attached clothing reference for the kit, colours and visible logos." : "",
    choices.venue === "own" ? "Use the attached location reference for the setting." : "",
    "Natural transition from the original photo into this scene. No extra people in front.",
  ].filter(Boolean).join(" ");
}

export function presetRecipeMotionPrompt(recipe: PresetRecipe, choices: Record<string, string>): string | null {
  const preset = getMotionActionPreset(recipe.id);
  const storyboard = resolveMotionPresetStoryboard(recipe.id);
  if (!preset || !storyboard) return null;
  const action = selectedPresetAction(recipe.id, choices);
  const cameraQuestion = recipe.questions.find((item) => item.id === "camera");
  const camera = cameraQuestion?.choices.find((item) => item.id === (choices.camera ?? recipe.defaults.camera));
  return [
    action ? presetActionPrompt(action) : [
      preset.promptTemplate.trim(),
      "Show preparation, the planned action and a natural finish.",
      "Keep the full body visible throughout the movement.",
    ].join(" "),
    camera ? `Customer camera choice leads: ${camera.prompt}.` : "",
    "Keep the head, full body and props visible for the entire clip. Do not tilt down or crop the head.",
    `Environment: ${preset.sceneSettings.environment}.`,
    preset.sceneSettings.backgroundPrompt.trim(),
    presetChoicePrompt(recipe, choices),
    `Duration exactly ${recipe.seconds} seconds.`,
    "Keep the prepared start frame and the person recognizable.",
    "Preserve the original skin tone, facial features, hair structure, age appearance, body build and recognizability throughout the clip.",
    "No added speech, logos or on-screen text.",
    preset.negativePrompt.trim(),
  ].filter(Boolean).join("\n");
}

export function presetChoiceSummary(recipe: PresetRecipe, choices: Record<string, string>, en: boolean, answers?: Record<string, string>): string {
  return recipe.questions.map((item) => {
    const answered = answers?.[item.id];
    const resolvedId = choices[item.id] ?? recipe.defaults[item.id];
    const picked = item.choices.find((choiceItem) => choiceItem.id === resolvedId) ?? item.choices[0]!;
    if (answered === "studio") {
      return en
        ? `${item.en}: Let Studio choose → ${picked.en}`
        : `${item.nl}: Laat Studio kiezen → ${picked.nl}`;
    }
    return `${en ? item.en : item.nl}: ${en ? picked.en : picked.nl}`;
  }).join(" · ");
}

export function quoteStudioPresetRecipe(id: string, messages: string[] = [], env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env) {
  const recipe = studioPresetRecipe(id);
  const motionHc = quoteCompletePresetHc(env);
  if (!recipe || motionHc == null) return null;
  const choices = readPresetChoices(recipe, messages);
  if (unmatchedPresetChoice(recipe, messages)) return null;
  const action = selectedPresetAction(recipe.id, choices);
  const ambience = ambienceFor(
    getMotionActionPreset(recipe.id)?.category ?? "",
    recipe.environment,
    choices.sound,
    recipe.id,
  );
  const wantsMusic = choices.sound !== "crowd" && choices.sound !== "ambient" && choices.sound !== "none";
  const lines: PresetQuoteLine[] = [{ id: "preset-motion", action: "motion_render_8s_1080p_turbo", hc: motionHc }];
  if (recipe.preparePlate) {
    const plateHc = activeActionHc("image_generation", env);
    if (plateHc == null) return null;
    lines.push({ id: "preset-plate", action: "image_generation", hc: plateHc });
  }
  if (ambience) {
    const sfxHc = activeActionHc("sfx_generation", env);
    if (sfxHc == null) return null;
    lines.push({ id: "preset-ambience", action: "sfx_generation", hc: sfxHc });
  }
  lines.push({ id: "preset-montage", action: "montage_local", hc: 0 });
  return {
    recipe,
    choices,
    ambience,
    lines,
    totalHc: lines.reduce((sum, line) => sum + line.hc, 0),
    soundtrack: wantsMusic ? selectPresetSoundtrack(recipe.id, action?.id) : null,
  };
}

export function presetDefaultMessage(recipe: PresetRecipe, en: boolean): string {
  return recipe.questions.map((item) => {
    const picked = item.choices.find((choiceItem) => choiceItem.id === recipe.defaults[item.id]) ?? item.choices[0]!;
    return `${en ? item.en : item.nl}: ${en ? picked.en : picked.nl}`;
  }).join("\n");
}
