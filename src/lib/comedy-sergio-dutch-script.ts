/**
 * One Dutch training script for Sergio's first comedy clone.
 * The spoken punchline stays out of this text.
 * A later Surinamese profile can reuse the same text. This file does not record it.
 */

export const SERGIO_DUTCH_PROFILE_ID = "sergio-nl";
export const SERGIO_LATER_PROFILE_ID = "sergio-sr";

export const FORBIDDEN_TRAINING_LINE = "Ik maak die regels niet, man.";

/** Official Instant Voice Clone band: about 1–2 minutes, and not past 3. */
export const TRAINING_TARGET_SECONDS = 120;
export const TRAINING_MIN_SECONDS = 60;
export const TRAINING_MAX_SECONDS = 180;

const PHONETIC_GROUPS: Array<{ id: string; pattern: RegExp }> = [
  { id: "aa", pattern: /tomaten/i },
  { id: "a", pattern: /\bpan\b/i },
  { id: "ee", pattern: /\btwee\b/i },
  { id: "e", pattern: /\beven\b/i },
  { id: "ie", pattern: /\bdrie\b/i },
  { id: "i", pattern: /\bsnijd/i },
  { id: "oo", pattern: /\bbrood\b/i },
  { id: "o", pattern: /\bopen\b/i },
  { id: "uu", pattern: /\bbuurt\b/i },
  { id: "u", pattern: /\bsnuf\b/i },
  { id: "eu", pattern: /\bdeur\b/i },
  { id: "ui", pattern: /\bui\b/i },
  { id: "ou", pattern: /\bzout\b/i },
  { id: "au", pattern: /\bsaus\b/i },
  { id: "ij", pattern: /\btijd\b/i },
  { id: "oe", pattern: /\bdoen\b/i },
  { id: "sch", pattern: /schutting/i },
  { id: "ng", pattern: /hangen/i },
  { id: "kn", pattern: /knoflook/i },
  { id: "spr", pattern: /spruiten/i },
  { id: "str", pattern: /\bstraat\b/i },
  { id: "question", pattern: /\?/ },
  { id: "number", pattern: /\d/ },
];

export const SERGIO_DUTCH_TRAINING_SCRIPT = `Goedemorgen. Ik ben Sergio, en ik praat zoals ik thuis in Rotterdam praat.

Vandaag loop ik even de tuin in. De tomaten hangen zwaar, de paprika's worden rood, en achter de schutting hoor ik de buurt. Een merel. Een fiets. Iemand die de deur dichttrekt.

HomeCheff begon niet in een kantoor. Het begon aan de keukentafel. Ik wilde dat mensen uit de buurt hun eten, hun spullen en hun tijd met elkaar konden delen. Gewoon, zonder poespas.

Kun je dat ruiken? Verse basilicum, een beetje citroen, en brood dat net uit de oven komt. Echt waar.

Ik leg het rustig uit. Eerst was je de tomaten. Dan snijd je ze in vieren. Twee eetlepels olie, een snuf zout, een lepel saus, en acht minuten in de pan. Niet twintig. Acht.

En dan, als het bijna misgaat: de ui rolt van het bord, de lepel valt, en iedereen lacht. Ook ik.

Hoe laat is het? Kwart over drie. De tafel is voor vijf mensen. We zijn met z'n drieën begonnen en nu kookt de hele straat mee.

Wacht even. Zie je dat? Die courgette is in één nacht dubbel zo lang geworden. Dat had ik niet verwacht.

Ik praat soms snel, als ik enthousiast ben over een nieuwe lading munt. En daarna weer langzaam, als ik uitleg waarom een gerecht beter wordt als je het de tijd geeft.

7, 12, 15 en 22. Een euro 1,20 voor de kruiden. 49 cent voor het zout.

De schuur staat open. De knoflook ligt in de schaal. Het brood is gesneden. De spruiten zijn gewassen. Klaar?

Dan ga ik weer naar binnen. De buurt blijft. De tuin blijft. En morgen doen we het gewoon nog een keer.`;

export function trainingScriptContainsPunchline(text: string): boolean {
  return text.toLocaleLowerCase("nl").includes("ik maak die regels niet");
}

export function trainingScriptWordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Conversational Dutch, about 140 words per minute. A guide, not a recording. */
export function estimateTrainingSeconds(text: string, wordsPerMinute = 140): number {
  const words = trainingScriptWordCount(text);
  if (wordsPerMinute <= 0) return 0;
  return Math.round((words / wordsPerMinute) * 60);
}

export function missingPhoneticCoverage(text: string): string[] {
  return PHONETIC_GROUPS.filter((group) => !group.pattern.test(text)).map((group) => group.id);
}
