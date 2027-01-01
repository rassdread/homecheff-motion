/**
 * Action direction for customer presets.
 * Chosen movement leads plate preparation and the provider payload.
 * Reliability is honest: unproven tricks are not sold as available choices.
 */

export type PresetActionReliability = "proven" | "supported" | "experimental";

export type PresetActionSpec = {
  id: string;
  nl: string;
  en: string;
  reliability: PresetActionReliability;
  preparation: string;
  approach: string;
  startPose: string;
  path: string;
  finish: string;
  endPose: string;
  framing: string;
  camera: string;
  props: string;
  sfx: string;
};

function action(spec: PresetActionSpec): PresetActionSpec {
  return spec;
}

const FULL_BODY = "full body visible from head to feet, extra space above the head and around the feet so the whole movement stays in frame";

const FOOTBALL_CELEBRATIONS: PresetActionSpec[] = [
  action({
    id: "arms", nl: "Armen wijd", en: "Arms wide", reliability: "supported",
    preparation: "the player is already on the pitch after the goal, facing slightly away from the crowd",
    approach: "runs a few clear steps toward the stands",
    startPose: "full body on the pitch, mid-run toward the crowd, kit and boots visible",
    path: "slows from the run, turns toward the stands and opens both arms in a clear victory pose",
    finish: "holds the open-arm celebration, chest rising, then settles facing the crowd",
    endPose: "both arms stretched wide toward the crowd, feet planted",
    framing: FULL_BODY, camera: "medium-wide tracking camera that keeps the run and the full celebration in frame",
    props: "football kit stays visible", sfx: "crowd roar",
  }),
  action({
    id: "slide", nl: "Knieslide", en: "Knee slide", reliability: "supported",
    preparation: "the player has just scored and is already moving",
    approach: "runs several steps on the grass toward the camera-side",
    startPose: "full body running on the grass, knees ready to drop",
    path: "drops onto the knees and slides forward on the grass",
    finish: "the slide slows, the player rises and lifts both arms",
    endPose: "kneeling or standing after a controlled knee slide, arms rising",
    framing: FULL_BODY, camera: "low tracking camera following the run and the slide",
    props: "boots and kit stay visible", sfx: "grass slide and crowd roar",
  }),
  action({
    id: "jump", nl: "Sprongviering", en: "Jump celebration", reliability: "supported",
    preparation: "the player is on the pitch after the goal with space to jump",
    approach: "takes two short running steps",
    startPose: "full body, knees bent after the short run, ready to jump",
    path: "jumps upward in celebration with arms rising",
    finish: "lands on both feet and holds the celebration",
    endPose: "standing after a clean two-foot landing, arms up",
    framing: FULL_BODY, camera: "medium-wide camera with headroom for the jump",
    props: "full kit visible", sfx: "crowd roar",
  }),
  action({
    id: "dance", nl: "Dansviering", en: "Dance celebration", reliability: "supported",
    preparation: "the player is on the pitch after the goal",
    approach: "jogs a few steps toward open grass",
    startPose: "full body on the pitch, weight on one foot, ready to dance",
    path: "performs a short rhythmic victory dance with clear footwork",
    finish: "finishes the phrase facing the crowd",
    endPose: "standing after the short victory dance, facing the crowd",
    framing: FULL_BODY, camera: "medium-wide camera that keeps the footwork visible",
    props: "kit visible", sfx: "crowd roar",
  }),
];

const SKATE_ACTIONS: PresetActionSpec[] = [
  action({
    id: "ride", nl: "Rijden", en: "Ride", reliability: "supported",
    preparation: "the rider stands on the skateboard at the start of a clear line",
    approach: "pushes once and rolls forward",
    startPose: "full body on a skateboard, both feet on the deck",
    path: "rides forward in a straight urban line with natural balance",
    finish: "keeps rolling, still balanced on the board",
    endPose: "rolling forward still balanced on the board",
    framing: FULL_BODY, camera: "low tracking camera beside the board",
    props: "skateboard fully visible under both feet", sfx: "wheels on pavement",
  }),
  action({
    id: "ollie", nl: "Ollie", en: "Ollie", reliability: "supported",
    preparation: "the rider is already rolling",
    approach: "rides a few metres and bends the knees",
    startPose: "full body riding, knees bent, ready to pop the tail",
    path: "pops an ollie, board rises with the rider",
    finish: "lands back on the board and rolls away",
    endPose: "both feet on the deck, rolling out after the ollie",
    framing: FULL_BODY, camera: "low side camera with room above the board",
    props: "skateboard stays attached and visible", sfx: "tail pop and landing",
  }),
  action({
    id: "jump", nl: "Sprong", en: "Jump", reliability: "supported",
    preparation: "the rider approaches a small rise",
    approach: "rolls toward the rise with speed",
    startPose: "full body riding toward a small rise",
    path: "jumps with the skateboard",
    finish: "lands on the wheels and rolls away",
    endPose: "landing and rolling away on the board",
    framing: FULL_BODY, camera: "side tracking camera",
    props: "board visible", sfx: "wheels and landing",
  }),
  action({
    id: "turn", nl: "Draai", en: "Turn", reliability: "supported",
    preparation: "the rider is rolling forward",
    approach: "sets up the carve with a shoulder turn",
    startPose: "full body riding forward",
    path: "carves a visible turn while staying on the board",
    finish: "exits the turn still rolling",
    endPose: "continuing after a clear carve",
    framing: FULL_BODY, camera: "tracking camera following the carve",
    props: "board visible", sfx: "wheels carving",
  }),
  action({
    id: "land", nl: "Landing", en: "Landing", reliability: "supported",
    preparation: "the rider has left the ground after a small hop",
    approach: "comes down toward the board",
    startPose: "full body in the air above the board after a small hop",
    path: "lands cleanly on the skateboard",
    finish: "absorbs the landing and rides away",
    endPose: "both feet on the deck, rolling out",
    framing: FULL_BODY, camera: "low camera on the landing",
    props: "board visible", sfx: "landing",
  }),
];

const SNOW_ACTIONS: PresetActionSpec[] = [
  action({
    id: "descent", nl: "Filmische afdaling", en: "Cinematic descent", reliability: "supported",
    preparation: "the rider stands on the snowboard at the top of a visible slope",
    approach: "starts moving downhill",
    startPose: "full body on a snowboard, facing downhill",
    path: "rides a cinematic snowboard descent through snow",
    finish: "continues down the slope in balance",
    endPose: "still riding downhill, board under both feet",
    framing: FULL_BODY, camera: "tracking follow camera",
    props: "snowboard visible under both feet", sfx: "wind and snow",
  }),
  action({
    id: "air", nl: "Straight air", en: "Straight air", reliability: "supported",
    preparation: "the rider approaches a small kicker",
    approach: "rides toward the kicker with speed",
    startPose: "full body riding toward a small kicker",
    path: "takes a straight air off the kicker",
    finish: "lands on the board in the snow and rides out",
    endPose: "landing on the board in the snow",
    framing: FULL_BODY, camera: "side camera with headroom for the jump",
    props: "snowboard visible", sfx: "takeoff and landing in snow",
  }),
];

const BASKETBALL_ACTIONS: PresetActionSpec[] = [
  action({
    id: "celebrate", nl: "Overwinningsviering", en: "Victory celebration", reliability: "supported",
    preparation: "the player is on the court after the score",
    approach: "takes a few energetic steps toward the crowd",
    startPose: "full body on the court after the score",
    path: "celebrates the basketball score with energetic body language",
    finish: "holds the celebration toward the crowd",
    endPose: "celebrating toward the crowd",
    framing: FULL_BODY, camera: "low sports camera",
    props: "jersey visible", sfx: "arena crowd",
  }),
  action({
    id: "jumpshot", nl: "Sprongshot", en: "Jump shot", reliability: "supported",
    preparation: "the player holds the ball on the court",
    approach: "sets the feet and bends the knees",
    startPose: "full body holding the ball, knees bent",
    path: "rises into a jump shot and releases the ball",
    finish: "lands and watches the shot",
    endPose: "landing after the shot",
    framing: FULL_BODY, camera: "side camera with headroom",
    props: "basketball visible in the hands", sfx: "sneaker squeak",
  }),
];

const DANCE_ACTIONS: PresetActionSpec[] = [
  action({
    id: "moonwalk", nl: "Moonwalk", en: "Moonwalk", reliability: "supported",
    preparation: "the dancer stands full body with space to glide",
    approach: "sets one foot forward",
    startPose: "full body, one foot forward",
    path: "performs a smooth moonwalk with visible sliding footwork",
    finish: "ends the glide in a clear pose",
    endPose: "finishing the backward glide",
    framing: FULL_BODY, camera: "full-body stage camera",
    props: "dance shoes visible", sfx: "stage room",
  }),
  action({
    id: "shuffle", nl: "Shuffle", en: "Shuffle", reliability: "supported",
    preparation: "the dancer stands with loose knees",
    approach: "starts the running-man rhythm",
    startPose: "full body standing, knees loose",
    path: "performs running-man shuffle footwork",
    finish: "closes the short phrase",
    endPose: "finishing a short shuffle phrase",
    framing: FULL_BODY, camera: "full-body camera that keeps the feet visible",
    props: "shoes visible", sfx: "room tone",
  }),
  action({
    id: "caribbean", nl: "Caribische dans", en: "Caribbean dance", reliability: "supported",
    preparation: "the dancer stands in rhythm",
    approach: "starts the hip and shoulder groove",
    startPose: "full body standing in rhythm",
    path: "dances with Caribbean hip and shoulder rhythm",
    finish: "finishes the short phrase",
    endPose: "finishing a short Caribbean dance phrase",
    framing: FULL_BODY, camera: "full-body camera",
    props: "outfit visible", sfx: "room tone",
  }),
];

function simpleAction(
  id: string, nl: string, en: string, startPose: string, path: string, endPose: string, camera: string, props: string, sfx: string,
): PresetActionSpec {
  return action({
    id, nl, en, reliability: "supported",
    preparation: startPose, approach: path, startPose, path, finish: endPose, endPose,
    framing: FULL_BODY, camera, props, sfx,
  });
}

const GENERIC_ACTIONS: Record<string, PresetActionSpec[]> = {
  stadium_entrance: [
    simpleAction("walk", "Het veld op lopen", "Walk onto the pitch", "standing in the tunnel", "walks from the tunnel into the stadium", "walking onto the pitch", "tracking follow", "kit visible", "crowd"),
    simpleAction("wave", "Zwaaien naar het publiek", "Wave to the crowd", "walking onto the pitch", "enters and waves to the crowd", "waving to the stands", "broadcast camera", "kit visible", "crowd"),
  ],
  penalty_kick: [
    simpleAction("runup", "Aanloop en schot", "Run-up and shot", "standing behind the penalty spot", "takes a short run-up and strikes the ball", "follow-through after the kick", "side sports camera", "ball visible", "kick and crowd"),
  ],
  goalkeeper_save: [
    simpleAction("dive", "Duikende redding", "Diving save", "set in the goal, knees bent", "dives sideways to make a save", "landing after the dive", "behind-goal camera", "gloves visible", "crowd"),
  ],
  cycling_finish: [
    simpleAction("arms", "Armen omhoog", "Arms raised", "riding toward the finish", "crosses the finish and raises both arms", "arms raised after the line", "side tracking", "bicycle visible", "crowd"),
  ],
  superhero_landing: [
    simpleAction("land", "Heldenlanding", "Hero landing", "descending toward the ground", "lands in a heroic crouch and rises", "kneeling hero pose", "low cinematic camera", "full costume visible", "impact"),
  ],
  hero_entrance: [
    simpleAction("enter", "Heldhaftige entree", "Heroic entrance", "standing ready", "walks in and hits a heroic pose", "heroic pose", "slow push-in", "full body visible", "ambience"),
  ],
  city_sprint: [
    simpleAction("sprint", "Sprint", "Sprint", "starting stance", "sprints through the city", "running at speed", "tracking follow", "shoes visible", "footsteps"),
  ],
  fitness_workout: [
    simpleAction("squat", "Squat", "Squat", "standing in the gym", "performs a controlled squat", "standing after the squat", "side gym camera", "full body visible", "gym room"),
    simpleAction("pushup", "Opdrukken", "Push-up", "plank position", "performs a controlled push-up", "plank after one push-up", "side camera", "full body visible", "gym room"),
  ],
  boxing_entrance: [
    simpleAction("enter", "Ringentree", "Ring entrance", "walking toward the ring", "enters the boxing ring", "standing in the ring", "tracking", "gloves visible", "crowd"),
  ],
  running_challenge: [
    simpleAction("run", "Hardlopen", "Run", "starting stance", "runs a clear stride", "running forward", "tracking", "shoes visible", "footsteps"),
  ],
  training_montage: [
    simpleAction("train", "Trainingsbeweging", "Training move", "ready stance", "performs one clear training movement", "finishing the exercise", "sports camera", "full body visible", "gym"),
  ],
  mountain_summit: [
    simpleAction("arrive", "Top bereiken", "Reach the summit", "climbing the last steps", "arrives on the summit and looks out", "standing on the summit", "wide cinematic", "full body visible", "wind"),
  ],
  mascot_celebration: [
    simpleAction("wave", "Zwaaien", "Wave", "standing", "celebrates and waves", "waving", "medium-wide", "mascot body visible", "crowd"),
    simpleAction("jump", "Sprong", "Jump", "knees bent", "jumps in celebration", "landing", "medium-wide", "full mascot visible", "crowd"),
  ],
};

const BY_PRESET: Record<string, PresetActionSpec[]> = {
  goal_celebration: FOOTBALL_CELEBRATIONS,
  championship_celebration: FOOTBALL_CELEBRATIONS,
  team_celebration: FOOTBALL_CELEBRATIONS,
  skateboard_trick: SKATE_ACTIONS,
  snowboard_jump: SNOW_ACTIONS,
  basketball_dunk_celebration: BASKETBALL_ACTIONS,
  moonwalk: DANCE_ACTIONS,
  stage_performance: DANCE_ACTIONS,
  dance_challenge: DANCE_ACTIONS,
  concert_moment: DANCE_ACTIONS,
  tiktok_trend: DANCE_ACTIONS.filter((item) => item.id === "shuffle" || item.id === "caribbean" || item.id === "moonwalk"),
  ...GENERIC_ACTIONS,
};

const WITHDRAWN_ACTION_LABELS = [
  "arabier-salto", "arabian flip", "arabian", "salto", "flip",
  "180", "360", "grab", "dunkviering", "dunk celebration", "breakdance",
];

export function presetActionsFor(presetId: string): PresetActionSpec[] {
  return BY_PRESET[presetId] ?? [];
}

export function presetActionQuestionId(presetId: string): "celebration" | "action" | null {
  if (!presetActionsFor(presetId).length) return null;
  return presetId === "goal_celebration" || presetId === "championship_celebration" ? "celebration" : "action";
}

export function selectedPresetAction(presetId: string, choices: Record<string, string>): PresetActionSpec | null {
  const actions = presetActionsFor(presetId);
  if (!actions.length) return null;
  const questionId = presetActionQuestionId(presetId);
  const picked = questionId ? choices[questionId] : undefined;
  return actions.find((item) => item.id === picked) ?? actions[0] ?? null;
}

export function withdrawnPresetActionRequest(messages: string[]): string | null {
  for (const line of messages.join("\n").split("\n")) {
    const match = line.match(/^\s*(?:viering|celebration|actie|action)\s*:\s*(.+)$/i);
    const answer = match?.[1]?.trim().toLowerCase() ?? "";
    if (answer && WITHDRAWN_ACTION_LABELS.includes(answer)) return match![1]!.trim();
  }
  return null;
}

export function presetActionPrompt(spec: PresetActionSpec): string {
  return [
    `PRIMARY ACTION: ${spec.path}.`,
    `Preparation: ${spec.preparation}.`,
    `Approach: ${spec.approach}.`,
    `Start pose: ${spec.startPose}.`,
    `Action path: ${spec.path}.`,
    `Finish: ${spec.finish}.`,
    `End pose: ${spec.endPose}.`,
    `Framing: ${spec.framing}.`,
    `Camera: ${spec.camera}.`,
    `Props: ${spec.props}.`,
    "Show the complete action from preparation through a natural finish.",
    "The selected action leads the whole shot. Do not replace it with a simpler celebration or a different trick.",
    "Perform this action clearly and continuously.",
  ].join(" ");
}

export function presetActionPlatePrompt(spec: PresetActionSpec): string {
  return [
    `Start frame for this action: ${spec.startPose}.`,
    `Preparation visible: ${spec.preparation}.`,
    `Leave movement space: ${spec.framing}.`,
    `Keep visible: ${spec.props}.`,
    "Do not crop the body so tightly that the action cannot be performed.",
  ].join(" ");
}

export function presetActionReliabilityNote(spec: PresetActionSpec, en: boolean): string {
  if (spec.reliability === "proven") {
    return en ? "This action is practically proven on the current route." : "Deze actie is praktisch bewezen op de huidige route.";
  }
  if (spec.reliability === "supported") {
    return en
      ? "Studio directs this action. Exact athletic detail can still vary."
      : "Studio stuurt deze actie aan. Exacte sportdetails kunnen nog wisselen.";
  }
  return en
    ? "Studio directs this exact action and will not silently replace it. The precise trick is not yet practically proven."
    : "Studio stuurt deze exacte actie aan en vervangt haar niet stilzwijgend. De precieze trick is nog niet praktisch bewezen.";
}
