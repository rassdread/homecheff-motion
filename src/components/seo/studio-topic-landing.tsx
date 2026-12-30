import Link from "next/link";
import { PublicReadablePage } from "@/components/seo/public-readable-page";

export function StudioTopicLanding(props: {
  title: string;
  intro: string;
  example: string;
  input: string;
  steps: string[];
  limits: string;
  cost: string;
  included: string;
  presetHref: string;
  presetLabel: string;
  faqs: Array<{ q: string; a: string }>;
  lang?: "nl" | "en";
}) {
  const en = props.lang === "en";
  const locale = props.lang ?? "nl";
  return (
    <PublicReadablePage lang={locale}>
      <h1 className="text-3xl font-semibold text-zinc-900">{props.title}</h1>
      <p className="mt-4 text-sm leading-relaxed">{props.intro}</p>
      <h2 className="mt-8 text-xl font-semibold">{en ? "Example" : "Voorbeeld"}</h2>
      <p className="mt-2 text-sm leading-relaxed">{props.example}</p>
      <h2 className="mt-8 text-xl font-semibold">{en ? "What you need" : "Benodigde invoer"}</h2>
      <p className="mt-2 text-sm leading-relaxed">{props.input}</p>
      <h2 className="mt-8 text-xl font-semibold">{en ? "Steps" : "Stappen"}</h2>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
        {props.steps.map((step) => <li key={step}>{step}</li>)}
      </ol>
      <h2 className="mt-8 text-xl font-semibold">{en ? "Limits" : "Mogelijkheden en beperkingen"}</h2>
      <p className="mt-2 text-sm leading-relaxed">{props.limits}</p>
      <h2 className="mt-8 text-xl font-semibold">{en ? "Cost" : "Kosten"}</h2>
      <p className="mt-2 text-sm leading-relaxed">{props.cost}</p>
      <h2 className="mt-8 text-xl font-semibold">{en ? "Included" : "Inbegrepen"}</h2>
      <p className="mt-2 text-sm leading-relaxed">{props.included}</p>
      <p className="mt-6">
        <Link className="underline" href={props.presetHref}>{props.presetLabel}</Link>
        {" · "}
        <Link className="underline" href={`/pricing?lang=${locale}`}>{en ? "Pricing" : "Prijzen"}</Link>
        {" · "}
        <Link className="underline" href={`/abonnementen?lang=${locale}`}>{en ? "Plans" : "Abonnementen"}</Link>
      </p>
      <h2 className="mt-8 text-xl font-semibold">{en ? "Questions" : "Vragen"}</h2>
      <div className="mt-3 space-y-4">
        {props.faqs.map((item) => (
          <section key={item.q}>
            <h3 className="font-semibold">{item.q}</h3>
            <p className="mt-1 text-sm leading-relaxed">{item.a}</p>
          </section>
        ))}
      </div>
    </PublicReadablePage>
  );
}
