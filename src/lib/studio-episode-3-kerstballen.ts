/**
 * Episode 3 customer-facing seed content.
 * This is not production-engine logic.
 */

import {
  CHEFF_CHARACTER_ID,
  DESIGNER_CHARACTER_ID,
  RASTA_CHARACTER_ID,
  SERGIO_CHARACTER_ID,
} from "@/lib/studio-approved-character-voices";
import { selectedMusicFromTikTok, type SelectedMusic } from "@/lib/studio-selected-music";
import { planMusicStoryboard, type MusicStoryboard, type MusicStoryboardScene } from "@/lib/studio-music-storyboard";
import type { CharacterActionBinding } from "@/lib/studio-character-action-binding";
import { episode3EventCues, type EventSfxCue } from "@/lib/studio-event-sfx";

export const EPISODE_3_TITLE = "O DENNENBOOM";
export const EPISODE_3_LEGACY_TITLE = "KERSTBALLEN";
export const EPISODE_3_MUSIC_TITLE = "A Very Reggae Christmas";
export const EPISODE_3_MUSIC_ARTIST = "BCD Studio";
export const EPISODE_3_KNOWN_FRAGMENT_SECONDS = 22;
export const EPISODE_3_BRAND_VOICE = "Emma — Professional Commercial";
export const EPISODE_3_COMMERCIAL_VO =
  "Ook zin in oliebollen? Ontdek wat er bij jou in de buurt te vinden is op HomeCheff.";
export const EPISODE_3_SERGIO_LINE = "Ik weet met wie ik te maken heb…";
export const EPISODE_3_TWENTY_LINE = "Er hingen er twintig…";
export const EPISODE_3_VISUAL_REVISION = "5.5.1-cannabis-tree-sfx";

export const EPISODE_3_CHARACTERS = [
  { id: RASTA_CHARACTER_ID, name: "Rasta" },
  { id: CHEFF_CHARACTER_ID, name: "CHEFF" },
  { id: DESIGNER_CHARACTER_ID, name: "DESIGNER" },
  { id: SERGIO_CHARACTER_ID, name: "Sergio" },
] as const;

export type Episode3Variant = {
  id: string;
  title: string;
  script: string[];
};

export function isEpisode3Title(title: string | null | undefined): boolean {
  return title === EPISODE_3_TITLE || title === EPISODE_3_LEGACY_TITLE;
}

export function episode3FallbackMusic(): SelectedMusic {
  return selectedMusicFromTikTok({
    title: EPISODE_3_MUSIC_TITLE,
    artist: EPISODE_3_MUSIC_ARTIST,
    durationSeconds: EPISODE_3_KNOWN_FRAGMENT_SECONDS,
    clipDurationSeconds: EPISODE_3_KNOWN_FRAGMENT_SECONDS,
    genre: "HOLIDAY_MUSIC",
    countryCode: "NL",
    dateRange: "7DAY",
  });
}

export function episode3Request(): string {
  return "Maak een grappige kerstvideo met mijn personages. DESIGNER komt binnen en ziet de versierde plant die Rasta als kerstboom heeft neergezet. Zij maakt haar zinnen niet af. Rasta reageert droog. DESIGNER telt vijf oliebollen. Rasta zegt dat er twintig hingen. CHEFF is zichtbaar betrapt met poedersuiker en een aangebeten oliebol. Sergio komt apart aan met een nieuwe volle zak. Daarna een commerciële productpresentatie met Emma als voice-over naar HomeCheff. Verticaal voor social media. Geen uitleg van de grap, geen cartoonreacties, geen lachband.";
}

export function episode3ApprovedScript(): string[] {
  return [
    "DESIGNER: Rasta… is dat nou een ehhh…",
    "DESIGNER: Zijn dat nou ehhh…",
    "Rasta: Gisteren wel.",
    "DESIGNER: Maar er hangen er maar vijf!",
    `Rasta: ${EPISODE_3_TWENTY_LINE}`,
    "CHEFF kauwt, merkt dat iedereen kijkt en kijkt betrapt.",
    `Sergio: ${EPISODE_3_SERGIO_LINE}`,
    "CHEFF kijkt geïnteresseerd naar de nieuwe zak.",
    `Emma: ${EPISODE_3_COMMERCIAL_VO}`,
    "Emma blijft off-screen bij de kraam.",
  ];
}

export function episode3Variants(): Episode3Variant[] {
  return [
    {
      id: "o-dennenboom-approved",
      title: "O DENNENBOOM",
      script: episode3ApprovedScript(),
    },
  ];
}

export function episode3SfxCues(): EventSfxCue[] {
  return episode3EventCues();
}

export function episode3Bindings(): Record<string, CharacterActionBinding> {
  return {
    "ep3-plant": {
      speaker: "DESIGNER",
      visible: ["DESIGNER", "Rasta"],
      actor: "DESIGNER",
      holds: { DESIGNER: "paint palette and brush" },
      looksAt: { DESIGNER: "first the decorated plant, then Rasta" },
      enters: ["DESIGNER"],
      reacts: ["DESIGNER"],
      eating: [],
      voiceName: "Lucy",
    },
    "ep3-oliebollen": {
      speaker: "DESIGNER",
      visible: ["DESIGNER"],
      actor: "DESIGNER",
      holds: { DESIGNER: "paint palette and brush" },
      looksAt: { DESIGNER: "the five hanging oliebollen" },
      enters: [],
      reacts: ["DESIGNER"],
      eating: [],
      voiceName: "Lucy",
    },
    "ep3-rasta": {
      speaker: "Rasta",
      visible: ["Rasta"],
      actor: "Rasta",
      holds: {},
      looksAt: { Rasta: "DESIGNER" },
      enters: [],
      reacts: ["Rasta"],
      eating: [],
      voiceName: "Donovan Wilson",
    },
    "ep3-count": {
      speaker: "DESIGNER",
      visible: ["DESIGNER"],
      actor: "DESIGNER",
      holds: { DESIGNER: "paint palette" },
      looksAt: { DESIGNER: "the five hanging oliebollen" },
      enters: [],
      reacts: ["DESIGNER"],
      eating: [],
      voiceName: "Lucy",
    },
    "ep3-rasta-twenty": {
      speaker: "Rasta",
      visible: ["Rasta"],
      actor: "Rasta",
      holds: {},
      looksAt: { Rasta: "CHEFF off-screen to the side" },
      enters: [],
      reacts: ["Rasta"],
      eating: [],
      voiceName: "Donovan Wilson",
    },
    "ep3-cheff": {
      speaker: null,
      visible: ["CHEFF"],
      actor: "CHEFF",
      holds: { CHEFF: "a bitten oliebol" },
      looksAt: { CHEFF: "the others who are watching him" },
      enters: ["CHEFF"],
      reacts: ["CHEFF"],
      eating: ["CHEFF"],
      voiceName: "Victor",
    },
    "ep3-sergio": {
      speaker: "Sergio",
      visible: ["Sergio", "CHEFF"],
      actor: "Sergio",
      holds: { Sergio: "a new full paper bag of oliebollen", CHEFF: "nothing edible in the mouth" },
      looksAt: { Sergio: "CHEFF", CHEFF: "Sergio" },
      enters: ["Sergio"],
      reacts: ["Sergio"],
      eating: [],
      voiceName: "Sergio",
    },
    "ep3-cheff-bag": {
      speaker: null,
      visible: ["CHEFF"],
      actor: "CHEFF",
      holds: {},
      looksAt: { CHEFF: "the new paper bag of oliebollen held up by Sergio" },
      enters: [],
      reacts: ["CHEFF"],
      eating: [],
      voiceName: null,
    },
    "ep3-commercial-closeup": {
      speaker: "Emma",
      visible: [],
      actor: null,
      holds: {},
      looksAt: {},
      enters: [],
      reacts: [],
      eating: [],
      voiceName: "Emma — Professional Commercial",
    },
    "ep3-commercial-stall": {
      speaker: null,
      visible: [],
      actor: null,
      holds: {},
      looksAt: {},
      enters: [],
      reacts: [],
      eating: [],
      voiceName: null,
    },
  };
}

const REAL_PRODUCT_NOTE =
  "Alleen echte oliebollen, echte verpakking en bestaande reclame-uitingen van de ondernemer. Geen verzonnen logo, geen verzonnen bedrijfsnaam, geen opgeplakte productafbeelding.";

const STALL_PERMISSION_NOTE =
  "De herkenbare oliebollenkraam mag in beeld als toestemming voor dit gebruik aanwezig is. In Studio staan nog geen echte kraamreferenties en geen vastgelegde toestemming, dus de bestaande generieke kraam mag blijven als de kwaliteit voldoende is.";

const PLANT_NOTE =
  "The Christmas tree is the plant itself: a large recognizable houseplant with characteristic palmate serrated finger-like leaflets, natural branching, warm Christmas lights between the branches, festive ribbons, and exactly five real fried oliebollen with powdered sugar tied on with small ribbons. No pine tree, no generic Christmas tree, no brown baubles, no floating or pasted oliebollen.";

export function episode3Storyboard(music: SelectedMusic = episode3FallbackMusic()): MusicStoryboard {
  const board = planMusicStoryboard({
    music,
    request: episode3Request(),
    characters: EPISODE_3_CHARACTERS.map((item) => item.name),
    locale: "nl",
    platforms: ["tiktok"],
  });
  const scenes: MusicStoryboardScene[] = [
    {
      id: "ep3-plant",
      start: 0,
      end: 3.2,
      camera: "medium op DESIGNER",
      cameraMove: "DESIGNER komt binnen, daarna volgt de camera haar blik naar de plant",
      environment: `Warme gezellige kerstsfeer in de omgeving van Rasta. ${PLANT_NOTE}`,
      characters: ["DESIGNER", "Rasta"],
      action: "DESIGNER komt binnen, kijkt eerst verbaasd naar de plant en daarna naar Rasta. Zij maakt de zin bewust niet af. Rasta blijft droog met een kleine gesloten mond, geen grote lach. Na de zin mag de kerstverlichting subtiel oplichten.",
      expression: "ingehouden verbazing",
      emotion: "verbaasd",
      dialogue: "DESIGNER: Rasta… is dat nou een ehhh…",
      sfx: "Hoge kerstbel DINGGG na de onafgemaakte zin",
      productPlacement: null,
      subtitle: "Rasta… is dat nou een ehhh…",
      musicCue: "Opening van het beschikbare fragment",
      transition: "blik verschuift naar de plant",
    },
    {
      id: "ep3-oliebollen",
      start: 3.2,
      end: 5.6,
      camera: "close-up van DESIGNER, daarna de oliebollen",
      cameraMove: "camera volgt haar blik naar de oliebollen",
      environment: PLANT_NOTE,
      characters: ["DESIGNER"],
      action: "Eén doorlopend beeld, geen strip of collage. DESIGNER kijkt opnieuw naar de plant. Haar blik verschuift naar de oliebollen. Zij maakt de zin bewust niet af. Toon echte herkenbare oliebollen aan de takken.",
      expression: "verbazing neemt toe",
      emotion: "verbaasd",
      dialogue: "DESIGNER: Zijn dat nou ehhh…",
      sfx: "Lagere langere kerstbel DONGGG na de onafgemaakte zin",
      productPlacement: "Precies vijf oliebollen aan de plant.",
      subtitle: "Zijn dat nou ehhh…",
      musicCue: "Doorlopen in het fragment",
      transition: "snit naar Rasta",
    },
    {
      id: "ep3-rasta",
      start: 5.6,
      end: 7.6,
      camera: "medium op Rasta",
      cameraMove: "statisch",
      environment: "Dezelfde kerstomgeving.",
      characters: ["Rasta"],
      action: "Rasta reageert zeer droog en ontspannen. Geen duim omhoog, geen overdreven gezicht, geen grote lach, geen extra uitleg. Korte natuurlijke stilte.",
      expression: "droog, ontspannen, kleine gesloten mond",
      emotion: "droog",
      dialogue: "Rasta: Gisteren wel.",
      sfx: null,
      productPlacement: null,
      subtitle: "Gisteren wel.",
      musicCue: "Doorlopen in het fragment",
      transition: "terug naar DESIGNER",
    },
    {
      id: "ep3-count",
      start: 7.6,
      end: 10.0,
      camera: "medium close-up op DESIGNER",
      cameraMove: "kleine ooglijn langs de oliebollen",
      environment: "De plant met precies vijf herkenbare oliebollen blijft zichtbaar.",
      characters: ["DESIGNER"],
      action: "DESIGNER kijkt opnieuw naar de oliebollen en telt ze. De vijf oliebollen moeten herkenbaar zijn.",
      expression: "ongeloof, ingehouden",
      emotion: "verbaasd",
      dialogue: "DESIGNER: Maar er hangen er maar vijf!",
      sfx: null,
      productPlacement: "Precies vijf oliebollen.",
      subtitle: "Maar er hangen er maar vijf!",
      musicCue: "Doorlopen in het fragment",
      transition: "naar Rasta",
    },
    {
      id: "ep3-rasta-twenty",
      start: 10.0,
      end: 12.4,
      camera: "medium op Rasta, blikrichting naar CHEFF",
      cameraMove: "Rasta kijkt rustig opzij, camera volgt later die blik",
      environment: "Dezelfde kerstomgeving.",
      characters: ["Rasta"],
      action: "Rasta kijkt rustig opzij richting CHEFF en zegt droog dat er twintig hingen. Het woord twintig moet duidelijk zijn. Geen extra uitleg. Geen grote lach.",
      expression: "droog, ontspannen, kleine gesloten mond",
      emotion: "droog",
      dialogue: `Rasta: ${EPISODE_3_TWENTY_LINE}`,
      sfx: "Korte subtiele reggae-drumfill direct na twintig",
      productPlacement: null,
      subtitle: EPISODE_3_TWENTY_LINE,
      musicCue: "Doorlopen in het fragment",
      transition: "camera volgt de blik naar CHEFF",
    },
    {
      id: "ep3-cheff",
      start: 12.4,
      end: 15.0,
      camera: "medium close-up op CHEFF",
      cameraMove: "CHEFF komt aanlopen",
      environment: "Dezelfde kerstomgeving.",
      characters: ["CHEFF"],
      action: "CHEFF komt aanlopen met witte koksmuts, groen schort, volle wangen, mond vol, poedersuiker rond de mond en op het schort, en een aangebeten oliebol in zijn hand. Hij kauwt nog, merkt dat iedereen naar hem kijkt en kijkt betrapt. Sergio is niet in beeld en eet niet.",
      expression: "betrapt",
      emotion: "schuldig",
      dialogue: null,
      sfx: "Subtiele kauwgeluiden",
      productPlacement: "Aangebeten oliebol in CHEFF's hand.",
      subtitle: null,
      musicCue: "Korte ruimte in het fragment",
      transition: "Sergio komt apart aanlopen",
    },
    {
      id: "ep3-sergio",
      start: 15.0,
      end: 18.4,
      camera: "medium op Sergio met de nieuwe volle papieren zak",
      cameraMove: "Sergio komt vanuit een andere richting aanlopen",
      environment: "Dezelfde kerstomgeving.",
      characters: ["Sergio", "CHEFF"],
      action: "Sergio komt apart aanlopen met een nieuwe volle papieren zak oliebollen. Hij eet niets, kauwt niet, heeft een lege mond, open ogen, geen poedersuiker, geen volle mond, geen koksmuts en geen groen schort. Hij kijkt naar CHEFF, schudt licht het hoofd, glimlacht subtiel en houdt de zak iets omhoog. CHEFF blijft betrapt met poedersuiker en kijkt niet breed lachend.",
      expression: "droog, zelfverzekerd, subtiele glimlach",
      emotion: "droog",
      dialogue: `Sergio: ${EPISODE_3_SERGIO_LINE}`,
      sfx: null,
      productPlacement: "Nieuwe volle papieren zak oliebollen.",
      subtitle: EPISODE_3_SERGIO_LINE,
      musicCue: "Doorlopen in het fragment",
      transition: "CHEFF kijkt naar de zak",
    },
    {
      id: "ep3-cheff-bag",
      start: 18.4,
      end: 20.0,
      camera: "close-up op CHEFF",
      cameraMove: "CHEFF volgt de omhooggehouden zak met zijn ogen",
      environment: "Dezelfde kerstomgeving.",
      characters: ["CHEFF"],
      action: "CHEFF kijkt omhoog naar de nieuwe papieren zak die Sergio omhooghoudt. De zak staat niet op tafel. Zijn betrapte blik verandert in hernieuwde belangstelling. Hij heeft nog poedersuiker rond de mond en op het schort. Korte stilte. Geen extra tekst.",
      expression: "hernieuwde belangstelling",
      emotion: "begerig, stil",
      dialogue: null,
      sfx: null,
      productPlacement: "Nieuwe zak oliebollen aan de rand van beeld.",
      subtitle: null,
      musicCue: "Korte ruimte in het fragment",
      transition: "van de zak naar verse oliebollen",
    },
    {
      id: "ep3-commercial-closeup",
      start: 20.0,
      end: 23.2,
      camera: "smakelijke close-up",
      cameraMove: "langzame push-in",
      environment: "Warme winterse productpresentatie.",
      characters: [],
      action: "Natuurlijke overgang vanuit de zak naar een close-up van versgebakken oliebollen. Goudbruine bakstructuur, poedersuiker, warme verlichting. Emma spreekt off-screen. Geen personage, geen pratend of etend gezicht, geen split-screen.",
      expression: "geen personage in beeld",
      emotion: "smakelijk",
      dialogue: `Emma: ${EPISODE_3_COMMERCIAL_VO}`,
      sfx: null,
      productPlacement: REAL_PRODUCT_NOTE,
      subtitle: EPISODE_3_COMMERCIAL_VO,
      musicCue: "Afsluiting van het beschikbare fragment",
      transition: "naar de kraam",
    },
    {
      id: "ep3-commercial-stall",
      start: 23.2,
      end: 26.0,
      camera: "gezellige verlichte oliebollenkraam",
      cameraMove: "rustige vaststelling",
      environment: "Feestelijke wintersfeer rond een oliebollenkraam. Geen dennenboom met oliebollen als kerstballen.",
      characters: [],
      action: "Toon de oliebollenkraam en de HomeCheff-merkafsluiting. Emma blijft off-screen. Geen gesproken bedrijfsnaam en geen extra bedrijfsnaam als tekstoverlay.",
      expression: "geen personage in beeld",
      emotion: "uitnodigend",
      dialogue: null,
      sfx: null,
      productPlacement: `${REAL_PRODUCT_NOTE} ${STALL_PERMISSION_NOTE}`,
      subtitle: EPISODE_3_COMMERCIAL_VO,
      musicCue: "Afsluiting van het beschikbare fragment",
      transition: "eindkaart",
    },
  ];
  return {
    ...board,
    title: EPISODE_3_TITLE,
    style: "comedy",
    seconds: 26,
    durationNote:
      "De volledige regie duurt ongeveer 26 seconden. Een compacte TikTok-versie blijft mogelijk zonder stemmen te versnellen. TikTok-muziek wordt niet in de downloadbare MP4 gezet.",
    scenes,
  };
}
