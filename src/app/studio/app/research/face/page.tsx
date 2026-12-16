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
      <p className="text-sm text-zinc-600">Bovenaan staat de gereedstaande test: CHEFF spreekt de bestaande zin, Rasta blijft in beeld. Er is nog niets naar een provider gestuurd. Deze pagina is niet openbaar.</p>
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
