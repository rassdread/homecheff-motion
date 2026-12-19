/**
 * Public film structures. No private photos, voices, names or provider keys.
 */

export type FilmConcept = {
  id: string;
  titleNl: string;
  titleEn: string;
  summaryNl: string;
  summaryEn: string;
  questionNl: string;
  questionEn: string;
  materialsNl: string;
  materialsEn: string;
  priceNl: string;
  priceEn: string;
  brief: string;
};

export const STUDIO_FILM_CONCEPT_KEY = "hc-studio-film-concept";

export const MULTI_CHARACTER_PROMO: FilmConcept = {
  id: "multi-character-promo",
  titleNl: "Grappige promotievideo met meerdere personages",
  titleEn: "A funny promo with more than one character",
  summaryNl: "Een korte film waarin jouw personages elkaar ontmoeten, om de beurt spreken en samen eindigen.",
  summaryEn: "A short film in which your characters meet, speak in turn and finish together.",
  questionNl: "Waar gaat jouw bedrijf of verhaal over?",
  questionEn: "What is your business or story about?",
  materialsNl: "Twee of drie personages, een locatie, en een stem voor iedere spreker.",
  materialsEn: "Two or three characters, a location, and a voice for each speaker.",
  priceNl: "Er is nog geen goedgekeurde klantprijs. Een ontbrekend bedrag telt niet als nul.",
  priceEn: "There is no approved customer price yet. A missing amount is not counted as zero.",
  brief: "Maak een grappige promotievideo met meerdere personages die met elkaar praten. Wissel close-ups en reacties. Laat iemand aan het einde binnenkomen. Laat de stem van achteren beginnen, voordat het gezicht zichtbaar is. Eindig met iedereen bij elkaar, met een knipoog en een eindkaart. Eén sprekend gezicht per keer.",
};

const CONCEPTS = [MULTI_CHARACTER_PROMO];

export function filmConcept(id: string | null | undefined): FilmConcept | null {
  if (!id) return null;
  return CONCEPTS.find((concept) => concept.id === id) ?? null;
}

export function publicConceptBrief(id: string | null | undefined): string | null {
  return filmConcept(id)?.brief ?? null;
}
