"use client";

import { homecheffDigitalWardrobe } from "@/lib/studio-digital-wardrobe";

export default function WardrobePage() {
  const wardrobe = homecheffDigitalWardrobe();
  return (
    <main className="s2-review" style={{ paddingBottom: "calc(var(--nav-h) + 32px)" }}>
      <h1>Digitale kledingkast</h1>
      <p>Identiteit blijft vast. Kleding kan per aflevering of scène worden gekozen. Een gewenste outfit is nog geen gerenderd resultaat.</p>
      {wardrobe.map((character) => (
        <section key={character.identity.characterName} className="s2-card">
          <h2>{character.identity.characterName}</h2>
          <p>Gezicht, huid, kapsel, bouw, lengte, stem en persoonlijkheid blijven gelijk.</p>
          <ul>
            {character.outfits.map((outfit) => (
              <li key={outfit.id}>
                {outfit.category}: {outfit.garments}
                {outfit.approved ? " · eerder goedgekeurd" : " · nog niet als nieuwe plaat gerenderd"}
                {outfit.branded ? " · bevat bestaande werkbranding" : " · geen kledinglogo"}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
