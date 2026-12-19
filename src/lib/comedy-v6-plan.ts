/**
 * Concept cut v6. It reuses montage v5 and the finished CHEFF Vidu lip-sync.
 * Nothing here orders a provider.
 */

import { RASTA_REPLY_LINE, SERGIO_COMEDY_LINE } from "@/lib/comedy-production-board";
import { q3Turbo1080Quote, viduLipsyncQuote } from "@/lib/comedy-cinematic-budget";

export const COMEDY_V6 = {
  source: "montage-v5.mp4",
  insert: "phase4f5g/cheff-vidu-lipsync.mp4",
  file: "montage-v6.mp4",
  openingSeconds: 4,
  cheffLine: "GROWN, mon ami. Niet blowen!",
  background: "De CHEFF-proef staat op een grijze studioachtergrond. De tuin van v5 loopt daar niet in door.",
  gaze: "CHEFF kijkt ongeveer naar de camera, niet aantoonbaar naar Rasta of Sergio.",
  transition: "Harde cut na vier seconden opening. Geen J-cut op deze proef, want de stem en het gezicht beginnen samen.",
  mouth: "De bestaande Vidu-lipsync toont mondbeweging. De visuele eindgoedkeuring blijft bij de eigenaar.",
  timing: "De lipsync duurt 2,4 seconden. Daarna gaat v5 verder vanaf vier seconden.",
} as const;

export type RemainingGeneration = {
  id: string;
  shot: string;
  source: string;
  direction: string;
  provider: string;
  cost: string;
  order: false;
};

export function comedyV6Remaining(): RemainingGeneration[] {
  const motion = q3Turbo1080Quote(5);
  const lipsync = viduLipsyncQuote(5);
  return [
    {
      id: "rasta-dance",
      shot: "Rasta danst in de tuin vóór CHEFF binnenkomt.",
      source: "Bestaande Rasta-master en tuinbeeld. Geen nieuw personage.",
      direction: "Lichaamsbeweging, blik naar de ingang. Geen lipsync.",
      provider: "Vidu Q3 Turbo, 1080p, audio uit. Niet de 720p-route.",
      cost: `${motion.credits} providercredits, $${motion.usd.toFixed(3)}, als dezelfde proefvorm. Geen klant-HC geactiveerd.`,
      order: false,
    },
    {
      id: "rasta-line",
      shot: `Rasta: “${RASTA_REPLY_LINE}”`,
      source: "Bestaande Rasta-close-up. Stem nog niet ingesproken.",
      direction: "Eén gezicht, blik naar Sergio. De baard zat niet in de CHEFF-proef.",
      provider: "Eerst beweging, daarna één lipsync. Niet automatisch bestellen.",
      cost: `Beweging ${motion.credits} credits, lipsync ${lipsync.credits} credits, pas na een nieuwe stemopname. Niet besteld.`,
      order: false,
    },
    {
      id: "sergio-line",
      shot: `Sergio: “${SERGIO_COMEDY_LINE}”`,
      source: "Fotorealistische Sergio-master en de bestaande Nederlandse kloon.",
      direction: "Close-up, daarna een knipoog. Eén gezicht.",
      provider: "Zelfde Vidu-vorm, alleen na een gekozen stemvariant.",
      cost: `Beweging ${motion.credits} credits plus lipsync ${lipsync.credits} credits. De kloon is al gemaakt. Niet besteld.`,
      order: false,
    },
    {
      id: "group",
      shot: "Rasta links, Sergio midden, CHEFF rechts.",
      source: "De drie masters. Erasmus-foto alleen als plaatsing.",
      direction: "Gezamenlijk shot, niemand spreekt. Kleding en licht gelijk houden.",
      provider: "Beeldbewerking, nog zonder goedgekeurde klantprijs.",
      cost: "Geen totaal. Het besproken voorstel van 40 HC is niet geactiveerd.",
      order: false,
    },
  ];
}
