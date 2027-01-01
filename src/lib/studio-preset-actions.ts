/**
 * Action direction for customer presets.
 * Chosen movement leads plate preparation and the provider payload.
 * Reliability is honest: supported actions are not sold as proven tricks.
 */

export type PresetActionReliability = "proven" | "supported" | "experimental";

export type PresetActionSpec = {
  id: string;
  nl: string;
  en: string;
  reliability: PresetActionReliability;
  startPose: string;
  endPose: string;
  path: string;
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
    startPose: "standing on the pitch after the goal, chest open, feet planted",
    endPose: "both arms stretched wide toward the crowd",
    path: "turns toward the stands and opens both arms in a clear victory pose",
    framing: FULL_BODY, camera: "medium-wide tracking camera that keeps the full celebration in frame",
    props: "football kit stays visible", sfx: "crowd roar",
  }),
  action({
    id: "slide", nl: "Knieslide", en: "Knee slide", reliability: "supported",
    startPose: "running a few steps on the grass toward the camera-side",
    endPose: "kneeling after a controlled knee slide, arms rising",
    path: "drops onto the knees and slides forward on the grass, then rises into celebration",
    framing: FULL_BODY, camera: "low tracking camera following the slide",
    props: "boots and kit stay visible", sfx: "grass slide and crowd roar",
  }),
  action({
    id: "jump", nl: "Sprongviering", en: "Jump celebration", reliability: "supported",
    startPose: "standing with knees bent, ready to jump",
    endPose: "landing on both feet with arms up",
    path: "jumps upward in celebration and lands cleanly",
    framing: FULL_BODY, camera: "medium-wide camera with headroom for the jump",
    props: "full kit visible", sfx: "crowd roar",
  }),
  action({
    id: "flip", nl: "Salto", en: "Flip", reliability: "experimental",
    startPose: "standing full body, knees bent, arms ready, facing slightly sideways",
    endPose: "landing on both feet after one backward somersault",
    path: "performs one controlled backward celebration flip and lands on the pitch",
    framing: FULL_BODY, camera: "wide enough camera that the full flip stays inside the frame",
    props: "kit visible throughout the rotation", sfx: "crowd roar",
  }),
  action({
    id: "arabian", nl: "Arabier-salto", en: "Arabian flip", reliability: "experimental",
    startPose: "standing full body on the pitch, knees bent, ready to rotate",
    endPose: "landing on both feet after a backward salto with a half twist",
    path: "performs an arabian: a backward salto with a half twist, then lands facing the crowd",
    framing: FULL_BODY, camera: "wide action camera with headroom; do not crop the rotating body",
    props: "kit and boots stay visible through the twist", sfx: "crowd roar",
  }),
  action({
    id: "dance", nl: "Dansviering", en: "Dance celebration", reliability: "supported",
    startPose: "standing on the pitch, weight on one foot",
    endPose: "finishing a short victory dance facing the crowd",
    path: "performs a short rhythmic victory dance with clear footwork",
    framing: FULL_BODY, camera: "medium-wide camera that keeps the footwork visible",
    props: "kit visible", sfx: "crowd roar",
  }),
];

const SKATE_ACTIONS: PresetActionSpec[] = [
  action({
    id: "ride", nl: "Rijden", en: "Ride", reliability: "supported",
    startPose: "standing on a skateboard, both feet on the deck",
    endPose: "rolling forward still balanced on the board",
    path: "pushes and rides forward in a straight urban line",
    framing: FULL_BODY, camera: "low tracking camera beside the board",
    props: "skateboard fully visible under both feet", sfx: "wheels on pavement",
  }),
  action({
    id: "ollie", nl: "Ollie", en: "Ollie", reliability: "supported",
    startPose: "riding, knees bent, ready to pop the tail",
    endPose: "landing back on the board and rolling away",
    path: "pops an ollie, board rises with the rider, then lands on the deck",
    framing: FULL_BODY, camera: "low side camera with room above the board",
    props: "skateboard stays attached and visible", sfx: "tail pop and landing",
  }),
  action({
    id: "jump", nl: "Sprong", en: "Jump", reliability: "supported",
    startPose: "riding toward a small rise",
    endPose: "landing and rolling away",
    path: "jumps with the skateboard and lands on the wheels",
    framing: FULL_BODY, camera: "side tracking camera",
    props: "board visible", sfx: "wheels and landing",
  }),
  action({
    id: "turn", nl: "Draai", en: "Turn", reliability: "supported",
    startPose: "riding forward",
    endPose: "continuing after a clear carve",
    path: "carves a visible turn while staying on the board",
    framing: FULL_BODY, camera: "tracking camera following the carve",
    props: "board visible", sfx: "wheels carving",
  }),
  action({
    id: "land", nl: "Landing", en: "Landing", reliability: "supported",
    startPose: "in the air above the board after a small hop",
    endPose: "both feet on the deck, rolling out",
    path: "lands cleanly on the skateboard and rides away",
    framing: FULL_BODY, camera: "low camera on the landing",
    props: "board visible", sfx: "landing",
  }),
];

const SNOW_ACTIONS: PresetActionSpec[] = [
  action({
    id: "descent", nl: "Filmische afdaling", en: "Cinematic descent", reliability: "supported",
    startPose: "standing on a snowboard, facing downhill",
    endPose: "continuing down the slope in balance",
    path: "rides a cinematic snowboard descent through snow",
    framing: FULL_BODY, camera: "tracking follow camera",
    props: "snowboard visible under both feet", sfx: "wind and snow",
  }),
  action({
    id: "air", nl: "Straight air", en: "Straight air", reliability: "supported",
    startPose: "riding toward a small kicker",
    endPose: "landing on the board in the snow",
    path: "takes a straight air off the kicker and lands",
    framing: FULL_BODY, camera: "side camera with headroom for the jump",
    props: "snowboard visible", sfx: "takeoff and landing in snow",
  }),
  action({
    id: "oneeighty", nl: "180", en: "180", reliability: "experimental",
    startPose: "riding toward a jump",
    endPose: "landing after a half rotation",
    path: "jumps and rotates 180 degrees, then lands on the snowboard",
    framing: FULL_BODY, camera: "wide camera that keeps the rotation in frame",
    props: "snowboard visible", sfx: "wind and landing",
  }),
  action({
    id: "threesixty", nl: "360", en: "360", reliability: "experimental",
    startPose: "riding toward a jump",
    endPose: "landing after a full rotation",
    path: "jumps and rotates 360 degrees, then lands on the snowboard",
    framing: FULL_BODY, camera: "wide camera with room for the full spin",
    props: "snowboard visible", sfx: "wind and landing",
  }),
  action({
    id: "grab", nl: "Grab", en: "Grab", reliability: "experimental",
    startPose: "approaching a jump",
    endPose: "landing after reaching for the board",
    path: "jumps and grabs the snowboard in the air, then lands",
    framing: FULL_BODY, camera: "side camera",
    props: "hand reaches the visible snowboard", sfx: "wind and landing",
  }),
];

const BASKETBALL_ACTIONS: PresetActionSpec[] = [
  action({
    id: "celebrate", nl: "Overwinningsviering", en: "Victory celebration", reliability: "supported",
    startPose: "standing on the court after the score",
    endPose: "celebrating toward the crowd",
    path: "celebrates the basketball score with energetic body language",
    framing: FULL_BODY, camera: "low sports camera",
    props: "jersey visible", sfx: "arena crowd",
  }),
  action({
    id: "jumpshot", nl: "Sprongshot", en: "Jump shot", reliability: "supported",
    startPose: "holding the ball, knees bent",
    endPose: "landing after the shot",
    path: "rises into a jump shot and releases the ball",
    framing: FULL_BODY, camera: "side camera with headroom",
    props: "basketball visible in the hands", sfx: "sneaker squeak",
  }),
  action({
    id: "dunk", nl: "Dunkviering", en: "Dunk celebration", reliability: "experimental",
    startPose: "gathering with the ball near the basket",
    endPose: "landing after the dunk attempt and celebrating",
    path: "attacks the rim for a dunk motion, then celebrates the score",
    framing: FULL_BODY, camera: "low camera looking toward the rim",
    props: "ball and rim stay readable", sfx: "rim and crowd",
  }),
];

const DANCE_ACTIONS: PresetActionSpec[] = [
  action({
    id: "moonwalk", nl: "Moonwalk", en: "Moonwalk", reliability: "supported",
    startPose: "standing full body, one foot forward",
    endPose: "finishing the backward glide",
    path: "performs a smooth moonwalk with visible sliding footwork",
    framing: FULL_BODY, camera: "full-body stage camera",
    props: "dance shoes visible", sfx: "stage room",
  }),
  action({
    id: "shuffle", nl: "Shuffle", en: "Shuffle", reliability: "supported",
    startPose: "standing, knees loose",
    endPose: "finishing a short shuffle phrase",
    path: "performs running-man shuffle footwork",
    framing: FULL_BODY, camera: "full-body camera that keeps the feet visible",
    props: "shoes visible", sfx: "room tone",
  }),
  action({
    id: "break", nl: "Breakdance", en: "Breakdance", reliability: "experimental",
    startPose: "standing, then dropping toward the floor",
    endPose: "rising back to standing",
    path: "performs a short breakdance phrase with a floor move and a freeze",
    framing: FULL_BODY, camera: "wide camera with floor space",
    props: "full body and floor contact visible", sfx: "room tone",
  }),
  action({
    id: "caribbean", nl: "Caribische dans", en: "Caribbean dance", reliability: "supported",
    startPose: "standing in rhythm",
    endPose: "finishing a short Caribbean dance phrase",
    path: "dances with Caribbean hip and shoulder rhythm",
    framing: FULL_BODY, camera: "full-body camera",
    props: "outfit visible", sfx: "room tone",
  }),
];

const GENERIC_ACTIONS: Record<string, PresetActionSpec[]> = {
  stadium_entrance: [
    action({ id: "walk", nl: "Het veld op lopen", en: "Walk onto the pitch", reliability: "supported", startPose: "standing in the tunnel", endPose: "walking onto the pitch", path: "walks from the tunnel into the stadium", framing: FULL_BODY, camera: "tracking follow", props: "kit visible", sfx: "crowd" }),
    action({ id: "wave", nl: "Zwaaien naar het publiek", en: "Wave to the crowd", reliability: "supported", startPose: "walking onto the pitch", endPose: "waving to the stands", path: "enters and waves to the crowd", framing: FULL_BODY, camera: "broadcast camera", props: "kit visible", sfx: "crowd" }),
  ],
  penalty_kick: [
    action({ id: "runup", nl: "Aanloop en schot", en: "Run-up and shot", reliability: "supported", startPose: "standing behind the penalty spot", endPose: "follow-through after the kick", path: "takes a short run-up and strikes the ball", framing: FULL_BODY, camera: "side sports camera", props: "ball visible", sfx: "kick and crowd" }),
  ],
  goalkeeper_save: [
    action({ id: "dive", nl: "Duikende redding", en: "Diving save", reliability: "supported", startPose: "set in the goal, knees bent", endPose: "landing after the dive", path: "dives sideways to make a save", framing: FULL_BODY, camera: "behind-goal camera", props: "gloves visible", sfx: "crowd" }),
  ],
  cycling_finish: [
    action({ id: "arms", nl: "Armen omhoog", en: "Arms raised", reliability: "supported", startPose: "riding toward the finish", endPose: "arms raised after the line", path: "crosses the finish and raises both arms", framing: FULL_BODY, camera: "side tracking", props: "bicycle visible", sfx: "crowd" }),
  ],
  superhero_landing: [
    action({ id: "land", nl: "Heldenlanding", en: "Hero landing", reliability: "supported", startPose: "descending toward the ground", endPose: "kneeling hero pose", path: "lands in a heroic crouch and rises", framing: FULL_BODY, camera: "low cinematic camera", props: "full costume visible", sfx: "impact" }),
  ],
  hero_entrance: [
    action({ id: "enter", nl: "Heldhaftige entree", en: "Heroic entrance", reliability: "supported", startPose: "standing ready", endPose: "heroic pose", path: "walks in and hits a heroic pose", framing: FULL_BODY, camera: "slow push-in", props: "full body visible", sfx: "ambience" }),
  ],
  city_sprint: [
    action({ id: "sprint", nl: "Sprint", en: "Sprint", reliability: "supported", startPose: "starting stance", endPose: "running at speed", path: "sprints through the city", framing: FULL_BODY, camera: "tracking follow", props: "shoes visible", sfx: "footsteps" }),
  ],
  fitness_workout: [
    action({ id: "squat", nl: "Squat", en: "Squat", reliability: "supported", startPose: "standing in the gym", endPose: "standing after the squat", path: "performs a controlled squat", framing: FULL_BODY, camera: "side gym camera", props: "full body visible", sfx: "gym room" }),
    action({ id: "pushup", nl: "Opdrukken", en: "Push-up", reliability: "supported", startPose: "plank position", endPose: "plank after one push-up", path: "performs a controlled push-up", framing: FULL_BODY, camera: "side camera", props: "full body visible", sfx: "gym room" }),
  ],
  boxing_entrance: [
    action({ id: "enter", nl: "Ringentree", en: "Ring entrance", reliability: "supported", startPose: "walking toward the ring", endPose: "standing in the ring", path: "enters the boxing ring", framing: FULL_BODY, camera: "tracking", props: "gloves visible", sfx: "crowd" }),
  ],
  running_challenge: [
    action({ id: "run", nl: "Hardlopen", en: "Run", reliability: "supported", startPose: "starting stance", endPose: "running forward", path: "runs a clear stride", framing: FULL_BODY, camera: "tracking", props: "shoes visible", sfx: "footsteps" }),
  ],
  training_montage: [
    action({ id: "train", nl: "Trainingsbeweging", en: "Training move", reliability: "supported", startPose: "ready stance", endPose: "finishing the exercise", path: "performs one clear training movement", framing: FULL_BODY, camera: "sports camera", props: "full body visible", sfx: "gym" }),
  ],
  mountain_summit: [
    action({ id: "arrive", nl: "Top bereiken", en: "Reach the summit", reliability: "supported", startPose: "climbing the last steps", endPose: "standing on the summit", path: "arrives on the summit and looks out", framing: FULL_BODY, camera: "wide cinematic", props: "full body visible", sfx: "wind" }),
  ],
  mascot_celebration: [
    action({ id: "wave", nl: "Zwaaien", en: "Wave", reliability: "supported", startPose: "standing", endPose: "waving", path: "celebrates and waves", framing: FULL_BODY, camera: "medium-wide", props: "mascot body visible", sfx: "crowd" }),
    action({ id: "jump", nl: "Sprong", en: "Jump", reliability: "supported", startPose: "knees bent", endPose: "landing", path: "jumps in celebration", framing: FULL_BODY, camera: "medium-wide", props: "full mascot visible", sfx: "crowd" }),
  ],
};

const BY_PRESET: Record<string, PresetActionSpec[]> = {
  goal_celebration: FOOTBALL_CELEBRATIONS,
  championship_celebration: FOOTBALL_CELEBRATIONS,
  team_celebration: FOOTBALL_CELEBRATIONS.filter((item) => item.id !== "arabian" && item.id !== "flip"),
  skateboard_trick: SKATE_ACTIONS,
  snowboard_jump: SNOW_ACTIONS,
  basketball_dunk_celebration: BASKETBALL_ACTIONS,
  moonwalk: DANCE_ACTIONS,
  stage_performance: DANCE_ACTIONS,
  dance_challenge: DANCE_ACTIONS,
  concert_moment: DANCE_ACTIONS.filter((item) => item.id !== "break"),
  tiktok_trend: DANCE_ACTIONS.filter((item) => item.id === "shuffle" || item.id === "caribbean" || item.id === "moonwalk"),
  ...GENERIC_ACTIONS,
};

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

export function presetActionPrompt(spec: PresetActionSpec): string {
  return [
    `PRIMARY ACTION: ${spec.path}.`,
    `Start pose: ${spec.startPose}.`,
    `Action path: ${spec.path}.`,
    `End pose: ${spec.endPose}.`,
    `Framing: ${spec.framing}.`,
    `Camera: ${spec.camera}.`,
    `Props: ${spec.props}.`,
    "The selected action leads the whole shot. Do not replace it with a simpler celebration or a different trick.",
    spec.reliability === "experimental"
      ? "Direct this exact action. Do not silently substitute a simpler move."
      : "Perform this action clearly and continuously.",
  ].join(" ");
}

export function presetActionPlatePrompt(spec: PresetActionSpec): string {
  return [
    `Start frame for this action: ${spec.startPose}.`,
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
