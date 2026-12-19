import { notFound } from "next/navigation";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { proposeCustomerRevision } from "@/lib/studio-2-customer-revision";
import { quoteStudioPromo } from "@/lib/studio-2-promo-discount";
import { deliveryQcReport } from "@/lib/studio-2-delivery-qc";
import { COMEDY_LEDGER, providerUsdToCentralHc, recommendFromProviderUsd, responsibleDiscounts } from "@/lib/studio-2-production-cost";
import { groupVideoFeed, type FeedVersion } from "@/lib/studio-2-video-feed";

export const dynamic = "force-dynamic";

const VERSIONS: FeedVersion[] = [
  {
    id: "f17",
    projectId: "tuin",
    projectName: "Alles uit eigen tuin",
    version: "4F.17",
    createdAt: "2026-12-17T16:19:00.000Z",
    status: "goedgekeurd",
    mediaUrl: "/api/studio/acceptance-media/f17-film.mp4",
    hcUsed: 0,
  },
  {
    id: "f18",
    projectId: "tuin",
    projectName: "Alles uit eigen tuin",
    version: "4F.18",
    createdAt: "2026-12-17T17:05:00.000Z",
    status: "studiovermelding",
    mediaUrl: "/api/studio/acceptance-media/f18-film.mp4",
    hcUsed: 0,
  },
];

export default function CustomerRoutePage() {
  if (!localCreativeFixtureEnabled()) notFound();
  const feed = groupVideoFeed(VERSIONS);
  const revision = proposeCustomerRevision("Mijn broek verandert, de muziek is te hard en het logo moet groter.");
  const internal = recommendFromProviderUsd(COMEDY_LEDGER.keptUsd);
  const central = providerUsdToCentralHc(COMEDY_LEDGER.keptUsd);
  const promo = quoteStudioPromo({ originalHc: central.hc, percent: 10, providerHc: null });
  const margins = responsibleDiscounts();
  const qc = deliveryQcReport();
  return (
    <main className="mx-auto max-w-3xl space-y-10 px-4 py-8">
      <header className="space-y-2">
        <p className="text-sm"><a href="/studio/app/research/comedy/beoordeling">Terug naar de film</a></p>
        <h1 className="text-3xl font-semibold">Klantroute, lokaal voorbeeld</h1>
        <p>Dit is een oefening met de comedy. Er is geen klantproject aangemaakt, geen HC gereserveerd en geen provider gebeld.</p>
      </header>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Feed</h2>
        {feed.map((group) => (
          <article key={group.projectId} className="space-y-3 rounded-2xl border border-white/15 p-4">
            <h3 className="text-xl font-semibold">{group.projectName}</h3>
            <p>{group.latest.version} · {group.latest.status}</p>
            {group.latest.mediaUrl ? (
              <video className="w-full rounded-lg bg-black" controls playsInline preload="none" src={group.latest.mediaUrl} />
            ) : null}
            <p className="text-sm">Eerdere versies: {group.earlier.map((version) => version.version).join(", ") || "geen"}</p>
            <p>Wat wil je aanpassen aan deze video?</p>
          </article>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">Wijziging uit gewone taal</h2>
        <p>{revision.summary}</p>
        <ul className="list-disc space-y-1 pl-5">
          {revision.actions.map((action) => (
            <li key={action.text}>{action.text} — {action.category}, lokaal: {action.local ? "ja" : "nee"}</li>
          ))}
        </ul>
        <p>HC gereserveerd: {revision.hcReserved}. Voorwaarden actief: nee.</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-2xl font-semibold">Promokorting, nog uit</h2>
        <p>Centrale packprijs: {central.hc} HC, ongeveer €{central.eur.toFixed(2)}. De oude telling van {internal.hc} HC en €{internal.eur.toFixed(2)} gebruikt de interne credit van $0,005 en is geen klantprijs. Voorbeeld bij 10 procent: {promo.originalHc} HC wordt {promo.finalHc} HC. De korting is niet geactiveerd.</p>
        <p>Hoogste voorbereide stap bij 40 procent bijdrage op de bekende providerkost: {margins.at40} procent. Bij 50 procent: {margins.at50} procent.</p>
        <p>Onbekend in het kostenbestand: opslag, betaalkosten, btw, affiliate en arbeid.</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-2xl font-semibold">Controle voor levering</h2>
        <ul className="list-disc space-y-1 pl-5">
          {qc.items.map((item) => (
            <li key={item.id}>{item.label}: {item.level}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}
