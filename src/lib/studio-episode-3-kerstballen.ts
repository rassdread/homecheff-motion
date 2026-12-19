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
  return "Maak een grappige kerstvideo met mijn personages. DESIGNER kijkt verbaasd naar de versierde plant en maakt haar zinnen niet af. De camera volgt haar blik naar de oliebollen. Rasta reageert droog. DESIGNER telt vijf oliebollen. Rasta zegt dat er twintig hingen. CHEFF heeft poedersuiker rond zijn mond en een aangebeten oliebol, maar zegt niets. Sergio komt aan met een nieuwe zak oliebollen. Daarna een commerciële productpresentatie met Emma als voice-over naar HomeCheff. Verticaal voor social media. Geen uitleg van de grap, geen cartoonreacties, geen lachband.";
}

export function episode3ApprovedScript(): string[] {
  return [
    "DESIGNER: Rasta… is dat nou een ehhh…",
    "DESIGNER: Zijn dat nou ehhh…",
    "Rasta: Gisteren wel.",
    "DESIGNER: Maar er hangen er maar vijf!",
    `Rasta: ${EPISODE_3_TWENTY_LINE}`,
    "CHEFF zegt niets en kijkt betrapt.",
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

const REAL_PRODUCT_NOTE =
  "Alleen echte oliebollen, echte verpakking en bestaande reclame-uitingen van de ondernemer. Geen verzonnen logo, geen verzonnen bedrijfsnaam, geen opgeplakte productafbeelding.";

const STALL_PERMISSION_NOTE =
  "De herkenbare oliebollenkraam mag in beeld als toestemming voor dit gebruik aanwezig is. In Studio staan nog geen echte kraamreferenties en geen vastgelegde toestemming, dus de kraam blijft uit beeld tot die er zijn.";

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
      end: 2.6,
      camera: "medium op DESIGNER",
      cameraMove: "statisch, daarna haar blik volgen",
      environment: "Bestaande goedgekeurde kerstomgeving, fotorealistisch. Alleen de geselecteerde personages blijven gestileerd waar dat hun stijl is.",
      characters: ["DESIGNER", "Rasta"],
      action: "DESIGNER kijkt eerst verbaasd naar de versierde plant en onderbreekt zichzelf. Geen cartoonreactie.",
      expression: "ingehouden verbazing",
      emotion: "verbaasd",
      dialogue: "DESIGNER: Rasta… is dat nou een ehhh…",
      sfx: null,
      productPlacement: null,
      subtitle: "Rasta… is dat nou een ehhh…",
      musicCue: "Opening van het beschikbare fragment",
      transition: "blik verschuift naar de boom",
    },
    {
      id: "ep3-oliebollen",
      start: 2.6,
      end: 4.8,
      camera: "close-up van DESIGNER, daarna de oliebollen",
      cameraMove: "camera volgt haar blik naar de boom",
      environment: "Dezelfde kerstboom, met zichtbaar vijf oliebollen.",
      characters: ["DESIGNER"],
      action: "Haar ogen gaan naar de oliebollen. De verbazing neemt zichtbaar toe. Ook deze zin maakt ze niet af. Toon de oliebollen op het moment dat haar blik daar aankomt.",
      expression: "verbazing neemt toe",
      emotion: "verbaasd",
      dialogue: "DESIGNER: Zijn dat nou ehhh…",
      sfx: null,
      productPlacement: "Vijf oliebollen in de boom.",
      subtitle: "Zijn dat nou ehhh…",
      musicCue: "Doorlopen in het fragment",
      transition: "snit naar Rasta",
    },
    {
      id: "ep3-rasta",
      start: 4.8,
      end: 6.6,
      camera: "medium op Rasta",
      cameraMove: "statisch",
      environment: "Dezelfde kerstomgeving.",
      characters: ["Rasta"],
      action: "Rasta reageert volledig ontspannen en kurkdroog.",
      expression: "ontspannen",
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
      start: 6.6,
      end: 9.0,
      camera: "medium close-up op DESIGNER",
      cameraMove: "kleine ooglijn langs de oliebollen",
      environment: "De boom met vijf oliebollen blijft zichtbaar.",
      characters: ["DESIGNER"],
      action: "DESIGNER telt met haar ogen de oliebollen.",
      expression: "ongeloof, ingehouden",
      emotion: "verbaasd",
      dialogue: "DESIGNER: Maar er hangen er maar vijf!",
      sfx: null,
      productPlacement: "Vijf oliebollen in de boom.",
      subtitle: "Maar er hangen er maar vijf!",
      musicCue: "Gepland onthullingsmoment, geen gemeten refrein",
      transition: "naar Rasta",
    },
    {
      id: "ep3-rasta-twenty",
      start: 9.0,
      end: 11.4,
      camera: "medium op Rasta, blikrichting naar CHEFF",
      cameraMove: "Rasta kijkt richting CHEFF, camera volgt later die blik",
      environment: "Dezelfde kerstomgeving.",
      characters: ["Rasta"],
      action: "Rasta kijkt richting CHEFF en zegt droog dat er twintig hingen. Geen extra uitleg.",
      expression: "droog, ontspannen",
      emotion: "droog",
      dialogue: `Rasta: ${EPISODE_3_TWENTY_LINE}`,
      sfx: null,
      productPlacement: null,
      subtitle: EPISODE_3_TWENTY_LINE,
      musicCue: "Doorlopen in het fragment",
      transition: "camera volgt de blik naar CHEFF",
    },
    {
      id: "ep3-cheff",
      start: 11.4,
      end: 13.2,
      camera: "medium close-up op CHEFF",
      cameraMove: "statisch",
      environment: "Dezelfde kerstomgeving.",
      characters: ["CHEFF"],
      action: "CHEFF heeft poedersuiker rond zijn mond, poedersuiker op zijn groene schort en een aangebeten oliebol in zijn hand. Hij zegt niets en kijkt betrapt.",
      expression: "betrapt, nuchter",
      emotion: "schuldig",
      dialogue: null,
      sfx: null,
      productPlacement: "Aangebeten oliebol in CHEFF's hand.",
      subtitle: null,
      musicCue: "Korte ruimte in het fragment",
      transition: "Sergio komt aanlopen",
    },
    {
      id: "ep3-sergio",
      start: 13.2,
      end: 16.4,
      camera: "medium op Sergio met de papieren zak",
      cameraMove: "Sergio komt rustig aanlopen",
      environment: "Dezelfde kerstomgeving.",
      characters: ["Sergio", "CHEFF"],
      action: "Sergio komt rustig aanlopen met een nieuwe papieren zak vol oliebollen. Hij kijkt naar CHEFF, schudt heel licht zijn hoofd en houdt de zak omhoog. Geen herhaald knipperen, geen bewegingslus.",
      expression: "droog, zelfverzekerd, subtiele glimlach",
      emotion: "droog",
      dialogue: `Sergio: ${EPISODE_3_SERGIO_LINE}`,
      sfx: null,
      productPlacement: "Papieren zak vol oliebollen.",
      subtitle: EPISODE_3_SERGIO_LINE,
      musicCue: "Doorlopen in het fragment",
      transition: "CHEFF kijkt naar de zak",
    },
    {
      id: "ep3-cheff-bag",
      start: 16.4,
      end: 17.6,
      camera: "close-up op CHEFF",
      cameraMove: "statisch",
      environment: "Dezelfde kerstomgeving.",
      characters: ["CHEFF"],
      action: "CHEFF kijkt onmiddellijk geïnteresseerd naar de nieuwe zak. Geen gesproken tekst. Deze blik is de komische afsluiting.",
      expression: "plotselinge interesse",
      emotion: "begerig, stil",
      dialogue: null,
      sfx: null,
      productPlacement: "Nieuwe zak oliebollen net buiten of aan de rand van beeld.",
      subtitle: null,
      musicCue: "Korte ruimte in het fragment",
      transition: "van de aangebeten oliebol naar verse oliebollen",
    },
    {
      id: "ep3-commercial-closeup",
      start: 17.6,
      end: 20.0,
      camera: "smakelijke close-up",
      cameraMove: "langzame push-in",
      environment: "Fotorealistische decemberomgeving.",
      characters: [],
      action: "Overgang vanuit de aangebeten oliebol naar een smakelijke close-up van echte verse oliebollen. Emma spreekt off-screen. Geen pratend gezicht.",
      expression: "geen personage in beeld",
      emotion: "smakelijk",
      dialogue: `Emma: ${EPISODE_3_COMMERCIAL_VO}`,
      sfx: null,
      productPlacement: REAL_PRODUCT_NOTE,
      subtitle: EPISODE_3_COMMERCIAL_VO,
      musicCue: "Afsluiting van het beschikbare fragment",
      transition: "naar de kraam, alleen met echte referenties en toestemming",
    },
    {
      id: "ep3-commercial-stall",
      start: 20.0,
      end: 22.0,
      camera: "herkenbare kraam, wijd tot medium",
      cameraMove: "rustige vaststelling",
      environment: "Fotorealistische decemberomgeving rond de echte kraam, zodra referenties en toestemming er zijn.",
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
    seconds: EPISODE_3_KNOWN_FRAGMENT_SECONDS,
    durationNote:
      "Studio houdt de video op 22 seconden, passend bij het beschikbare fragment. De gesproken regels plus de Emma-tekst blijven op natuurlijk tempo. TikTok-muziek wordt niet geloopt of verlengd.",
    scenes,
  };
}
