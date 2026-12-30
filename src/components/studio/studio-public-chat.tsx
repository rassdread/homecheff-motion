"use client";

import Link from "next/link";
import { useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useActiveTranslator, useLocale } from "@/i18n/client";
import { setActiveLocale } from "@/i18n";
import {
  STUDIO_AI_HOME_INSPIRATION,
  STUDIO_AI_HOME_INSPIRATION_PRIMARY_COUNT,
} from "@/lib/studio-ai-home-inspiration";
import {
  STUDIO_PUBLIC_CHAT_MAX_MESSAGE,
  STUDIO_PUBLIC_CHAT_RETURN_TO,
  storePublicChatDraft,
} from "@/lib/studio-public-chat-handoff";

export function StudioPublicChat() {
  const [locale] = useLocale();
  const en = locale === "en";
  const t = useActiveTranslator();
  const router = useRouter();
  const inputId = useId();
  const inputHintId = useId();
  const [input, setInput] = useState("");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState(false);
  const authHeading = useRef<HTMLHeadingElement>(null);

  function prepare(message: string) {
    const prompt = message.trim().slice(0, STUDIO_PUBLIC_CHAT_MAX_MESSAGE);
    if (!prompt) return;
    setInput(prompt);
    setDraft(prompt);
    setError(false);
    requestAnimationFrame(() => authHeading.current?.focus());
  }

  function continueInStudio(path: "/signup" | "/login") {
    if (!draft) return;
    try {
      storePublicChatDraft(window.sessionStorage, { prompt: draft, locale });
    } catch {
      setError(true);
      return;
    }
    setActiveLocale(locale, { persist: true });
    router.push(`${path}?next=${encodeURIComponent(STUDIO_PUBLIC_CHAT_RETURN_TO)}`);
  }

  return (
    <section
      id="studio-public-chat"
      aria-labelledby={`${inputId}-heading`}
      className="mt-5 space-y-3 rounded-2xl border border-white/25 bg-zinc-950/85 p-4 text-white shadow-xl sm:p-5"
      data-testid="studio-public-chat"
    >
      <h2 id={`${inputId}-heading`} className="text-lg font-semibold">
        {en ? "What do you want to make?" : "Wat wil je maken?"}
      </h2>
      <p id={inputHintId} className="text-sm text-zinc-300">
        {en
          ? "Describe your idea or choose a preset. Sign in to see a proposal and its price in HC before you approve."
          : "Beschrijf je idee of kies een preset. Log in om je voorstel en de prijs in HC te zien vóór je akkoord gaat."}
      </p>
      {draft ? (
        <div className="space-y-2 rounded-xl bg-white/10 p-3" data-testid="studio-public-chat-auth">
          <h3 ref={authHeading} tabIndex={-1} className="font-semibold">
            {en ? "Continue with your idea" : "Ga verder met je idee"}
          </h3>
          <p className="whitespace-pre-wrap break-words text-sm text-zinc-200">{draft}</p>
          <p className="text-sm text-zinc-300">
            {en ? "Use the same tab to resume after signing in. Nothing starts or costs HC yet." : "Ga verder in hetzelfde tabblad. Er start nog niets en er wordt geen HC afgeschreven."}
          </p>
          <div className="flex flex-wrap gap-x-4">
            <button type="button" onClick={() => continueInStudio("/signup")} className="min-h-11 text-left text-sm font-semibold text-[#a5e3d2] underline">
              {en ? "Create a free account" : "Maak een gratis account"}
            </button>
            <button type="button" onClick={() => continueInStudio("/login")} className="min-h-11 text-sm text-zinc-200 underline">
              {en ? "Sign in" : "Inloggen"}
            </button>
            <button type="button" onClick={() => { setDraft(""); setError(false); }} className="min-h-11 text-sm text-zinc-200 underline">
              {en ? "Edit idea" : "Pas je idee aan"}
            </button>
          </div>
        </div>
      ) : (
        <form className="space-y-2" onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          prepare(input);
        }}>
          <label className="sr-only" htmlFor={inputId}>{en ? "Your idea" : "Jouw idee"}</label>
          <textarea
            id={inputId}
            aria-describedby={inputHintId}
            className="w-full resize-y rounded-xl border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5eb8e8]"
            value={input}
            maxLength={STUDIO_PUBLIC_CHAT_MAX_MESSAGE}
            rows={2}
            placeholder={en ? "For example: a short video for my shop" : "Bijvoorbeeld: een korte video voor mijn winkel"}
            onChange={(event) => setInput(event.target.value)}
          />
          <button type="submit" disabled={!input.trim()} className="min-h-11 rounded-full bg-[#a5e3d2] px-4 text-sm font-semibold text-zinc-950 disabled:opacity-50">
            {en ? "Send" : "Stuur"}
          </button>
        </form>
      )}
      {!draft ? (
        <ul aria-label={en ? "Ideas to try" : "Ideeën om te proberen"} className="flex flex-wrap gap-2">
          {STUDIO_AI_HOME_INSPIRATION.slice(0, STUDIO_AI_HOME_INSPIRATION_PRIMARY_COUNT).map((preset) => (
            <li key={preset.id}>
              <button
                type="button"
                onClick={() => prepare(t(preset.prefillKey))}
                className="min-h-11 rounded-full border border-white/25 px-3 text-sm text-zinc-100 hover:bg-white/10"
              >
                {t(preset.titleKey)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <ul className="space-y-1 border-t border-white/15 pt-3 text-sm text-zinc-200">
        <li>{en ? "See the HC price before you approve. No subscription required." : "Zie de prijs in HC vóór je akkoord gaat. Geen verplicht abonnement."}</li>
        <li>{en ? "Purchased credits remain available under the applicable terms." : "Gekochte credits blijven behouden volgens de geldende voorwaarden."}</li>
        <li>{en ? "No paid generation starts without your approval." : "Er start geen betaalde generatie zonder jouw akkoord."}</li>
        <li>{en ? "Reuse existing material. Revisions that only need local edits can cost 0 HC." : "Hergebruik bestaand materiaal. Revisies die alleen een lokale bewerking vragen, kunnen 0 HC kosten."}</li>
        <li>{en ? "Productions stay private." : "Producties blijven privé."}</li>
        <li><Link href={`/pricing?lang=${locale}`} prefetch={false} className="font-semibold text-[#a5e3d2] underline">{en ? "See packs and credit terms" : "Bekijk pakketten en creditvoorwaarden"}</Link></li>
      </ul>
      {error ? (
        <p role="alert" className="text-sm text-amber-200">
          {en ? "This browser could not save your draft. Copy your idea before leaving this page." : "Deze browser kon je concept niet bewaren. Kopieer je idee voordat je deze pagina verlaat."}
        </p>
      ) : null}
    </section>
  );
}
