"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { StudioAdvancedFeaturesToggle } from "@/components/studio/studio-advanced-features-toggle";
import { VideoPreview } from "@/components/ui/video-preview";
import {
  MotionEmptyState,
  VersionListSkeleton,
} from "@/components/ui/motion-studio-primitives";
import { VersionIntelligencePanel } from "@/components/videos/version-intelligence-panel";
import { VersionCenterComparePanel } from "@/components/videos/version-center-compare-panel";
import { DialogueProofPlayers } from "@/components/studio/dialogue-proof-players";
import { StudioVersionCenter } from "@/components/studio-2/studio-version-center";
import { useLocale } from "@/i18n/client";
import { useAuthSession } from "@/hooks/use-auth-session";
import { VersionCenterLineagePanel } from "@/components/videos/version-center-lineage-panel";
import { isStudioAiAssistantEnabled } from "@/lib/studio-ai-assistant-flag";
import { useStudioProductionUiMode } from "@/lib/studio-advanced-features";
import { useActiveTranslator } from "@/i18n/client";
import { animationProjectDownloadUrl } from "@/lib/animation-project-download";
import { brand } from "@/lib/brand";
import {
  buildVersionCenterRows,
  rowsForTab,
  tabCounts,
  versionCenterStatusLabelKey,
  versionCenterTabIntroKey,
  versionCenterTabTitleKey,
  VERSION_CENTER_SIMPLE_TABS,
  VERSION_CENTER_TABS,
  rowsForSimpleTab,
  simpleTabCounts,
  versionCenterSimpleTabIntroKey,
  type VersionCenterRow,
  type VersionCenterSimpleTab,
  type VersionCenterTab,
} from "@/lib/version-center-tabs";
import type { AnimationProjectDetailResponse } from "@/types/animation-api";

function VersionStatusBadge({ status, isDefault }: { status: string; isDefault?: boolean }) {
  const t = useActiveTranslator();
  const normalized = status.toLowerCase();
  const className =
    normalized === "completed"
      ? "bg-[#006D52]/10 text-[#006D52]"
      : normalized === "failed"
        ? "bg-red-100 text-red-900"
        : normalized === "running" || normalized === "rendering"
          ? "bg-amber-100 text-amber-900"
          : "bg-zinc-100 text-zinc-700";

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${className}`}>
        {t(versionCenterStatusLabelKey(status) as never)}
      </span>
      {isDefault ?
        <span className="rounded-md bg-[#006D52]/10 px-2 py-0.5 text-[10px] font-bold uppercase text-[#006D52]">
          {t("versions.center.defaultBadge")}
        </span>
      : null}
    </span>
  );
}

function VersionCenterRowCard({
  row,
  projectId,
  onRestored,
}: {
  row: VersionCenterRow;
  projectId: string;
  onRestored: () => void;
}) {
  const t = useActiveTranslator();
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreError, setRestoreError] = useState("");

  const restore = async () => {
    if (!row.renderVersionId || !window.confirm(t("versions.center.restoreConfirm"))) {
      return;
    }
    setRestoreBusy(true);
    setRestoreError("");
    try {
      const res = await fetch(
        `/api/instant-premium/projects/${encodeURIComponent(projectId)}/render-versions/${encodeURIComponent(row.renderVersionId)}/restore`,
        { method: "POST", credentials: "include" }
      );
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        throw new Error(json?.error ?? t("versions.center.restoreFailed"));
      }
      onRestored();
    } catch (e) {
      setRestoreError(e instanceof Error ? e.message : t("versions.center.restoreFailed"));
    } finally {
      setRestoreBusy(false);
    }
  };

  return (
    <article className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-zinc-100 sm:max-w-[240px]">
          {row.videoUrl ?
            <VideoPreview src={row.videoUrl} className="h-full w-full object-cover" />
          : (
            <div className="flex h-full items-center justify-center text-xs text-zinc-500">
              {t("versions.center.noPreview")}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="font-semibold text-zinc-900">{row.title}</h2>
            <VersionStatusBadge status={row.status} isDefault={row.isDefault} />
          </div>
          {row.createdAt ?
            <p className="mt-1 text-xs text-zinc-500">
              {new Date(row.createdAt).toLocaleString()}
            </p>
          : null}
          {row.timelinePrevHref || row.timelineNextHref ?
            <div className="mt-2 flex flex-wrap gap-2 text-[10px] font-semibold text-zinc-500">
              {row.timelinePrevHref ?
                <Link href={row.timelinePrevHref} className="text-[#0067B1] hover:underline">
                  ← {t("versions.center.timelinePrev")}
                </Link>
              : null}
              {row.timelineNextHref ?
                <Link href={row.timelineNextHref} className="text-[#0067B1] hover:underline">
                  {t("versions.center.timelineNext")} →
                </Link>
              : null}
            </div>
          : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href={row.href}
              prefetch={false}
              className="inline-flex min-h-11 items-center rounded-full border border-[#006D52]/30 bg-[#006D52]/5 px-4 text-sm font-semibold text-[#006D52] hover:bg-[#006D52]/10"
            >
              {t("versions.center.open")}
            </Link>
            {row.videoUrl ?
              <a
                href={animationProjectDownloadUrl(row.projectId, {
                  renderVersionId: row.renderVersionId,
                  languageExportId: row.languageExportId,
                  languageCode: row.languageCode,
                })}
                className="inline-flex min-h-11 items-center rounded-full border border-zinc-200 px-4 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                {t("versions.center.download")}
              </a>
            : null}
            {row.canOpenEditor ?
              <Link
                href={
                  row.kind === "full_rerender"
                    ? `/videos/${row.projectId}?openFullRerender=1`
                    : `/videos/${row.projectId}/edit-version${
                        row.renderVersionId
                          ? `?renderVersionId=${encodeURIComponent(row.renderVersionId)}`
                          : ""
                      }`
                }
                prefetch={false}
                className="inline-flex min-h-11 items-center rounded-full border border-[#0067B1]/30 px-4 text-sm font-semibold text-[#0067B1] hover:bg-[#0067B1]/5"
              >
                {t("versions.center.openEditor")}
              </Link>
            : null}
            {row.canRestore ?
              <button
                type="button"
                disabled={restoreBusy}
                onClick={() => void restore()}
                className="inline-flex min-h-11 items-center rounded-full border border-amber-300 bg-amber-50 px-4 text-sm font-semibold text-amber-950 disabled:opacity-50"
              >
                {restoreBusy ? t("button.loading") : t("versions.center.restore")}
              </button>
            : null}
          </div>
          {restoreError ?
            <p className="mt-2 text-xs text-red-700">{restoreError}</p>
          : null}
        </div>
      </div>
    </article>
  );
}

function isVersionCenterTab(value: string | null): value is VersionCenterTab {
  return value !== null && (VERSION_CENTER_TABS as string[]).includes(value);
}

function isVersionCenterSimpleTab(value: string | null): value is VersionCenterSimpleTab {
  return value !== null && (VERSION_CENTER_SIMPLE_TABS as string[]).includes(value);
}

export function VersionCenterPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const id = typeof params.id === "string" ? params.id : "";
  const t = useActiveTranslator();
  const [locale] = useLocale();
  const session = useAuthSession();
  const isAdmin = session.user?.role === "admin";
  const uiMode = useStudioProductionUiMode();
  const [detail, setDetail] = useState<AnimationProjectDetailResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const tabFromUrl = searchParams.get("tab");
  const [advancedTab, setAdvancedTab] = useState<VersionCenterTab>(() =>
    isVersionCenterTab(tabFromUrl) ? tabFromUrl : "original"
  );
  const [simpleTab, setSimpleTab] = useState<VersionCenterSimpleTab>(() =>
    isVersionCenterSimpleTab(tabFromUrl) ? tabFromUrl : "original"
  );

  const load = useCallback(async () => {
    if (!id) {
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`/api/animations/projects/${encodeURIComponent(id)}`, {
        credentials: "include",
      });
      const json = (await res.json().catch(() => null)) as AnimationProjectDetailResponse | null;
      if (!res.ok || !json) {
        throw new Error(t("versions.center.loadError"));
      }
      setDetail(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("versions.center.loadError"));
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  const rows = useMemo(() => (detail ? buildVersionCenterRows(detail) : []), [detail]);
  const advancedCounts = useMemo(() => tabCounts(rows), [rows]);
  const simpleCounts = useMemo(() => simpleTabCounts(rows), [rows]);
  const visible = useMemo(
    () =>
      uiMode === "simple"
        ? rowsForSimpleTab(rows, simpleTab)
        : rowsForTab(rows, advancedTab),
    [rows, uiMode, simpleTab, advancedTab]
  );
  const activeTabIntroKey =
    uiMode === "simple"
      ? versionCenterSimpleTabIntroKey(simpleTab)
      : versionCenterTabIntroKey(advancedTab);

  return (
    <>
      {loading ? <p>{locale === "en" ? "Loading…" : "Laden…"}</p> : null}
      {error ? <p>{error}</p> : null}
      {!loading && detail ? (
        <StudioVersionCenter
          locale={locale === "en" ? "en" : "nl"}
          projectTitle={detail.title?.trim() || (locale === "en" ? "Project" : "Project")}
          rows={rows}
          onRestored={() => void load()}
        />
      ) : null}
      {id ? <DialogueProofPlayers projectId={id} collapsed /> : null}
      {isAdmin ? (
      <details className="mt-8">
        <summary className="cursor-pointer text-sm font-semibold">{locale === "en" ? "Advanced" : "Geavanceerd"}</summary>
    <main className={`min-h-screen flex-1 ${brand.softGradientBg}`}>
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#006D52]">
              {t("versions.center.label")}
            </p>
            <h1 className="text-2xl font-bold text-zinc-900">{t("versions.center.title")}</h1>
            {detail?.title ?
              <p className="mt-1 text-sm text-zinc-600">{detail.title}</p>
            : null}
          </div>
          <div className="flex flex-col items-end gap-2">
            <StudioAdvancedFeaturesToggle />
            <Link
              href={`/videos/${id}`}
              prefetch={false}
              className="text-sm font-semibold text-[#0067B1] hover:underline"
            >
              {t("versions.center.backToProject")} →
            </Link>
          </div>
        </div>

        {null}

        {detail ?
          <VersionCenterLineagePanel detail={detail} />
        : null}

        {detail && isStudioAiAssistantEnabled() && uiMode === "advanced" ?
          <VersionIntelligencePanel detail={detail} />
        : null}

        {uiMode === "advanced" ? <VersionCenterComparePanel rows={rows} /> : null}

        <div className="mb-6 flex gap-1 overflow-x-auto pb-1">
          {uiMode === "simple"
            ? VERSION_CENTER_SIMPLE_TABS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSimpleTab(key)}
                  className={`min-h-[44px] shrink-0 rounded-full border px-3 py-2 text-xs font-semibold sm:px-4 sm:text-sm ${
                    simpleTab === key
                      ? "border-[#006D52]/40 bg-[#006D52]/10 text-[#006D52]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {t(versionCenterTabTitleKey(key) as never)} ({simpleCounts[key]})
                </button>
              ))
            : VERSION_CENTER_TABS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setAdvancedTab(key)}
                  className={`min-h-[44px] shrink-0 rounded-full border px-3 py-2 text-xs font-semibold sm:px-4 sm:text-sm ${
                    advancedTab === key
                      ? "border-[#006D52]/40 bg-[#006D52]/10 text-[#006D52]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {t(versionCenterTabTitleKey(key) as never)} ({advancedCounts[key]})
                </button>
              ))}
        </div>

        <p className="mb-4 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-600">
          {t(activeTabIntroKey as never)}
        </p>

        {loading ?
          <VersionListSkeleton />
        : null}
        {error ?
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        : null}

        {!loading && !error && visible.length === 0 ?
          <MotionEmptyState
            titleKey="versions.center.emptyTitle"
            hintKey="versions.center.emptyHint"
            ctaKey="versions.center.emptyCta"
            ctaHref={`/videos/${id}`}
            icon="🎬"
          />
        : null}

        <div className="space-y-4">
          {visible.map((row) => (
            <VersionCenterRowCard
              key={row.id}
              row={row}
              projectId={id}
              onRestored={() => void load()}
            />
          ))}
        </div>
      </div>
    </main>
      </details>
      ) : null}
    </>
  );
}
