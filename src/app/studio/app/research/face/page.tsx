import { notFound } from "next/navigation";
import { FacialAcceptanceCompare } from "@/components/studio-2/facial-acceptance-compare";
import { cheffNeutralMasterRequest, imageEditCommercialDecision, sheetCellPixels } from "@/lib/forward-production-plan";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";

export const dynamic = "force-dynamic";

export default function FacialResearchPage() {
  if (!localCreativeFixtureEnabled()) notFound();
  const proposal = cheffNeutralMasterRequest();
  const decision = imageEditCommercialDecision();
  const cells = sheetCellPixels({ sheetWidth: 1024, sheetHeight: 1536, cols: 5, rows: 9, targetWidth: 362, targetHeight: 520 });
  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">Gezichtsvergelijking</h1>
      <p className="text-sm text-zinc-600">De portretten in Montage v3 blijven de lipsyncreferentie. De teruggeplakte mond blijft afgekeurd. De nieuwe fragmenten volgen Rasta en CHEFF apart en zetten het originele gezicht terug. Dat is nog geen nieuwe lipsync. Deze pagina is niet openbaar.</p>
      <section className="space-y-2 rounded-xl border border-zinc-200 p-4 text-sm">
        <h2 className="font-semibold">Voorgestelde CHEFF-animatiebasis, nog niet uitgevoerd</h2>
        <p>Bron: {proposal.source}</p>
        <p>{proposal.prompt}</p>
        <p>Bewerking: {proposal.operation}. Uitvoerbaar: nee. Vervangt de identiteit: nee.</p>
        <p>{decision.minimumDecision}</p>
        <p>Een blad van 5 bij 9 op 1024×1536 geeft ongeveer {cells.cellWidth}×{cells.cellHeight} pixels per vak. Dat is te klein voor deze close-up.</p>
      </section>
      <FacialAcceptanceCompare />
    </main>
  );
}
