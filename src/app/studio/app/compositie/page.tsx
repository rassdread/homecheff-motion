const base = "/api/studio/local-composition?file=";

const shots = [
  ["concept.png", "Lokale opstelling. Dit is geen foto."],
  ["objects.png", "Vijf tijdelijke planten, apart"],
  ["marks.png", "Vijf markeringen op de geplaatste objecten"],
  ["height.png", "Rode lijn is de geplande schouderhoogte"],
  ["interaction.png", "De voorste plant staat bij Rasta"],
  ["phone.png", "Telefoonformaat"],
  ["other-product.png", "Ander product, dezelfde logica"],
];

export default function CompositionPage() {
  return (
    <main style={{ padding: 24, maxWidth: 1100 }}>
      <h1>Lokale opstelling</h1>
      <p>Dit is een technische opstelling. Er is geen nieuwe afbeelding besteld. De planten zijn tijdelijke vormen. De personen komen uit de bestaande masters en houden nog de studiopose.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        {shots.map(([file, label]) => (
          <a key={file} href={`${base}${file}`}>
            <img src={`${base}${file}`} alt={label} style={{ width: "100%" }} />
            <span>{label}</span>
          </a>
        ))}
      </div>
      <h2>Personagelagen</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        <a href={`${base}rasta-cut.png`}><img src={`${base}rasta-cut.png`} alt="Rasta uitgesneden" style={{ width: "100%" }} /><span>Rasta, uitgesneden</span></a>
        <a href={`${base}cheff-cut.png`}><img src={`${base}cheff-cut.png`} alt="CHEFF uitgesneden" style={{ width: "100%" }} /><span>CHEFF, uitgesneden</span></a>
      </div>
      <p><a href={`${base}dry-run.json`}>Droog verzoek, niet verstuurd</a> · <a href="/studio/app/vergelijking">Vergelijking</a> · <a href="/studio/app/proposal">Klantchat</a></p>
    </main>
  );
}
