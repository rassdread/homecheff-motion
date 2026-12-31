"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "@/i18n/client";
import { StudioAccessNotice } from "@/components/studio-2/studio-access-notice";
import { studioAccessProblem, studioLibraryMediaEditorHref, studioLoginHref, type StudioAccessProblem } from "@/lib/studio-2-access";
import { customerLibraryMediaUrl } from "@/lib/studio-media-classification";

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
  const mediaUrl = customerLibraryMediaUrl(assetId);

  useEffect(() => {
    let gone = false;
    void fetch(`${mediaUrl}?edit=1`, { cache: "no-store" }).then(async (response) => {
      if (gone) return;
      if (response.status === 401) {
        window.location.assign(studioLoginHref(`${window.location.pathname}${window.location.search}`));
        return;
      }
      if (!response.ok) {
        const file = await fetch(mediaUrl, { method: "HEAD", cache: "no-store" });
        if (gone) return;
        if (file.status === 401) {
          window.location.assign(studioLoginHref(`${window.location.pathname}${window.location.search}`));
          return;
        }
        if (!file.ok) {
          setProblem(studioAccessProblem(file.status === 404 ? response.status : file.status));
          return;
        }
        const mimeType = file.headers.get("content-type") || "application/octet-stream";
        const disposition = file.headers.get("content-disposition") || "";
        const named = /filename\*?=(?:UTF-8''|")?([^\";]+)/i.exec(disposition)?.[1];
        if (!gone) {
          setRecipe({
            title: named ? decodeURIComponent(named.replace(/"/g, "")) : assetId,
            mimeType,
            originalUrl: mediaUrl,
          });
        }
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
  }, [assetId, mediaUrl]);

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
        <Link className="s2-quiet" href={studioLibraryMediaEditorHref(assetId)}>{english ? "Edit" : "Bewerken"}</Link>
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
