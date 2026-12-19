/**
 * Delivery checks. A finished provider job is not proof of a good film.
 * Levels say what was actually looked at. They are not a guarantee.
 */

export type QcLevel = "checked" | "uncertain" | "needs_human" | "not_available";

export type QcItem = {
  id: string;
  label: string;
  level: QcLevel;
  note: string;
};

const ITEMS: Array<Omit<QcItem, "level" | "note"> & { level: QcLevel; note: string }> = [
  { id: "face", label: "Gezichtsidentiteit", level: "needs_human", note: "De referentie ligt vast. Een automatische meting op elk frame ontbreekt." },
  { id: "body", label: "Lichaamsbouw", level: "needs_human", note: "Geen betrouwbare lichaamsmeting over de hele scène." },
  { id: "age", label: "Leeftijdsuitstraling", level: "not_available", note: "Er is geen leeftijdsmeting." },
  { id: "clothes", label: "Kledingkleur", level: "uncertain", note: "De broek kan lokaal worden vergeleken. Platen en beweging blijven een menselijke controle." },
  { id: "shoes", label: "Schoenen", level: "needs_human", note: "Geen automatische schoenvergelijking." },
  { id: "hair", label: "Haar en baard", level: "needs_human", note: "Geen automatische haarmeting." },
  { id: "mixup", label: "Vermenging van personages", level: "needs_human", note: "Alleen zichtbaar door de beelden te bekijken." },
  { id: "location", label: "Locatiecontinuïteit", level: "needs_human", note: "De tuin is de afgesproken locatie. Wissels worden niet automatisch gemeten." },
  { id: "mouth", label: "Mond en lipsync", level: "uncertain", note: "Eén gezicht per lipsync is de regel. Of de mond echt meeloopt, moet bekeken worden." },
  { id: "speech", label: "Spraakvolume", level: "uncertain", note: "Het volume kan gemeten worden. Verstaanbaarheid blijft een luistertest." },
  { id: "music", label: "Muziekvolume", level: "checked", note: "Het muziekbed kan op de mix worden gemeten." },
  { id: "silence", label: "Ongewenste stilte", level: "uncertain", note: "Stille stukken zijn meetbaar. Of ze bedoeld zijn, niet." },
  { id: "crop", label: "Afgesneden onderdelen", level: "uncertain", note: "De uitsnede kan worden nagekeken. Herkenning van het product blijft menselijk." },
  { id: "logo", label: "Logo en tekst", level: "checked", note: "Plaats, grootte en de eindtijd van de Studio-vermelding zijn gepland." },
  { id: "sync", label: "Beeld en geluid gelijk", level: "uncertain", note: "De duur kan worden vergeleken. Lipbeweging niet." },
];

export function deliveryQcReport(): { items: QcItem[]; guarantee: false; providerStatusIsProof: false } {
  return {
    items: ITEMS.map((item) => ({ ...item })),
    guarantee: false,
    providerStatusIsProof: false,
  };
}
