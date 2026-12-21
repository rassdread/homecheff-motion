/**
 * Acting direction per spoken line.
 * Picture generation stays separate from later text, mix or subtitle edits.
 */

export type ActingDirection = {
  emotion: string;
  emphasis: string | null;
  pace: "slow" | "relaxed" | "normal";
  pauseBeforeSeconds: number;
  pauseAfterSeconds: number;
  intent: string;
  comicTiming: string;
  spokenText: string;
  subtitleText: string;
};

export function actingForLine(input: {
  speaker: string | null;
  speech: string | null;
  subtitle?: string | null;
}): ActingDirection | null {
  if (!input.speech?.trim() || !input.speaker) return null;
  const speaker = input.speaker.toLocaleLowerCase("nl");
  const speech = input.speech.trim();
  if (speaker === "rasta" && /kerstballen/i.test(speech)) {
    return {
      emotion: "droog, ontspannen",
      emphasis: "kerstballen",
      pace: "relaxed",
      pauseBeforeSeconds: 0.2,
      pauseAfterSeconds: 0.45,
      intent: "kort antwoorden zonder de grap uit te leggen",
      comicTiming: "laat de droge reactie even landen",
      spokenText: speech,
      subtitleText: input.subtitle?.trim() || speech,
    };
  }
  if (speaker === "rasta" && /twintig/i.test(speech)) {
    return {
      emotion: "droog, ontspannen",
      emphasis: "twintig",
      pace: "relaxed",
      pauseBeforeSeconds: 0.15,
      pauseAfterSeconds: 0.35,
      intent: "het aantal gewoon uitspreken, zonder enthousiasme",
      comicTiming: "het woord twintig volledig laten eindigen voordat de drumfill start",
      spokenText: speech,
      subtitleText: input.subtitle?.trim() || speech,
    };
  }
  if (speaker === "sergio") {
    return {
      emotion: "droog, zelfverzekerd, licht geamuseerd, licht Rotterdams",
      emphasis: "ken",
      pace: "relaxed",
      pauseBeforeSeconds: 0.25,
      pauseAfterSeconds: 0.55,
      intent: "hij heeft dit zien aankomen en heeft daarom al een nieuwe zak meegenomen",
      comicTiming: "eerst naar CHEFF kijken, de zak iets omhoog, dan de punchline, daarna korte stilte",
      spokenText: speech,
      subtitleText: input.subtitle?.trim() || speech,
    };
  }
  if (speaker === "designer") {
    const unfinished = /ehhh/i.test(speech);
    return {
      emotion: unfinished ? "ingehouden verbazing" : "ongeloof, ingehouden",
      emphasis: unfinished ? null : "vijf",
      pace: "normal",
      pauseBeforeSeconds: 0.1,
      pauseAfterSeconds: unfinished ? 0.4 : 0.25,
      intent: unfinished ? "de zin bewust niet afmaken" : "de zichtbare telling laten kloppen",
      comicTiming: unfinished ? "korte stilte, daarna de kerstbel" : "de telling laten landen",
      spokenText: speech,
      subtitleText: input.subtitle?.trim() || speech,
    };
  }
  if (speaker === "emma") {
    return {
      emotion: "professioneel, warm, uitnodigend",
      emphasis: "HomeCheff",
      pace: "normal",
      pauseBeforeSeconds: 0.1,
      pauseAfterSeconds: 0.2,
      intent: "commerciële voice-over buiten beeld",
      comicTiming: "pas starten nadat CHEFF naar de nieuwe zak heeft gekeken",
      spokenText: speech,
      subtitleText: input.subtitle?.trim() || speech,
    };
  }
  return {
    emotion: "natuurlijk",
    emphasis: null,
    pace: "normal",
    pauseBeforeSeconds: 0.1,
    pauseAfterSeconds: 0.2,
    intent: "de bedoeling van de scène steunen",
    comicTiming: "geen overdreven nadruk",
    spokenText: speech,
    subtitleText: input.subtitle?.trim() || speech,
  };
}

export function actingPrompt(direction: ActingDirection | null): string {
  if (!direction) return "No spoken dialogue in this shot. Mouths stay closed except natural chewing when the character is eating.";
  return [
    `Acting: ${direction.emotion}.`,
    direction.emphasis ? `Subtle emphasis on ${direction.emphasis}.` : "",
    `Pace ${direction.pace}. Intent: ${direction.intent}.`,
    `Comic timing: ${direction.comicTiming}.`,
    "No advertising voice, no exaggerated enthusiasm, no questioning lift, no over-articulation.",
  ].filter(Boolean).join(" ");
}

export function intonationSupportsIntent(input: {
  speech: string | null;
  acting: ActingDirection | null;
  heardEmphasis?: string | null;
  heardQuestioning?: boolean;
}): "pass" | "fail" | "needs_human" {
  if (!input.speech || !input.acting) return "pass";
  if (input.heardQuestioning) return "fail";
  if (input.acting.emphasis && input.heardEmphasis && input.heardEmphasis.toLocaleLowerCase("nl") !== input.acting.emphasis.toLocaleLowerCase("nl")) {
    return "fail";
  }
  return "needs_human";
}
