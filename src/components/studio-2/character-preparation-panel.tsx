"use client";

import { useEffect, useState } from "react";
import { characterPreparation } from "@/lib/character-preparation";
import { activeCharacterReferences } from "@/lib/studio-2-character";
import { useLocale } from "@/i18n/client";

type CharacterRow = {
  referenceImageUrl: string;
  voiceEnabled: boolean;
  voiceProfile: string;
  mouthClosedAssetUrl: string;
  mouthSmallAssetUrl: string;
  mouthMediumAssetUrl: string;
  mouthWideAssetUrl: string;
  referenceNotes: string;
  defaultClothing: string;
};

export function CharacterPreparationPanel({ id }: { id: string }) {
  const [locale] = useLocale();
  const en = locale === "en";
  const [row, setRow] = useState<CharacterRow | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let gone = false;
    void fetch(`/api/studio/characters/${id}`, { credentials: "same-origin" })
      .then(async (response) => {
        if (!response.ok) return null;
        return response.json() as Promise<{ character?: CharacterRow }>;
      })
      .then((body) => {
        if (!gone && body?.character) setRow(body.character);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [id]);

  if (!row) return null;
  const preparation = characterPreparation({
    ...row,
    clothing: row.defaultClothing,
    references: activeCharacterReferences(row.referenceNotes),
  });

  return (
    <section aria-label={en ? "Prepare character" : "Personage voorbereiden"}>
      <h2>{en ? "Prepare character" : "Personage voorbereiden"}</h2>
      <ul>
        {preparation.parts.map((part) => (
          <li key={part.id}>{en ? part.en : part.nl}</li>
        ))}
      </ul>
      <button type="button" className="s2-primary" onClick={() => setOpen((value) => !value)}>
        {en ? "Prepare for animation" : "Voorbereiden voor animatie"}
      </button>
      {open ? (
        <div>
          <p>{en ? "What is already stored stays. Nothing is generated from this screen." : "Wat al is opgeslagen blijft staan. Dit scherm genereert niets."}</p>
          <p>{en ? `A new still uses the existing image price: ${preparation.imageGenerationHc} HC.` : `Een nieuw stilstaand beeld gebruikt de bestaande beeldprijs: ${preparation.imageGenerationHc} HC.`}</p>
          <p>{en ? "Editing the original photo has no HC price, so that step cannot be bought yet. Speech shapes stay optional." : "De oorspronkelijke foto bewerken heeft geen HC-prijs, dus die stap kan nog niet worden gekocht. Spraakvormen blijven optioneel."}</p>
        </div>
      ) : null}
    </section>
  );
}
