import { DEFAULT_VIP26_SERIES_RULES, vip26SeriesPubliclyActive } from "@/lib/studio-vip26-series";

export default function Vip26SeriesAdminPage() {
  return (
    <main>
      <h1>VIP26 serie-deelname</h1>
      <p>Beheeroverzicht voor de eigenaar. De propositie blijft inactief tot een bedrijfsbesluit.</p>
      <ul>
        <li>Publiek actief: {vip26SeriesPubliclyActive() ? "ja" : "nee"}</li>
        <li>Actieve VIP26 vereist: {DEFAULT_VIP26_SERIES_RULES.requireActiveVip26 ? "ja" : "nee"}</li>
        <li>Klant-HC: geen automatische afschrijving</li>
        <li>Marketingbudget: apart</li>
        <li>Aangemelde ondernemers: nog geen live aanmeldingen in deze lokale voorbereiding</li>
        <li>Regio / categorie / referenties / toestemmingen: zichtbaar per aanvraag zodra lokale dossiers bestaan</li>
        <li>Geschikte personages en mogelijke verhaallijnen: HomeCheff houdt de creatieve regie</li>
        <li>Geplande aflevering / status / interne productiekosten / oplevering / publicatiestatus: nog niet gepland</li>
        <li>Eerste praktijkcase: aflevering 3 met Demy, referenties nog incompleet</li>
        <li>Aanvullende persoonlijke commercials blijven een latere betaalde Studio- of Growth-dienst</li>
      </ul>
    </main>
  );
}
