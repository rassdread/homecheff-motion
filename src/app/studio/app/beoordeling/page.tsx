import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/server/auth/session";
import { readLivePlate } from "@/server/studio/customer-image-order";

const ORDER = ["Rasta", "CHEFF", "DESIGNER", "Sergio"] as const;

function frame(src: string, alt: string) {
  return (
    <a href={src} target="_blank" rel="noreferrer">
      <img src={src} alt={alt} style={{ width: "100%", maxHeight: 640, objectFit: "contain", background: "#d9d3c7" }} />
    </a>
  );
}

export default async function CharacterReviewPage() {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login?next=/studio/app/beoordeling");
  const characters = await prisma.studioCharacter.findMany({
    where: { ownerId: user.id, name: { in: [...ORDER] } },
    select: {
      id: true,
      name: true,
      referenceImageUrl: true,
      voiceEnabled: true,
      voiceProfile: true,
    },
  });
  const byName = new Map(characters.map((character) => [character.name, character]));
  const designerVariant = readLivePlate("DESIGNER") ? "/api/studio/customer-image-order?result=DESIGNER" : null;
  const sergioVariant = readLivePlate("Sergio") ? "/api/studio/customer-image-order?result=Sergio" : null;
  const designer = byName.get("DESIGNER");
  const sergio = byName.get("Sergio");
  return (
    <main style={{ padding: 24, display: "grid", gap: 28 }}>
      <p><Link href="/studio/app">← Studio</Link></p>
      <h1>Personages naast elkaar</h1>
      <p>De originele platen blijven staan. Een nieuwe variant is een kandidaat en wacht op jouw beoordeling. Er is geen nieuwe groep gemaakt.</p>
      {designer?.referenceImageUrl && designerVariant ? (
        <section style={{ display: "grid", gap: 12 }}>
          <h2>DESIGNER</h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <article>{frame(designer.referenceImageUrl, "DESIGNER origineel")}<p>Origineel</p></article>
            <article>{frame(designerVariant, "DESIGNER variant")}<p>Nieuwe variant</p></article>
          </div>
        </section>
      ) : null}
      {sergio?.referenceImageUrl && sergioVariant ? (
        <section style={{ display: "grid", gap: 12 }}>
          <h2>Sergio</h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <article>{frame(sergio.referenceImageUrl, "Sergio origineel")}<p>Origineel</p></article>
            <article>{frame(sergioVariant, "Sergio De Baas")}<p>De Baas</p></article>
          </div>
        </section>
      ) : null}
      <section style={{ display: "grid", gap: 12 }}>
        <h2>De vier personages</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 16 }}>
          {ORDER.map((name) => {
            const character = byName.get(name);
            const variant = name === "DESIGNER" ? designerVariant : name === "Sergio" ? sergioVariant : null;
            const src = variant || character?.referenceImageUrl || "";
            return (
              <article key={name} style={{ display: "grid", gap: 8 }}>
                <h3>{name}</h3>
                {src ? frame(src, name) : <p>Nog geen beeld.</p>}
                <p>{character?.voiceEnabled && character.voiceProfile ? "Stem gekoppeld." : "Geen stemfragment."}</p>
                {character ? <p><Link href={`/studio/app/library/personages/${character.id}`}>Origineel</Link></p> : null}
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
