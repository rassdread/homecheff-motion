"use client";

import { useState } from "react";
import type { CharacterIdentityGroup, CharacterVariantCandidate } from "@/lib/studio-character-identity-variants";

type CompareGroup = Omit<CharacterIdentityGroup, "variants"> & {
  variants: Array<CharacterVariantCandidate & { productions?: string[] }>;
};

export function CharacterVariantCompare({ identities }: { identities: CompareGroup[] }) {
  const [selected, setSelected] = useState<string>("");
  const [note, setNote] = useState("");

  async function choose(variantId: string, name: string) {
    const response = await fetch("/api/studio/characters/variant-select", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ variantId, message: `Ik kies ${name} als basis.` }),
    });
    const body = await response.json().catch(() => null) as { ok?: boolean } | null;
    if (!body?.ok) {
      setNote("Deze uitvoering kon niet worden gekozen.");
      return;
    }
    setSelected(variantId);
    setNote(`${name} is gekozen als basis. Er is geen generatie gestart.`);
  }

  if (identities.length === 0) return <p>Nog geen personage om te vergelijken.</p>;

  return (
    <div style={{ display: "grid", gap: 28 }}>
      {identities.map((group) => (
        <section key={group.identityId} style={{ display: "grid", gap: 12 }}>
          <h2>{group.identityName}</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
            {group.variants.map((variant) => (
              <article key={variant.id} style={{ display: "grid", gap: 8, padding: 12, background: "#f6f1e8" }}>
                <a href={variant.portraitUrl} target="_blank" rel="noreferrer">
                  <img src={variant.portraitUrl} alt={variant.name} style={{ width: "100%", maxHeight: 420, objectFit: "contain", background: "#d9d3c7" }} />
                </a>
                <strong>{variant.name}</strong>
                <p>Personage-ID: {variant.characterId ?? "geen"}</p>
                <p>Asset-ID: {variant.assetId ?? "portret van het personage"}</p>
                <p>Herkomst: {variant.origin}</p>
                <p>Aanmaakdatum: {variant.createdAt ?? "onbekend"}</p>
                <p>Stijl: {variant.style}</p>
                <p>Kapsel: {variant.hair || "volgens het portret"}</p>
                <p>Kleding: {variant.clothing || "volgens het portret"}</p>
                <p>Stem: {variant.voiceId ?? "geen"}</p>
                <p>Goedkeuring: {variant.approval}{variant.isDefault ? " · huidige standaard" : ""}</p>
                <p>Producties: {variant.productions?.length ? variant.productions.join(" · ") : "nog geen gekoppelde productie"}</p>
                <button type="button" onClick={() => void choose(variant.id, variant.name)}>
                  {selected === variant.id ? "Gekozen als basis" : "Kies als basis"}
                </button>
              </article>
            ))}
          </div>
        </section>
      ))}
      {note ? <p>{note}</p> : null}
    </div>
  );
}
