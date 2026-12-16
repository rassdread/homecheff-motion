"use client";

import { useLocale } from "@/i18n/client";
import { studioAccessCopy, studioLoginHref, type StudioAccessProblem } from "@/lib/studio-2-access";

export function StudioAccessNotice({
  problem,
  retryHref,
  backHref,
}: {
  problem: StudioAccessProblem;
  retryHref?: string;
  backHref: string;
}) {
  const [locale] = useLocale();
  const english = locale === "en";
  const copy = studioAccessCopy(problem, english);
  const here = typeof window === "undefined" ? backHref : `${window.location.pathname}${window.location.search}`;
  return (
    <section className="s2-stack">
      <h1>{copy.title}</h1>
      <p>{copy.body}</p>
      <div className="s2-actions">
        {problem === "auth" ? <a className="s2-primary" href={studioLoginHref(here)}>{english ? "Sign in" : "Inloggen"}</a> : null}
        {retryHref ? <a className="s2-quiet" href={retryHref}>{english ? "Try again" : "Opnieuw proberen"}</a> : null}
        <a className="s2-quiet" href={backHref}>{english ? "Back" : "Terug"}</a>
      </div>
    </section>
  );
}
