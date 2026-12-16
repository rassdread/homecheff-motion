import { notFound } from "next/navigation";
import { FacialAcceptanceCompare } from "@/components/studio-2/facial-acceptance-compare";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";

export const dynamic = "force-dynamic";

export default function FacialResearchPage() {
  if (!localCreativeFixtureEnabled()) notFound();
  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">Gezichtsvergelijking</h1>
      <p className="text-sm text-zinc-600">Lokale proef. Deze beelden zijn niet goedgekeurd en niet openbaar.</p>
      <FacialAcceptanceCompare />
    </main>
  );
}
