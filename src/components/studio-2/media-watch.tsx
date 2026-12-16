"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "@/i18n/client";
import { StudioAccessNotice } from "@/components/studio-2/studio-access-notice";
import { studioAccessProblem, studioLoginHref, type StudioAccessProblem } from "@/lib/studio-2-access";

type Recipe = {
  title: string;
  mimeType: string;
  originalUrl: string;
  width?: number | null;
  height?: number | null;
};

export function MediaWatch({ assetId }: { assetId: string }) {
  const [locale] = useLocale();
  const english = locale === "en";
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [problem, setProblem] = useState<StudioAccessProblem | null>(null);
  const back = "/studio/app/library/media";

  useEffect(() => {
    let gone = false;
    void fetch(`/api/studio/library/media/${assetId}?edit=1`, { cache: "no-store" }).then(async (response) => {
      if (gone) return;
      if (response.status === 401) {
        window.location.assign(studioLoginHref(`${window.location.pathname}${window.location.search}`));
        return;
      }
      if (!response.ok) {
        setProblem(studioAccessProblem(response.status));
        return;
      }
      const body = (await response.json()) as Recipe;
      if (!gone) setRecipe(body);
    }).catch(() => {
      if (!gone) setProblem("failed");
    });
    return () => {
      gone = true;
    };
  }, [assetId]);

  if (problem) {
    return <StudioAccessNotice problem={problem} retryHref={`/studio/app/library/media/${assetId}`} backHref={back} />;
  }
  if (!recipe) return <p>{english ? "Loading…" : "Laden…"}</p>;
  const image = recipe.mimeType.startsWith("image/");
  const ratio = recipe.width && recipe.height ? recipe.width / recipe.height : undefined;
  const rememberRatio = (node: HTMLVideoElement | HTMLImageElement) => {
    const width = node instanceof HTMLVideoElement ? node.videoWidth : node.naturalWidth;
    const height = node instanceof HTMLVideoElement ? node.videoHeight : node.naturalHeight;
    if (width > 0 && height > 0) node.parentElement?.style.setProperty("--s2-ar", String(width / height));
  };
  return (
    <main className="s2-editor">
      <div className="s2-lib-head">
        <strong>{recipe.title}</strong>
        <Link className="s2-quiet" href={`/studio/app/library/media/${assetId}/edit`}>{english ? "Edit" : "Bewerken"}</Link>
      </div>
      <div className="s2-media-stage s2-player" style={ratio ? { ["--s2-ar" as string]: String(ratio) } : undefined}>
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- session-protected local file
          <img src={recipe.originalUrl} alt={recipe.title} onLoad={(event) => rememberRatio(event.currentTarget)} />
        ) : (
          <video src={recipe.originalUrl} controls playsInline onLoadedMetadata={(event) => rememberRatio(event.currentTarget)} />
        )}
      </div>
    </main>
  );
}
