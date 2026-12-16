import Image from "next/image";
import { notFound } from "next/navigation";
import { FacialAcceptanceCompare } from "@/components/studio-2/facial-acceptance-compare";
import { brandMasterRequests } from "@/lib/brand-character-masters";
import { cheffNeutralMasterRequest, imageEditCommercialDecision, sheetCellPixels } from "@/lib/forward-production-plan";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";

export const dynamic = "force-dynamic";

export default function FacialResearchPage() {
  if (!localCreativeFixtureEnabled()) notFound();
  const masters = brandMasterRequests();
  const proposal = cheffNeutralMasterRequest();
  const decision = imageEditCommercialDecision();
  const cells = sheetCellPixels({ sheetWidth: 1024, sheetHeight: 1536, cols: 5, rows: 9, targetWidth: 362, targetHeight: 520 });
  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">Gezichtsvergelijking</h1>
      <p className="text-sm text-zinc-600">Bovenaan staan de genormaliseerde tuinvideo en de Sync-uitvoer naast elkaar. Daaronder staan de bestaande portretten, het mutsje en de gevonden mondstanden. Deze pagina is niet openbaar.</p>
      <section className="space-y-3 text-sm">
        <h2 className="font-semibold">Bestaande beelden, zonder nieuwe generatie</h2>
        <p>De portretdialogen zijn close-ups van 1080×1920 op 30 beelden per seconde. De mond verandert tussen de twee CHEFF-beelden en tussen de twee Rasta-beelden. De bestanden zelf noemen geen provider. De bestaande praatfoto-route is Sonic, model zf-kbot/sonic, op een stilstaand portret plus de bestaande stem.</p>
        <p>Een natuurlijk gesloten mond is in deze beelden niet gevonden. De open glimlach staat ook op de portretten die wél bewegen, dus die glimlach is nog geen bewezen oorzaak van de stille Sync-uitvoer.</p>
        <p>Het kleine koksmutsje zit al in het eerste tuinbeeld, in Rasta’s dreadlocks. Het zit niet in het haar van het Rasta-portret. Een lokale correctie is niet als schoon herstel gepubliceerd.</p>
        <div className="grid gap-4 md:grid-cols-2">
          {([
            ["f4l-cheff-a.png", "CHEFF-portret, eerdere mond", 1080, 1920],
            ["f4l-cheff-b.png", "CHEFF-portret, latere mond", 1080, 1920],
            ["f4l-rasta-a.png", "Rasta-portret, eerdere mond", 1080, 1920],
            ["f4l-rasta-b.png", "Rasta-portret, latere mond", 1080, 1920],
            ["f4l-garden.png", "Eerste tuinbeeld met het mutsje", 782, 1174],
            ["f4l-hat.png", "Uitsnede van het mutsje", 220, 180],
            ["f4l-rasta-solo.png", "Later Rasta-beeld zonder dat haaraccessoire", 1080, 1920],
          ] as const).map(([name, title, width, height]) => (
            <figure key={name}>
              <Image src={`/api/studio/acceptance-media/${name}`} alt={title} width={width} height={height} unoptimized className="h-auto w-full rounded-xl bg-black" />
              <figcaption className="mt-1">{title}</figcaption>
            </figure>
          ))}
        </div>
        <p>
          <a href="/api/studio/acceptance-media/f4g-cheff-reference.mp4">CHEFF-portretdialoog</a>
          {" · "}
          <a href="/api/studio/acceptance-media/f4g-rasta-reference.mp4">Rasta-portretdialoog</a>
          {" · "}
          <a href="/api/studio/acceptance-media/f4k-sync.mp4">Sync-uitvoer</a>
          {" · "}
          <a href="/api/studio/acceptance-media/montage-v3.mp4">Montage v3</a>
        </p>
      </section>
      <section className="space-y-3 text-sm">
        <h2 className="font-semibold">Voorgestelde bronnen voor de eerste twee masters</h2>
        <p>Deze stills gaan mee als bron. Er is nog niets gegenereerd. De kleding van Rasta is een voorstel en is niet vastgelegd. Het koksmuts-icoon op de borstzak en het mutsje in het haar worden in de nieuwe master verwijderd, niet overgenomen.</p>
        <div className="grid gap-4 md:grid-cols-2">
          {([
            ["f4m-cheff-face.png", "CHEFF-gezicht, bron voor de neutrale master", 1080, 1180],
            ["f4m-rasta-face.png", "Rasta-gezicht, bron voor de neutrale master", 1080, 1100],
            ["f4m-rasta-outfit.png", "Rasta-kledingvoorstel uit Montage v2, nog niet vastgelegd", 1080, 1920],
            ["f4l-garden.png", "Tuinplaat, niet hergebruiken als eindbeeld", 782, 1174],
          ] as const).map(([name, title, width, height]) => (
            <figure key={name}>
              <Image src={`/api/studio/acceptance-media/${name}`} alt={title} width={width} height={height} unoptimized className="h-auto w-full rounded-xl bg-black" />
              <figcaption className="mt-1">{title}</figcaption>
            </figure>
          ))}
        </div>
        <p>Model: {masters.cheff.model}. Route: {masters.cheff.endpoint}. Formaat: {masters.cheff.size}. Kwaliteit: {masters.cheff.quality}. Klantprijs: geen. Boeken als beeldgeneratie: nee.</p>
        <p>{masters.cheff.prompt}</p>
        <p>{masters.rasta.prompt}</p>
        <p>De beeldgids toont één rekenvoorbeeld van $0,02472 aan uitvoertokens voor een vierkant beeld van 1024. Dat is niet de prijs van deze portretbewerking. Invoertokens van het bronbeeld staan daar niet bij.</p>
      </section>
      <details className="rounded-xl border border-zinc-200 p-4 text-sm">
        <summary className="cursor-pointer font-medium">Eerder voorstel voor een CHEFF-basis</summary>
        <div className="mt-3 space-y-2">
        <h2 className="font-semibold">Voorgestelde CHEFF-animatiebasis, nog niet uitgevoerd</h2>
        <p>Bron: {proposal.source}</p>
        <p>{proposal.prompt}</p>
        <p>Bewerking: {proposal.operation}. Uitvoerbaar: nee. Vervangt de identiteit: nee.</p>
        <p>{decision.minimumDecision}</p>
        <p>Een blad van 5 bij 9 op 1024×1536 geeft ongeveer {cells.cellWidth}×{cells.cellHeight} pixels per vak. Dat is te klein voor deze close-up.</p>
        </div>
      </details>
      <FacialAcceptanceCompare />
    </main>
  );
}
