import { lampReferencePlan, LAMP_REFERENCES, RECOMMENDED_REMOVAL } from "@/lib/studio-2-references";

const pieces = [
  ["Tuinfragment", "/api/studio/gemini-opening?file=references/garden-environment.jpg", "Geen volledige tuin. Geen wietplanten. Wel een collage."],
  ["Rasta", "/api/studio/gemini-opening?file=references/rasta-identity.jpg", "Identiteit bruikbaar. Achtergrond en pose nog niet."],
  ["CHEFF", "/api/studio/gemini-opening?file=references/cheff-identity.jpg", "Volledige master. Nog niet vrijstaand."],
  ["Houding met gieter", "/api/studio/gemini-opening?file=scene.png", "Staat in de afgekeurde foto. Niet losgemaakt."],
  ["Plant", "", "Ontbreekt. De oude plantenlaag is afgekeurd."],
  ["Gieter apart", "", "Ontbreekt als los voorwerp. Alleen zichtbaar in de foto hierboven."],
];

export default function ReferenceReviewPage() {
  const plan = lampReferencePlan();
  return (
    <main style={{ padding: 24, maxWidth: 1100 }}>
      <h1>Referenties voor deze scène</h1>
      <p>{plan.brief}</p>
      <p>Voorgestelde route: één tuin en één plant nieuw maken, Rasta, CHEFF en de gieterhouding vrijmaken, daarna vijf planten lokaal plaatsen. Voor deze personages is segmentatie met het bestaande Gemini-model voorbereid. Alleen de 1K-uitvoer daarvan is {plan.segmentationOutputFloorUsd.toFixed(4)} dollar voor drie beelden. Invoer en thinking zijn nog onbekend. Voor een echte productfoto blijft Bria RMBG 3.0 de goedkoopste aparte vrijmaker, {RECOMMENDED_REMOVAL.usdPerImage.toFixed(3)} dollar per beeld. Er wordt niets besteld.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        {pieces.map(([title, src, note]) => (
          <article key={title}>
            {src ? <a href={src}><img src={src} alt={title} style={{ width: "100%" }} /></a> : <p>Nog geen bestand</p>}
            <strong>{title}</strong>
            <p>{note}</p>
          </article>
        ))}
      </div>
      <h2>Vijf geplaatste planten</h2>
      <p>De technische opstelling telt vijf vormen. Dat is geen foto en geen professioneel eindbeeld. <a href="/api/studio/local-composition?file=objects.png">Vijf vormen apart</a></p>
      <p><a href="/api/studio/local-composition?file=concept.png"><img src="/api/studio/local-composition?file=concept.png" alt="Technische compositie" style={{ width: "min(100%, 280px)" }} /></a></p>
      <h2>Ontbrekend en voorgestelde afwerking</h2>
      <p>Nog nodig: één volledige tuin, één plant, en het vrijmaken van Rasta, CHEFF en de gieterhouding. Daarna plaatst Studio vijf planten lokaal. Een laatste generatie mag het aantal niet opnieuw veranderen.</p>
      <p>Voor echte productfoto’s is de goedkoopste aparte vrijmaker Bria RMBG 3.0, $0,018 per beeld. Voor deze personages is segmentatie met het bestaande Gemini-model de voorgestelde route. Alleen de 1K-uitvoer daarvan is $0,0336 per beeld. Invoer en thinking zijn nog onbekend. Drie vrijmakingen via Bria: {plan.removalUsd.toFixed(3)} dollar. Drie Gemini-uitvoeren zonder invoer: {plan.segmentationOutputFloorUsd.toFixed(4)} dollar. Niets hiervan is besteld.</p>
      <p>Voorbereide aanvragen: {plan.preparedRequests}. Tuin en plant zijn generaties. De drie personagebeelden zijn vrijmakingen.</p>
      <h2>Status per bestand</h2>
      <ul>
        {LAMP_REFERENCES.map((item) => <li key={item.assetId}>{item.assetId}: {item.status}. {item.note}</li>)}
      </ul>
      <p><a href="/studio/app/vergelijking">Vergelijking</a> · <a href="/studio/app/bewerken">Testconcept</a> · <a href="/studio/app/scenarios">Andere klanten</a> · <a href="/studio/app/proposal">Klantvoorstel</a></p>
    </main>
  );
}
