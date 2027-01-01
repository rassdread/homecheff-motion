/**
 * Customer direction, spoken lines and a Vidu dry-run.
 * The dry-run uses the proven CHEFF request shape and is never sent.
 */

import { CHEFF_VIDU_TEST_REQUEST } from "@/lib/comedy-cinematic-budget";
import { BODY_BUILD_LOCK } from "@/lib/motion-identity-lock";
import { actingPromptFor } from "@/lib/studio-2-acting-profile";
import type { CustomerIntent } from "@/lib/studio-2-customer-intent";
import { HOMECHEFF_BRAND, planBrandClose } from "@/lib/studio-2-end-card";
import { presentationMotionPrompt, type PresenterKind, type SceneIntent } from "@/lib/studio-2-facial-motion-qc";

export type SpokenLine = {
  speaker: string;
  text: string;
};

export type DirectionShot = {
  productImageId?: string;
  id: string;
  title: string;
  seconds: number;
  camera: string;
  gaze: string;
  speech: string | null;
  lipsync: "none" | "one-face" | "offscreen";
  reuse: boolean;
};

export type ViduSpeechDryRun = {
  sent: false;
  motion: {
    endpoint: "POST /ent/v2/img2video";
    model: "viduq3-turbo";
    duration: 5;
    resolution: "1080p";
    audio: false;
    offPeak: false;
    images: string[];
    prompt: string;
  };
  lipsync: {
    endpoint: "POST /ent/v2/lip-sync";
    video_url: "motion-output";
    audio_url: string | null;
    ref_photo_url: string;
    faces: 1;
  };
  fallbackModel: null;
};

export function spokenLinesFrom(text: string): SpokenLine[] {
  const lines: SpokenLine[] = [];
  const pattern = /([A-Za-zÀ-ÿ][\p{L}'’.-]{1,40})\s*(?::|zegt|says)\s*[“"]([^”"]+)[”"]/gu;
  for (const match of text.matchAll(pattern)) {
    const speaker = match[1]?.trim();
    const line = match[2]?.trim();
    if (speaker && line) lines.push({ speaker, text: line });
  }
  return lines;
}

export function dialogueShots(intent: CustomerIntent, lines: SpokenLine[]): DirectionShot[] {
  if (!intent.parts.includes("dialogue") && lines.length < 2 && !intent.parts.includes("speak") && !intent.parts.includes("reveal")) {
    return [];
  }
  const shots: DirectionShot[] = [];
  if (intent.parts.includes("dance")) {
    shots.push({
      id: "dance-open",
      title: say(intent, "Dansopening", "Dance opening"),
      seconds: 5,
      camera: "wide",
      gaze: say(intent, "Ritmische passen, zijwaarts, met knieën, schouders en armen. Lopen telt niet.", "Rhythmic steps, sideways, with knees, shoulders and arms. Walking does not count."),
      speech: null,
      lipsync: "none",
      reuse: false,
    });
  }
  shots.push({
      id: "wide",
      title: say(intent, "Gezamenlijk overzicht", "Shared wide shot"),
      seconds: 3,
      camera: "wide",
      gaze: say(intent, "De personages kijken naar elkaar, nog niemand spreekt.", "The characters look at each other. Nobody speaks yet."),
      speech: null,
      lipsync: "none",
      reuse: false,
  });
  if (intent.parts.includes("stay_together")) {
    shots.push({
      id: "together",
      title: say(intent, "Samen in beeld", "Together in the frame"),
      seconds: 5,
      camera: "wide",
      gaze: say(intent, "Beide personages blijven zichtbaar. Dit is nog een proef.", "Both characters stay visible. This is still a trial."),
      speech: lines[0]?.text ?? null,
      lipsync: "none",
      reuse: false,
    });
    return shots;
  }
  const speakers = lines.length > 0
    ? lines
    : intent.parts.includes("dialogue")
      ? [
          { speaker: say(intent, "Eerste personage", "First character"), text: "" },
          { speaker: say(intent, "Tweede personage", "Second character"), text: "" },
        ]
      : [{ speaker: say(intent, "De klant", "You"), text: "" }];
  speakers.forEach((line, index) => {
    if (intent.parts.includes("reveal") && index === 0) {
      shots.push({
        id: `back-${index + 1}`,
        title: say(intent, "Stem begint op de rug", "Voice starts from behind"),
        seconds: 2,
        camera: "wide",
        gaze: say(intent, "Het gezicht is nog niet zichtbaar.", "The face is not visible yet."),
        speech: line.text || null,
        lipsync: "offscreen",
        reuse: false,
      });
    }
    shots.push({
      id: `close-${index + 1}`,
      title: `${say(intent, "Close-up", "Close-up")} ${line.speaker}`,
      seconds: 3,
      camera: "close_up",
      gaze: index % 2 === 0
        ? say(intent, "Kijkt naar het andere personage, links van de camera.", "Looks at the other character, camera left.")
        : say(intent, "Kijkt terug, rechts van de camera.", "Looks back, camera right."),
      speech: line.text || null,
      lipsync: "one-face",
      reuse: false,
    });
    if (index < speakers.length - 1) {
      shots.push({
        id: `reaction-${index + 1}`,
        title: say(intent, "Reactie", "Reaction"),
        seconds: 2,
        camera: "close_up",
        gaze: say(intent, "De luisteraar kijkt naar de spreker. De mond blijft dicht.", "The listener looks at the speaker. The mouth stays closed."),
        speech: null,
        lipsync: "none",
        reuse: false,
      });
    }
  });
  if (intent.parts.includes("entrance")) {
    shots.push({
      id: "enter",
      title: say(intent, "Binnenkomst", "Entrance"),
      seconds: 3,
      camera: "wide",
      gaze: say(intent, "De derde persoon komt binnen en reageert. Een gesproken mond krijgt daarna een close-up.", "The third person enters and reacts. A speaking mouth then gets a close-up."),
      speech: null,
      lipsync: "none",
      reuse: false,
    });
  }
  if (intent.parts.includes("group_end") || lines.length >= 2 || intent.parts.includes("dialogue")) {
    shots.push({
      id: "group",
      title: intent.parts.includes("dance") ? say(intent, "Gezamenlijke dans", "Dance together") : say(intent, "Gezamenlijke afsluiting", "Group ending"),
      seconds: intent.parts.includes("dance") ? 5 : 2,
      camera: "wide",
      gaze: intent.parts.includes("dance")
        ? say(intent, "Ieder een eigen ritme, samen op de maat. Niemand spreekt.", "Each person has a rhythm, together on the beat. Nobody speaks.")
        : say(intent, "Iedereen in één beeld. Niemand spreekt.", "Everyone in one frame. Nobody speaks."),
      speech: null,
      lipsync: "none",
      reuse: false,
    });
  }
  for (const beat of supportingVisuals(lines.map((line) => line.text))) {
    if (beat.hold) continue;
    shots.push({
      id: `insert-${beat.subject}`,
      title: say(intent, `Tussenshot ${beat.subject}`, `Insert of ${beat.subject}`),
      seconds: 2,
      camera: "close_up",
      gaze: say(intent, "Het genoemde ding komt in beeld terwijl de stem doorloopt.", "The named thing appears while the voice continues."),
      speech: beat.line,
      lipsync: "none",
      reuse: false,
    });
  }
  return shots;
}

export function say(intent: CustomerIntent, nl: string, en: string): string {
  return intent.locale === "en" ? en : nl;
}

export function perfumeCommercialShots(intent: CustomerIntent): DirectionShot[] {
  const duration = intent.seconds ?? 8;
  const designer = /\bdesigner\b/i.test(intent.requestText);
  const beats = [
    { id: "perfume-bottle", title: say(intent, "Flacon in strijklicht", "Bottle in grazing light"), camera: "detail_shot",
      gaze: say(intent, "Een smalle lichtbaan onthult het glas, de dop en het echte etiket van dezelfde flacon.", "A narrow sweep of light reveals the glass, cap and true label of the same bottle.") },
    { id: "perfume-presenter", title: designer ? "DESIGNER Realistisch" : say(intent, "Het parfum in gebruik", "The perfume in use"), camera: "close_up",
      gaze: designer
        ? say(intent, "DESIGNER Realistisch toont de flacon met een rustige, natuurlijke beweging.", "DESIGNER Realistisch presents the bottle with a calm, natural gesture.")
        : say(intent, "Een hand draait de flacon langzaam naar het licht; het etiket blijft herkenbaar.", "A hand turns the bottle slowly toward the light; its label stays recognizable.") },
    { id: "perfume-finale", title: say(intent, "Afsluitend productbeeld", "Closing product shot"), camera: "detail_shot",
      gaze: say(intent, "Dezelfde flacon eindigt scherp in beeld. Het licht valt weg rond het product.", "The same bottle ends in sharp focus as the light falls away around it.") },
  ];
  const selected = duration <= 1 ? [beats[1]!] : duration === 2 ? beats.slice(0, 2) : beats;
  return selected.map((beat, index) => ({
    ...beat,
    seconds: Math.floor((duration * (index + 1)) / selected.length) - Math.floor((duration * index) / selected.length),
    speech: null,
    lipsync: "none",
    reuse: false,
  }));
}

function requestedProductCount(text: string): number {
  const match = text.match(/\b(vier|4|three|drie|3|twee|2)\b.{0,48}\bproduct/i) ?? text.match(/\bproduct(?:foto'?s|s)?\b.{0,24}\b(vier|4|drie|3|twee|2)\b/i);
  if (!match) return 0;
  const raw = match[1]!.toLowerCase();
  if (raw === "vier" || raw === "4") return 4;
  if (raw === "drie" || raw === "three" || raw === "3") return 3;
  if (raw === "twee" || raw === "2") return 2;
  return 0;
}

function fourProductCommercial(text: string): boolean {
  return /sneaker/i.test(text) && /burger/i.test(text) && /(parfum|perfume)/i.test(text) && /(vaas|vase|keramiek|ceramic)/i.test(text);
}

export function customerShots(intent: CustomerIntent, lines: SpokenLine[]): DirectionShot[] {
  if (intent.workflow === "edit_video" && intent.keepExistingPicture) return [];
  if (intent.singleScene) {
    const speaks = intent.parts.includes("speak") || intent.parts.includes("dialogue") || intent.parts.includes("voice");
    const camera = intent.creativeFocus === "sport" ? "wide" : intent.creativeFocus === "product" ? "detail_shot" : speaks ? "close_up" : "medium";
    return [{
      id: "continuous-shot",
      title: say(intent, "Eén doorlopend shot", "One continuous shot"),
      seconds: intent.seconds ?? 5,
      camera,
      gaze: intent.creativeFocus === "sport"
        ? say(intent, "Houd de sporter, het speelobject en het verloop van de actie in beeld.", "Keep the athlete, the equipment and the action in frame.")
        : say(intent, "Behoud de compositie en identiteit van de bron terwijl de beweging doorloopt.", "Keep the source framing and identity while the motion plays out."),
      speech: speaks ? lines[0]?.text ?? null : null,
      lipsync: speaks ? "one-face" : "none",
      reuse: false,
    }];
  }
  if (intent.perfumeCommercial && !intent.parts.includes("dialogue") && !intent.parts.includes("speak")) return perfumeCommercialShots(intent);
  const directed = dialogueShots(intent, lines);
  if (directed.length > 0) return directed;
  if (intent.parts.includes("dance")) {
    const shots: DirectionShot[] = [{
      id: "dance-open",
      title: say(intent, "Dansopening", "Dance opening"),
      seconds: 5,
      camera: "wide",
      gaze: say(intent, "Ritmische passen. Lopen telt niet.", "Rhythmic steps. Walking does not count."),
      speech: null,
      lipsync: "none",
      reuse: false,
    }];
    if (intent.parts.includes("group_end")) {
      shots.push({
        id: "group",
        title: say(intent, "Gezamenlijke dans", "Dance together"),
        seconds: 5,
        camera: "wide",
        gaze: say(intent, "Ieder een eigen ritme, samen op de maat. Niemand spreekt.", "Each person has a rhythm, together on the beat. Nobody speaks."),
        speech: null,
        lipsync: "none",
        reuse: true,
      });
    }
    return shots;
  }
  if (intent.workflow !== "new_video") return [];
  if (intent.creativeFocus === "sport" || intent.creativeFocus === "product") {
    const sport = intent.creativeFocus === "sport";
    const beats = sport ? [
      [say(intent, "Aanloop", "Setup"), "wide", say(intent, "Toon de sporter, het speelveld en het startpunt van de actie.", "Establish the athlete, playing area and starting position.")],
      [say(intent, "Sportactie", "Sports action"), "wide", say(intent, "Houd lichaam en speelobject in beeld; laat de actie in dezelfde richting doorlopen.", "Keep the body and equipment in frame; carry the action through in the same direction.")],
      [say(intent, "Uitkomst", "Outcome"), "medium", say(intent, "Volg de natuurlijke afloop van de actie.", "Follow through to the natural outcome of the action.")],
    ] : fourProductCommercial(intent.requestText) ? [
      [say(intent, "Fashion: sneaker", "Fashion: sneaker"), "wide", say(intent, "Dynamische fashioncommercial en productonthulling van de sneaker. Houd vorm, kleur en materiaal.", "Dynamic fashion commercial and product reveal of the sneaker. Keep shape, colour and material.")],
      [say(intent, "Food: burger", "Food: burger"), "close_up", say(intent, "Filmische macro-foodshots van de burger. Verander het product niet.", "Cinematic macro food shots of the burger. Do not change the product.")],
      [say(intent, "Beauty: parfum", "Beauty: perfume"), "detail_shot", say(intent, "Elegante luxepresentatie van het parfum. Houd de flacon herkenbaar.", "Elegant luxury presentation of the perfume. Keep the bottle recognizable.")],
      [say(intent, "Design: vaas", "Design: vase"), "wide", say(intent, "Ambachtelijke productonthulling van de keramieken vaas in een passend atelier.", "Craft product reveal of the ceramic vase in a fitting studio.")],
    ] : requestedProductCount(intent.requestText) >= 4 ? [
      [say(intent, "Product 1", "Product 1"), "wide", say(intent, "Eerste product: onthulling met herkenbare vorm, kleur en materiaal.", "First product: reveal with recognizable shape, colour and material.")],
      [say(intent, "Product 2", "Product 2"), "close_up", say(intent, "Tweede product: eigen detailshots, niet het eerste product.", "Second product: its own detail shots, not the first product.")],
      [say(intent, "Product 3", "Product 3"), "detail_shot", say(intent, "Derde product: eigen presentatie, herkenbaar gehouden.", "Third product: its own presentation, kept recognizable.")],
      [say(intent, "Product 4", "Product 4"), "wide", say(intent, "Vierde product: eigen onthulling en afsluiting.", "Fourth product: its own reveal and close.")],
    ] : [
      [say(intent, "Product in beeld", "Product reveal"), "detail_shot", say(intent, "Maak vorm en materiaal leesbaar.", "Establish readable shape and material.")],
      [say(intent, "Productdetail", "Product detail"), "close_up", say(intent, "Laat hetzelfde product en bestaande details herkenbaar.", "Keep the same product and its existing details recognizable.")],
      [say(intent, "Eindbeeld product", "Product end frame"), "detail_shot", say(intent, "Houd hetzelfde product in het eindbeeld.", "Hold on the same product in the closing frame.")],
    ];
    const duration = intent.seconds ?? 11;
    const count = Math.max(1, Math.min(beats.length, Math.floor(duration)));
    const selected = count === 1 ? [beats[1]!] : count === 2 ? beats.slice(0, 2) : beats;
    return selected.map(([title, camera, gaze], index) => ({
      id: `${sport ? "sport" : "product"}-${index + 1}`,
      title: title!,
      seconds: (Math.round(duration * 100 * (index + 1) / count) - Math.round(duration * 100 * index / count)) / 100,
      camera: camera!,
      gaze: gaze!,
      speech: null,
      lipsync: "none",
      reuse: false,
    }));
  }
  const speaks = intent.parts.includes("voice") || intent.parts.includes("speak");
  return [
    {
      id: "open",
      title: intent.parts.includes("shorter_intro") ? say(intent, "Kortere opening", "Shorter opening") : say(intent, "Opening", "Opening"),
      seconds: intent.parts.includes("shorter_intro") ? 2 : 4,
      camera: "medium",
      gaze: say(intent, "Het onderwerp blijft vrij voor tekst.", "The subject stays open for a line."),
      speech: null,
      lipsync: "none",
      reuse: intent.parts.includes("episode_reuse"),
    },
    {
      id: "main",
      title: speaks ? say(intent, "Eén sprekend gezicht", "One speaking face") : say(intent, "Hoofdscène", "Main scene"),
      seconds: 5,
      camera: "close_up",
      gaze: say(intent, "Naar de camera. Eén mond.", "Toward the camera. One mouth."),
      speech: lines[0]?.text ?? null,
      lipsync: speaks ? "one-face" : "none",
      reuse: false,
    },
    {
      id: "end",
      title: intent.parts.includes("logo") ? say(intent, "Logo en eindkaart", "Logo and end card") : say(intent, "Afsluiting", "Ending"),
      seconds: 2,
      camera: "wide",
      gaze: say(intent, "Tekst komt later op de tijdlijn.", "The line is added later on the timeline."),
      speech: null,
      lipsync: "none",
      reuse: true,
    },
  ];
}

export type CustomerProductionChoice = "single_speaker" | "cinematic_dialogue" | "multi_character_compositing";

export function chooseCustomerProduction(intent: CustomerIntent): { choice: CustomerProductionChoice; experimental: boolean; sentence: string } {
  if (intent.deliverable === "music" || intent.exclusions.includes("speech") || intent.singleScene || intent.creativeFocus === "sport" || intent.creativeFocus === "product") {
    const sentence = intent.deliverable === "music" ? say(intent, "Alleen een audiotrack; geen beeldmontage.", "An audio track only; no picture edit.")
      : intent.singleScene ? say(intent, "Eén doorlopend shot, zonder knippen.", "One continuous shot, without cuts.")
        : intent.creativeFocus === "sport" ? say(intent, "Actieregie met leesbare beweging en een herkenbare afloop.", "Action direction with readable movement and follow-through.")
          : intent.creativeFocus === "product" ? say(intent, "Productregie met herkenbare vorm, materiaal en details.", "Product direction with recognizable shape, material and details.")
            : say(intent, "Beeldregie zonder gesproken tekst.", "Visual direction without speech.");
    if (!intent.perfumeCommercial && !intent.keepExistingPicture && !intent.parts.includes("dialogue")) return { choice: "single_speaker", experimental: false, sentence };
  }
  if (intent.workflow === "edit_video" && intent.keepExistingPicture) {
    return { choice: "single_speaker", experimental: false, sentence: say(intent, "Montage op de bestaande beeldtijdlijn; geen nieuwe beelden of lipsync.", "Editing on the existing picture timeline; no new picture or lip sync.") };
  }
  if (intent.perfumeCommercial && !intent.parts.includes("dialogue") && !intent.parts.includes("speak")) {
    return { choice: "single_speaker", experimental: false, sentence: say(intent, "Een stille productregie: details van dezelfde flacon en rustige camerabeweging.", "Product-led direction: details of the same bottle and restrained camera movement, without on-camera speech.") };
  }
  const several = intent.parts.includes("dialogue") || intent.parts.includes("group_end") || intent.parts.includes("entrance");
  if (intent.parts.includes("stay_together") && several) {
    return {
      choice: "multi_character_compositing",
      experimental: true,
      sentence: say(intent, "Je wilt ze samen in beeld. Die samenvoeging is nog een proef, dus er staan ook losse shots klaar. Er wordt niets besteld.", "You want them together in the frame. Putting them together is still a trial, so separate shots stay ready too. Nothing is ordered."),
    };
  }
  if (several) {
    return {
      choice: "cinematic_dialogue",
      experimental: false,
      sentence: say(intent, "De regie wisselt tussen een gezamenlijk beeld, een close-up van wie spreekt, en een reactie. Eén mond per keer.", "Direction alternates a shared view, a close-up of whoever is speaking, and a reaction. One mouth at a time."),
    };
  }
  return {
    choice: "single_speaker",
    experimental: false,
    sentence: say(intent, "Er is één sprekend gezicht.", "There is one speaking face."),
  };
}

export function locationContinuityPrompt(): string {
  return "Use the supplied location photograph as the only place. Keep its layout, boundaries, plants, ground, sky, time of day, sun, shadows, color and brightness. Identity photographs lock the person and clothes, not the background. Stay on one side of the line between the speakers. A close-up may soften the background, but the place stays recognizable. Feet stay on the ground. No studio background and no floating cutout.";
}

export function prepareProvenViduSpeech(input: { imageRef: string; audioRef: string | null; prompt: string; locationRef?: string | null; presenterKind?: PresenterKind; sceneIntent?: SceneIntent; spokenText?: string | null }): ViduSpeechDryRun {
  const locationRef = input.locationRef?.trim() || null;
  const presentation = input.presenterKind && input.sceneIntent
    ? presentationMotionPrompt({ kind: input.presenterKind, intent: input.sceneIntent, spokenText: input.spokenText ?? input.prompt })
    : "";
  const prompt = [input.prompt.trim(), actingPromptFor(input.prompt), presentation, BODY_BUILD_LOCK, locationRef ? locationContinuityPrompt() : ""]
    .filter(Boolean)
    .join(" ");
  return {
    sent: false,
    motion: {
      endpoint: "POST /ent/v2/img2video",
      model: CHEFF_VIDU_TEST_REQUEST.model,
      duration: CHEFF_VIDU_TEST_REQUEST.duration,
      resolution: CHEFF_VIDU_TEST_REQUEST.resolution,
      audio: false,
      offPeak: false,
      images: [input.imageRef],
      prompt,
    },
    lipsync: {
      endpoint: "POST /ent/v2/lip-sync",
      video_url: "motion-output",
      audio_url: input.audioRef,
      ref_photo_url: input.imageRef,
      faces: 1,
    },
    fallbackModel: null,
  };
}

const SHOWN_THINGS = ["tomat", "paprika", "peper", "gerecht", "kapsel", "product", "bloem", "plant", "mand", "taart", "brood", "fles"] as const;

export type SupportBeat = {
  line: string;
  subject: string;
  hold: boolean;
  automatic: false;
  note: string;
};

/** Propose a cutaway for a named thing. A rejection line waits for the line that replaces it. */
export function supportingVisuals(lines: string[]): SupportBeat[] {
  const beats: SupportBeat[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    const lower = line.toLocaleLowerCase("nl");
    const rejection = /\bniet\b/.test(lower) && !/\b(wél|wel|mogen)\b/.test(lower);
    for (const subject of SHOWN_THINGS) {
      if (!lower.includes(subject) || seen.has(`${subject}:${rejection}`)) continue;
      seen.add(`${subject}:${rejection}`);
      beats.push({
        line,
        subject,
        hold: rejection,
        automatic: false,
        note: rejection
          ? "Deze zin wijst het onderwerp af. Toon het pas wanneer een latere zin het aanbiedt."
          : "Toon het genoemde ding in dezelfde omgeving, terwijl de stem doorloopt. Een mens beoordeelt of een grap daardoor te vroeg zichtbaar wordt.",
      });
    }
  }
  return beats;
}

export type DirectionCheck = {
  id: "requested-action" | "visible-speech" | "spoken-thing" | "music-pause" | "dance-energy" | "lipsync-articulation" | "lipsync-source" | "speech-without-mouth" | "dialogue-level" | "acting-profile" | "plate-before-motion" | "brand-close";
  automatic: boolean;
  passed: boolean | null;
  note: string;
};

/** A completed provider job is not approval. The mouth has to open and close. */
export function lipsyncArticulationPasses(input: { providerCompleted: boolean; mouthChanged: boolean }): boolean {
  return input.mouthChanged;
}

/** Audible speech with the face in frame needs a lipsync. An off-screen mouth may keep the voice. */
export function speechWithoutMouthMovement(shot: { speech: string | null; lipsync: DirectionShot["lipsync"]; camera: string }): boolean {
  if (!shot.speech) return false;
  if (shot.lipsync === "offscreen" || shot.camera === "offscreen") return false;
  return shot.lipsync !== "one-face";
}

export type LipsyncSource = {
  /** Face height in the frame, in pixels. 568 is the successful studio reference, not a universal minimum. */
  faceHeightPx: number;
  /** 0 is frontal. 1 is a full profile. */
  headTurn: number;
  mouthCornersVisible: boolean;
  /** 0 is a locked pose. Above 0.65 the head or body moves too much for a readable mouth. */
  motionIntensity: number;
  lowerFaceVisible: boolean;
};

/** Blocks a lipsync order when the silent clip cannot show a readable mouth. */
export function lipsyncSourceSuitable(source: LipsyncSource): { passed: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!(source.faceHeightPx >= 400)) reasons.push("gezicht te klein");
  if (source.headTurn > 0.35) reasons.push("hoofddraaiing te sterk");
  if (!source.mouthCornersVisible) reasons.push("mondhoeken niet allebei zichtbaar");
  if (source.motionIntensity > 0.65) reasons.push("beweging te heftig");
  if (!source.lowerFaceVisible) reasons.push("ondergezicht niet vrij");
  return { passed: reasons.length === 0, reasons };
}

/**
 * Compares the silent motion with the lipsync in the same mouth window.
 * A difference no larger than the stable region (hat, wall) is compression or head movement, not speech.
 */
export function lipsyncMouthMoved(input: { mouthDifference: number; stableDifference: number }): boolean {
  if (!(input.mouthDifference >= 0) || !(input.stableDifference >= 0)) return false;
  return input.mouthDifference > input.stableDifference * 3 && input.mouthDifference - input.stableDifference >= 4;
}

export type FramingBox = { x: number; y: number; width: number; height: number };

/** A presented product has to stay whole, with the hands, above the subtitle. */
export function productPresentationFraming(input: {
  frameWidth: number;
  frameHeight: number;
  product: FramingBox;
  hands: FramingBox;
  safeBottomRatio?: number;
  safeEdgeRatio?: number;
}): { passed: boolean; reasons: string[] } {
  const edge = input.safeEdgeRatio ?? 0.04;
  const bottom = input.safeBottomRatio ?? 0.16;
  const reasons: string[] = [];
  for (const box of [input.product, input.hands]) {
    if (box.x <= input.frameWidth * edge) reasons.push("links afgesneden");
    if (box.y <= input.frameHeight * edge) reasons.push("boven afgesneden");
    if (box.x + box.width >= input.frameWidth * (1 - edge)) reasons.push("rechts afgesneden");
    if (box.y + box.height >= input.frameHeight * (1 - bottom)) reasons.push("te laag voor de ondertiteling");
  }
  return { passed: reasons.length === 0, reasons: [...new Set(reasons)] };
}

/** What the words ask for. Whether the finished picture actually does it stays a human check. */
export function performanceClause(text: string): string {
  const lower = text.toLocaleLowerCase("nl");
  const bits: string[] = [];
  if (/\b(dans\w*|dance\w*)\b/.test(lower)) {
    bits.push("Rhythmic dance steps, side steps, weight shifts, springy knees, loose shoulders and moving arms. Walking, strolling or nodding is not a dance. A person asked to stay almost still, only nod, or keep a quiet authority does not take the full dance.");
  }
  if (/\b(samen|together|iedereen|everyone)\b/.test(lower) && /\b(dans\w*|dance\w*)\b/.test(lower)) {
    bits.push("Each person keeps an individual rhythm and they dance together. Bodies, hands and feet stay separate.");
  }
  if (/\b(kook|koken|cook|bakken)\b/.test(lower)) bits.push("Show the cooking: hands, tools and the food.");
  if (/\b(schilder|paint)\b/.test(lower)) bits.push("Show the painting action and the brush meeting the surface.");
  if (/\b(knip|cut hair|kapsel)\b/.test(lower)) bits.push("Show the cutting and the hair.");
  if (/\b(sport|spring|jump|rijd|drive)\b/.test(lower)) bits.push("Show the requested action with the whole body, not a still pose.");
  if (/\b(enthousiast|energiek|harder dans|op de maat)\b/.test(lower)) bits.push("Raise the energy. Move on the musical beat.");
  return bits.join(" ");
}

export function directionChecks(text: string, shots: DirectionShot[]): DirectionCheck[] {
  const lower = text.toLocaleLowerCase("nl");
  const checks: DirectionCheck[] = [];
  const brandClose = planBrandClose(text, HOMECHEFF_BRAND, {
    frameWidth: 1080,
    frameHeight: 1620,
  });
  if (brandClose) {
    checks.push({
      id: "brand-close",
      automatic: true,
      passed: brandClose.passed && !brandClose.fullDarkPlate,
      note: brandClose.keepSubjects
        ? "Logo, slogan, categorieën en website komen op het laatste beeld. Gezichten blijven vrij en de plaat dekt het beeld niet af."
        : "De eindkaart staat op een effen achtergrond. De tekstlagen blijven bewerkbaar.",
    });
  }
  if (/\b(dans\w*|dance\w*|kook\w*|cook\w*|schilder\w*|paint\w*|knip\w*|sport\w*|spring\w*|jump\w*|rijd\w*|drive\w*)\b/.test(lower)) {
    checks.push({
      id: "requested-action",
      automatic: false,
      passed: null,
      note: "Het gevraagde werkwoord staat in de opdracht. Of het beeld het echt doet, beoordeelt een mens. Een voltooide providerstatus is geen goedkeuring.",
    });
  }
  const speaking = shots.filter((shot) => shot.lipsync === "one-face");
  const unspoken = shots.filter((shot) => speechWithoutMouthMovement(shot));
  if (unspoken.length > 0) {
    checks.push({
      id: "speech-without-mouth",
      automatic: true,
      passed: false,
      note: "Er is hoorbare spraak terwijl het gezicht in beeld is en er geen lip-sync op staat. De mond moet bewegen, of buiten beeld zijn.",
    });
  }
  if (speaking.length > 0) {
    const readable = speaking.every((shot) => shot.camera === "close_up");
    checks.push({
      id: "visible-speech",
      automatic: true,
      passed: readable,
      note: readable
        ? "Iedere gesproken mond staat op een close-up."
        : "Een gesproken mond staat nog op een totaalshot. Dat is te klein voor lip-sync.",
    });
  }
  if (supportingVisuals(shots.map((shot) => shot.speech ?? "").concat([text])).some((beat) => !beat.hold)) {
    checks.push({
      id: "spoken-thing",
      automatic: false,
      passed: null,
      note: "Een genoemd ding krijgt een tussenshotvoorstel. De timing bij een grap blijft een menselijke keuze.",
    });
  }
  if (/\b(muziek|music)\b/.test(lower) && /\b(stoppen|pauze|grap|joke)\b/.test(lower)) {
    checks.push({
      id: "music-pause",
      automatic: true,
      passed: null,
      note: "De muziek zakt weg of stopt kort op het grapmoment. De stem blijft staan.",
    });
  }
  if (/\b(enthousiast|energiek|op de maat)\b/.test(lower)) {
    checks.push({
      id: "dance-energy",
      automatic: true,
      passed: null,
      note: "Alleen de energie of de maat van de genoemde scène verandert.",
    });
  }
  if (speaking.length > 0) {
    checks.push({
      id: "dialogue-level",
      automatic: true,
      passed: null,
      note: "Een zin die meer dan 6 dB zachter is dan de mediaan wordt uit de bestaande opname versterkt. Daarvoor wordt geen nieuwe stem besteld.",
    });
    checks.push({
      id: "lipsync-source",
      automatic: true,
      passed: null,
      note: "Vóór de bestelling: gezichtsgrootte, hoofddraaiing, beide mondhoeken, bewegingsintensiteit en een vrij ondergezicht. Een te kleine of wegdraaiende mond wordt niet besteld.",
    });
    checks.push({
      id: "lipsync-articulation",
      automatic: false,
      passed: null,
      note: "Een voltooide lip-sync telt pas als de mond opent en sluit, ook op M, B en P. Een geslaagde providerstatus is geen goedkeuring.",
    });
  }
  if (actingPromptFor(text)) {
    checks.push({
      id: "acting-profile",
      automatic: false,
      passed: null,
      note: "De acteeropmerking staat in de providerinstructie. Of het gezicht en de beweging daarbij passen, beoordeelt een mens.",
    });
  }
  if (shots.length > 0) {
    checks.push({
      id: "plate-before-motion",
      automatic: false,
      passed: null,
      note: "Het scènebeeld wordt eerst vergeleken met gezicht, lichaamsbouw, kleding en locatie. Een afwijkende plaat gaat niet door naar beweging of lip-sync.",
    });
  }
  return checks;
}
