import type { Metadata } from "next";
import Link from "next/link";
import { PublicReadablePage } from "@/components/seo/public-readable-page";

export const metadata: Metadata = {
  title: { absolute: "Voorbeelden | HomeCheff Studio" },
  description: "Openbare voorbeelden van HomeCheff Studio. Privéproducties blijven privé tot rechten en vrijgave zijn vastgesteld.",
  alternates: {
    canonical: "/voorbeelden",
    languages: { "x-default": "/voorbeelden", nl: "/voorbeelden", "nl-NL": "/voorbeelden", en: "/voorbeelden" },
  },
};

const PREPARED = [
  { title: "Alles uit eigen tuin", status: "Voorbereid. Nog niet openbaar vrijgegeven." },
  { title: "Onder de lampen", status: "Voorbereid. Nog niet openbaar vrijgegeven." },
  { title: "O Dennenboom", status: "Kerstspecial. Alleen openbaar na vastgestelde rechten en vrijgave." },
];

export default function VoorbeeldenPage() {
  return (
    <PublicReadablePage>
      <h1 className="text-3xl font-semibold text-zinc-900">Voorbeelden</h1>
      <p className="mt-4 text-sm leading-relaxed">
        Deze pagina toont alleen producties die openbaar zijn vrijgegeven. Er staan nu geen openbare films online.
        Persoonlijke reviewlinks, privébestanden en ongepubliceerde afleveringen blijven buiten deze pagina.
      </p>
      <ul className="mt-6 space-y-3 text-sm">
        {PREPARED.map((item) => (
          <li key={item.title} className="rounded border border-zinc-200 p-4">
            <strong>{item.title}</strong>
            <p className="mt-1 text-zinc-600">{item.status}</p>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-sm">
        <Link href="/ai-video-maken" className="underline">Zelf een video maken</Link>
      </p>
    </PublicReadablePage>
  );
}
