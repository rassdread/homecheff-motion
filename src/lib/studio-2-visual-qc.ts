/**
 * Which finished-picture checks the engine can make, and which stay with a person.
 */

export type VisualQcItem = {
  id: string;
  automatic: boolean;
  note: string;
};

export const VISUAL_QC: VisualQcItem[] = [
  {
    id: "color-blob-count",
    automatic: false,
    note: "Terracotta-kleur telt niet als pot. Huid en handen vallen in hetzelfde gebied. Die methode keurt niets goed.",
  },
  {
    id: "speech-without-mouth",
    automatic: true,
    note: "Een shot met spraak, een zichtbaar gezicht en geen lip-sync wordt tegengehouden. Dit gebruikt de shotadministratie, geen pixelmeting.",
  },
  {
    id: "mouth-pixels",
    automatic: true,
    note: "Als het mondgebied en een stabiel gebied gemeten zijn, telt een even groot verschil als compressie of hoofdbeweging, niet als spraak.",
  },
  {
    id: "dialogue-level",
    automatic: true,
    note: "Een zin die meer dan 6 dB onder de mediaan van de andere zinnen zit, wordt uit de bestaande opname versterkt.",
  },
  {
    id: "outfit-fields",
    automatic: true,
    note: "De vastgelegde broek wordt gemeten op het begin, het midden en het einde. Dat gebeurt na de beweging en opnieuw na de montage. Een goedgekeurd beginbeeld telt niet als continuïteit.",
  },
  {
    id: "rhythm",
    automatic: false,
    note: "Voetstappen tegen de beat zijn niet betrouwbaar uit het beeld te meten. Een mens beoordeelt of de dans op de muziek zit.",
  },
  {
    id: "expression",
    automatic: false,
    note: "Een overdreven glimlach of een afwijking van het acteerprofiel is een visuele beoordeling.",
  },
  {
    id: "body-build",
    automatic: false,
    note: "De prompt eist dezelfde lichaamsbouw. Of het beeld dat doet, beoordeelt een mens.",
  },
  {
    id: "shot-continuity",
    automatic: false,
    note: "De engine kan een ongevraagde outfitwissel in de administratie zien. Of twee opeenvolgende beelden visueel aansluiten, beoordeelt een mens.",
  },
  {
    id: "customer-location-first",
    automatic: false,
    note: "Als de klant een eigen werkruimte, winkel, keuken, tuin, garage, salon of atelier heeft, is die locatie de eerste omgevingsreferentie. Een generieke omgeving mag alleen als die past en er geen geschiktere eigen referentie is.",
  },
  {
    id: "floating-product",
    automatic: false,
    note: "Een product zonder zichtbaar contact met het tafelblad of een ontbrekende contactschaduw is een visuele afkeuring.",
  },
  {
    id: "product-scale",
    automatic: false,
    note: "Schaal, perspectief en lichtinval van een product ten opzichte van tafel en personages blijven een visuele controle.",
  },
  {
    id: "pasted-cutout",
    automatic: false,
    note: "Een zichtbare uitgeknipte rand of achteraf opgeplakte productlaag is geen eindresultaat.",
  },
  {
    id: "product-identity",
    automatic: false,
    note: "Kralen, draad, kleur, voetstuk en afwerking moeten herkenbaar blijven ten opzichte van de toegestane productfoto.",
  },
  {
    id: "product-visibility",
    automatic: true,
    note: "De montageadministratie telt de seconden waarin de echte collectie of een herkenbaar product het hoofdonderwerp is.",
  },
  {
    id: "product-screen-time",
    automatic: true,
    note: "Een productvideo houdt minstens vier seconden herkenbare productpresentatie aan, verdeeld over overzicht, detail en gebruik.",
  },
  {
    id: "speaker-lipsync",
    automatic: true,
    note: "Iedere zichtbare spreker krijgt lip-sync op de geïsoleerde stem. Een gelijke bestandsduur bewijst geen juiste mondbeweging.",
  },
  {
    id: "timeline-lock",
    automatic: true,
    note: "Beeld en geluid blijven op één tijdlijn. Een afwijking boven 80 milliseconden wordt apart onderzocht.",
  },
  {
    id: "unintended-audio",
    automatic: true,
    note: "Provider-audio, een tweede mix of een vreemde stem in de laatste seconden wordt uit de oplevering gehouden.",
  },
  {
    id: "listener-reaction",
    automatic: false,
    note: "Een comedy houdt luisterende personages in beeld. Of de reactie bij de gesproken woorden past, beoordeelt een mens.",
  },
  {
    id: "commercial-close",
    automatic: false,
    note: "Een commerciële video eindigt met een herkenbare boodschap. Of logo en tekst gezichten of producten bedekken, beoordeelt een mens.",
  },
  {
    id: "rejected-accessory-followup",
    automatic: false,
    note: "Een eenmaal afgekeurd accessoire wordt in alle latere shots van dat personage opnieuw gecontroleerd. Een goedgekeurd beginbeeld is niet genoeg.",
  },
  {
    id: "emotion-direction",
    automatic: false,
    note: "Een te enthousiaste of te vlakke reactie kan gericht worden bijgestuurd in stem, gezicht, lichaamstaal en zo nodig lipsync.",
  },
  {
    id: "original-product-photo",
    automatic: false,
    note: "Toegestane originele productfoto's blijven onderscheiden van een gegenereerde reconstructie. Langere producttijd gebruikt eerst die foto's.",
  },
  {
    id: "targeted-repair",
    automatic: true,
    note: "Een afgekeurd shot, een stemregel of een productmoment wordt gericht hersteld. Een geslaagd eerder resultaat wordt niet opnieuw besteld.",
  },
];
