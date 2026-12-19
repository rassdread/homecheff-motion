"use client";

import { useEffect, useState } from "react";
import { characterPreparation, customerPreparationLabel } from "@/lib/character-preparation";
import { inferForwardRequirements, type IntendedUse } from "@/lib/forward-production-plan";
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

function PreparationReadout({ instruction, explicitUse, en }: { instruction: string; explicitUse: IntendedUse; en: boolean }) {
  const plan = inferForwardRequirements(instruction, explicitUse);
  const speech = explicitUse === "speaking_video" || explicitUse === "all" || plan.speak;
  return (
    <p>
      {en
        ? speech
          ? "Speech preparation is relevant. A neutral master stays separate from the approved portrait and is not created here."
          : "This instruction does not ask for speech preparation."
        : speech
          ? "Spraakvoorbereiding is relevant. Een neutrale basis blijft apart van het goedgekeurde portret en wordt hier niet gemaakt."
          : "Deze instructie vraagt geen spraakvoorbereiding."}
    </p>
  );
}

export function CharacterPreparationPanel({ id }: { id: string }) {
  const [locale] = useLocale();
  const en = locale === "en";
  const [row, setRow] = useState<CharacterRow | null>(null);
  const [open, setOpen] = useState(false);
  const [use, setUse] = useState<IntendedUse>("video");
  const [instruction, setInstruction] = useState("");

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
  const speechRequested = use === "speaking_video" || use === "all";
  const label = customerPreparationLabel({
    hasPortrait: row.referenceImageUrl.trim().length > 0,
    speechRequested,
    approvedSpeechReference: false,
    needsReview: preparation.parts.some((part) => part.state === "rejected"),
  });

  return (
    <section aria-label={en ? "Prepare character" : "Personage voorbereiden"}>
      <h2>{en ? "Prepare character" : "Personage voorbereiden"}</h2>
      <p>{en ? label.en : label.nl}</p>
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
          <div className="s2-actions">
            {([
              ["images", en ? "Images" : "Afbeeldingen"],
              ["video", en ? "Videos" : "Video's"],
              ["speaking_video", en ? "Videos with speech" : "Video's met spraak"],
              ["all", en ? "All uses" : "Alle mogelijkheden"],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" className={use === id ? "s2-primary" : "s2-quiet"} onClick={() => setUse(id)}>{label}</button>
            ))}
          </div>
          <label className="s2-field">
            {en ? "What should this character do?" : "Wat moet dit personage doen?"}
            <input value={instruction} onChange={(event) => setInstruction(event.target.value)} />
          </label>
          <PreparationReadout instruction={instruction} explicitUse={use} en={en} />
          <p>{en ? "Editing the original photo has no HC price, so that step cannot be started. A text-only still is a different operation and is not offered here." : "De oorspronkelijke foto bewerken heeft geen HC-prijs, dus die stap kan niet worden gestart. Een beeld zonder referentie is een andere bewerking en wordt hier niet aangeboden."}</p>
        </div>
      ) : null}
    </section>
  );
}
