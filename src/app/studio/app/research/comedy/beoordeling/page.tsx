import { notFound } from "next/navigation";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";

export const dynamic = "force-dynamic";

const version = "4f19";

function Player({ src, label }: { src: string; label: string }) {
  return (
    <figure className="space-y-2">
      <figcaption className="text-lg font-semibold">{label}</figcaption>
      <video className="mx-auto max-h-[78vh] w-full rounded-lg bg-black" controls playsInline preload="none" data-compare="1" src={`${src}?v=${version}`} />
    </figure>
  );
}

export default function ComedyReviewPage() {
  if (!localCreativeFixtureEnabled()) notFound();
  return (
    <main className="mx-auto max-w-5xl space-y-16 px-4 py-8">
      <header className="space-y-2">
        <p className="text-sm"><a href="/studio/app/research/comedy">Terug naar het productieoverzicht</a> · <a href="/studio/app/research/klantroute">Klantroute</a></p>
        <h1 className="text-3xl font-semibold">Alles uit eigen tuin</h1>
        <p className="text-lg">Versie 4F.19. Dezelfde film als 4F.17, met de Studio-vermelding linksboven.</p>
      </header>

      <section className="space-y-6">
        <h2 className="text-2xl font-semibold">4F.17, 4F.18 en 4F.19</h2>
        <div className="grid gap-6 md:grid-cols-3">
          <Player src="/api/studio/acceptance-media/f17-film.mp4" label="4F.17, zonder vermelding" />
          <Player src="/api/studio/acceptance-media/f18-film.mp4" label="4F.18, vermelding op de kleding" />
          <Player src="/api/studio/acceptance-media/f19-film.mp4" label="4F.19, vermelding linksboven" />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <img className="w-full rounded-lg" alt="CHEFF in close-up met de vermelding op de muts" src={`/api/studio/acceptance-media/f19-cheff.jpg?v=${version}`} />
          <img className="w-full rounded-lg" alt="Dansende Rasta met de vermelding in de lucht" src={`/api/studio/acceptance-media/f19-rasta.jpg?v=${version}`} />
          <img className="w-full rounded-lg" alt="Sergio tijdens zijn zin" src={`/api/studio/acceptance-media/f19-sergio.jpg?v=${version}`} />
          <img className="w-full rounded-lg" alt="De gezamenlijke einddans" src={`/api/studio/acceptance-media/f19-dans.jpg?v=${version}`} />
          <img className="w-full rounded-lg" alt="De overgang naar de eindcompositie" src={`/api/studio/acceptance-media/f19-overgang.jpg?v=${version}`} />
          <img className="w-full rounded-lg" alt="De eindcompositie zonder Studio-vermelding" src={`/api/studio/acceptance-media/f19-eind.jpg?v=${version}`} />
        </div>
        <p><a href="/api/studio/acceptance-media/f19-film.mp4?download=1">Download de volledige 4F.19-export</a></p>
      </section>

      <section className="space-y-6">
        <h2 className="text-2xl font-semibold">4F.16 en 4F.17</h2>
        <p>De dans, de stemmen en de muziek zijn gelijk. Alleen de plaats en de scherpte van het beeldmerk zijn anders.</p>
        <div className="grid gap-6 md:grid-cols-2">
          <img className="w-full rounded-lg" alt="Eindframe van 4F.16, logo op de kleding" src={`/api/studio/acceptance-media/f16-eindframe.jpg?v=${version}`} />
          <img className="w-full rounded-lg" alt="Eindframe van 4F.17, logo in de lucht" src={`/api/studio/acceptance-media/f17-eindframe.jpg?v=${version}`} />
          <Player src="/api/studio/acceptance-media/f16-laatste-12.mp4" label="4F.16, de laatste twaalf seconden" />
          <Player src="/api/studio/acceptance-media/f17-laatste-12.mp4" label="4F.17, de laatste twaalf seconden" />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Het logo, op ware grootte</h2>
        <p>Links het bronbestand. In het midden het logo zoals 4F.16 het exporteerde. Rechts het logo van 4F.17.</p>
        <div className="flex items-end gap-8 overflow-x-auto pb-2">
          <figure className="shrink-0 space-y-2">
            <img className="h-auto w-auto max-w-none" alt="Origineel HomeCheff-beeldmerk, 1254 pixels" src={`/api/studio/acceptance-media/f17-logo-bron.png?v=${version}`} />
            <figcaption>Bron, 722×1153</figcaption>
          </figure>
          <figure className="shrink-0 space-y-2">
            <img className="h-auto w-auto max-w-none" alt="Logo zoals het in 4F.16 werd getekend" src={`/api/studio/acceptance-media/f17-logo-nu.png?v=${version}`} />
            <figcaption>4F.16, 108×168</figcaption>
          </figure>
          <figure className="shrink-0 space-y-2">
            <img className="h-auto w-auto max-w-none" alt="Logo zoals het in 4F.17 wordt getekend" src={`/api/studio/acceptance-media/f17-logo-nieuw.png?v=${version}`} />
            <figcaption>4F.17, 75×119</figcaption>
          </figure>
        </div>
      </section>

      <section className="space-y-6">
        <h2 className="text-2xl font-semibold">Oogstmand</h2>
        <p>De mand stijgt tijdens de zin. De uitsnede volgt de groenten, de handen blijven in beeld en de ondertiteling blijft op het gras.</p>
        <img className="w-full rounded-lg" alt="Oogstmand voor en na, op 0:19 en 0:20" src={`/api/studio/acceptance-media/f14-mand.png?v=${version}`} />
        <Player src="/api/studio/acceptance-media/f14-mand-oud.mp4" label="4F.13, groenten aan de bovenkant afgesneden" />
        <Player src="/api/studio/acceptance-media/f14-mand-nieuw.mp4" label="4F.14, de hele mand" />
      </section>

      <section className="space-y-6">
        <h2 className="text-2xl font-semibold">Broek van Sergio</h2>
        <p>De donkerblauwe jeans is de keuze voor deze productie. Rasta en CHEFF zijn niet meegekleurd.</p>
        <img className="w-full rounded-lg" alt="Sergio’s broek in 4F.13 en 4F.14, met tijdcodes" src={`/api/studio/acceptance-media/f14-kleding.png?v=${version}`} />
        <Player src="/api/studio/acceptance-media/f14-kleding-oud.mp4" label="4F.13, van de rug tot de einddans" />
        <Player src="/api/studio/acceptance-media/f14-kleding-nieuw.mp4" label="4F.14, dezelfde beelden in donkerblauw" />
      </section>

      <section className="space-y-6">
        <h2 className="text-2xl font-semibold">Schoon en de vorige versie</h2>
        <Player src="/api/studio/acceptance-media/f14-film.mp4" label="4F.14, ongewijzigd bewaard" />
        <Player src="/api/studio/acceptance-media/f14-schoon.mp4" label="4F.14 schoon, zonder ondertiteling en eindkaart" />
        <Player src="/api/studio/acceptance-media/f13-film.mp4" label="4F.13, ongewijzigd bewaard" />
      </section>
    </main>
  );
}
