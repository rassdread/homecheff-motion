/**
 * Local spatial notes from customer location photos and historical Street View.
 * Street View never becomes video pixels and never goes to an external provider.
 */

export type LocationAngleNote = {
  id: string;
  fileName: string;
  source: "street_view" | "customer_photo";
  captured: string;
  localOnly: boolean;
  camera: string;
  sees: string[];
};

export const VLAARDINGEN_STREET_VIEW_ANGLES: LocationAngleNote[] = [
  {
    id: "street-view-praxis-front",
    fileName: "street-view-praxis-front.jpg",
    source: "street_view",
    captured: "2022-11 Google Street View",
    localOnly: true,
    camera: "Ooghoogte, kijkend naar de Praxis-entree. Breed overzicht van het plein.",
    sees: ["Sweet & Salt links", "parkeerplaatsen midden", "Praxis rechts/midden", "zwarte auto's uit 2022"],
  },
  {
    id: "street-view-sweet-salt-close",
    fileName: "street-view-sweet-salt-close.jpg",
    source: "street_view",
    captured: "2022-11 Google Street View",
    localOnly: true,
    camera: "Dichter bij Sweet & Salt, Praxis rechtsachter.",
    sees: ["lage gemetselde Sweet & Salt", "overkapping", "parkeervakken", "Praxis-glas"],
  },
  {
    id: "street-view-parking-side",
    fileName: "street-view-parking-side.jpg",
    source: "street_view",
    captured: "2022-11 Google Street View",
    localOnly: true,
    camera: "Zijwaarts over de parkeerplaats richting Praxis.",
    sees: ["A-bord oliebollen", "parkeerplaatsen", "Praxis-entree", "winkelwagens"],
  },
  {
    id: "street-view-sweet-salt-full",
    fileName: "street-view-sweet-salt-full.jpg",
    source: "street_view",
    captured: "2022-11 Google Street View",
    localOnly: true,
    camera: "Frontaal op Sweet & Salt, Praxis rechts.",
    sees: ["Sweet & Salt volle breedte", "overkapping", "parkeerplaats ervoor", "Praxis"],
  },
];

export const VLAARDINGEN_SPATIAL_DESCRIPTION = {
  left: "Sweet & Salt: lage gemetselde zaak met donkere overkapping, links van de huidige kraam.",
  center: "Huidige houten oliebollenkraam van Demy staat op de oude parkeerplaatsen en de plek van de zwarte auto's.",
  rightBackground: "Praxis met glazen entree en gele belettering, rechtsachter als herkenningspunt.",
  pavement: "Grijze keperbestrating, zelfde plein als de Street View-opnamen.",
  scale: "Kraam is een volwaardige verkoopkraam, geen miniatuur. Sweet & Salt blijft de naastgelegen zaak.",
  cameraHeight: "Ongeveer ooghoogte, lichte groothoek zoals de aangeleverde locatiefoto's.",
  winterAllowed: "Winterse schemering en warme lampjes mogen, zolang gevels herkenbaar blijven.",
  forbidden: [
    "Google-interface",
    "watermerken",
    "navigatiepijlen",
    "Street View-pixels in de video",
    "Street View naar externe providers",
    "Sweet & Salt-naam op de houten kraam",
    "fictieve winkelstraat",
  ],
  streetViewToProvider: false as const,
  streetViewInVideo: false as const,
};

export function streetViewIds(): string[] {
  return [
    "praxis-location-overview",
    ...VLAARDINGEN_STREET_VIEW_ANGLES.map((item) => item.id),
  ];
}
