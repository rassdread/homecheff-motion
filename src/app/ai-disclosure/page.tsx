import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "AI disclosure | HomeCheff Studio",
  description:
    "How HomeCheff Studio uses AI for images, video, voice and music. LEGAL_REVIEW_RECOMMENDED.",
  robots: { index: true, follow: true },
};

export default function StudioAiDisclosurePage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12 text-zinc-800">
      <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
        LEGAL_REVIEW_RECOMMENDED — operational product notice
      </p>
      <h1 className="mt-2 text-3xl font-semibold text-zinc-900">AI disclosure — HomeCheff Studio</h1>
      <p className="mt-4 text-sm leading-relaxed text-zinc-600">
        HomeCheff Studio is operated under the HomeCheff brand by <strong>Arrias Beheer B.V.</strong>
        Studio can use AI providers to prepare images, motion, voices, music and subtitles. A finished
        file is not automatically approved. Uncertain checks stay uncertain until a person reviews them.
      </p>
      <section className="mt-10 space-y-3">
        <h2 className="text-xl font-semibold">What customers should know</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed">
          <li>Generated pictures, voices and music can contain mistakes.</li>
          <li>A customer may only upload faces, voices and music they have rights to use.</li>
          <li>Paid AI chat stays off until a paid subscription and a separately approved chat budget exist.</li>
          <li>The free Basic assistant can explain templates, uploads and price indications without a paid model call.</li>
          <li>Automatic quality checks can find mistakes and can also miss mistakes. An uncertain check is not an automatic pass.</li>
          <li>Customers choose whether Studio only reports problems or may try limited repairs inside a confirmed maximum.</li>
          <li>A price indication can change with the chosen production, repairs and retries. Extra paid work stays inside the confirmed maximum.</li>
          <li>Changing existing text, subtitles, music volume or scene order does not start a new paid provider generation.</li>
          <li>Commercial publication of a production still depends on the rights of the chosen voice and music.</li>
          <li>HomeCheff does not publish customer productions on social media from this Studio.</li>
        </ul>
        <p className="text-sm text-amber-900">
          AI_IP_COUNSEL_REVIEW_REQUIRED: jurisdiction-specific AI IP, likeness and voice rights.
        </p>
      </section>
      <nav className="mt-12 flex flex-wrap gap-4 border-t border-zinc-200 pt-6 text-sm">
        <Link href="/privacy" className="underline">Privacy</Link>
        <Link href="/terms" className="underline">Terms</Link>
        <Link href="/help" className="underline">Help</Link>
      </nav>
    </main>
  );
}
