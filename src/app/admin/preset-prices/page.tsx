import { quoteAllPresets, subscriptionYields } from "@/lib/studio-commercial-quote";
import { getAuthenticatedUser } from "@/server/auth/session";
import { canAccessAdmin } from "@/server/auth/permissions";

export default async function AdminPresetPricesPage() {
  const user = await getAuthenticatedUser();
  if (!user || !canAccessAdmin(user)) {
    return null;
  }
  const rows = quoteAllPresets();
  const yields = subscriptionYields();
  return (
    <main className="mx-auto max-w-6xl px-6 py-10 text-sm text-zinc-800">
      <h1 className="text-2xl font-semibold">Presetprijzen — beheerpreview</h1>
      <p className="mt-2 text-zinc-600">
        Deze bedragen zijn een voorstel. Ze zijn niet actief als klanttarief.
        {` ${rows.length} presets.`}
      </p>
      <ul className="mt-4 space-y-1">
        {yields.map((row) => (
          <li key={row.plan}>
            {row.plan}: €{row.grossEur} / maand, catalogus {row.publishedMonthlyHc} HC, €{row.exVatEurPerHcAtFullUse.toFixed(4)} excl. btw per HC bij volledig gebruik.
          </li>
        ))}
      </ul>
      <div className="mt-6 overflow-x-auto">
        <table className="min-w-full border-collapse text-left">
          <thead>
            <tr className="border-b">
              <th className="py-2 pr-3">Preset</th>
              <th className="py-2 pr-3">USD realistisch</th>
              <th className="py-2 pr-3">Advies HC</th>
              <th className="py-2 pr-3">Indicatie €</th>
              <th className="py-2 pr-3">Actief</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="py-2 pr-3">{row.name}</td>
                <td className="py-2 pr-3">{row.realisticUsd.toFixed(3)}</td>
                <td className="py-2 pr-3">{row.advisedHc}</td>
                <td className="py-2 pr-3">{row.indicativeEur.toFixed(2)}</td>
                <td className="py-2 pr-3">{row.active ? "ja" : "nee"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
