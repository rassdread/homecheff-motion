"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useAuthSession } from "@/hooks/use-auth-session";
import { useActiveTranslator, useLocale } from "@/i18n/client";
import {
  interpretStudioAiHomePrompt,
  previewStudioAiHomeCredits,
  fetchStudioBrandKitsForHome,
} from "@/lib/studio-ai-home-client";
import {
  buildStudioAiHomeIntentPlan,
  storeStudioAiHomeIntentPlan,
} from "@/lib/studio-ai-home-intent";
import { isReuseFollowUp } from "@/lib/studio-reuse-media-request";
import { interpretCustomerProductionRequest } from "@/lib/studio-motion-route";
import {
  STUDIO_AI_HOME_INSPIRATION,
  STUDIO_AI_HOME_INSPIRATION_PRIMARY_COUNT,
  type StudioAiHomeInspirationId,
} from "@/lib/studio-ai-home-inspiration";
import { fetchStudioCharacters } from "@/lib/studio-characters-client";
import { fetchStudioProps } from "@/lib/studio-props-client";
import { STUDIO_HOME_ADVANCED_HREF } from "@/lib/studio-slice1a-home";
import { studioVisual } from "@/lib/studio-visual-tokens";
import { StudioAiHomeConfirmPanel } from "@/components/studio/studio-ai-home-confirm-panel";
import type { StudioCharacterListItem, StudioPropListItem } from "@/types/studio-api";
import type { StudioIntentPlan, StudioIntentPlanAttachment } from "@/types/studio-intent-plan";

function trackAiHomeEvent(event: string, detail?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(
      new CustomEvent("hc-studio-analytics", { detail: { event, ...detail } })
    );
  } catch {
    /* optional */
  }
}

type PickerKind = "media" | "character" | "product" | "brand" | null;

const COMEDY_PROJECT_KEY = "hc-comedy-project-653920f734ec8c81";

function rememberedComedyProject(): string | null {
  try {
    return sessionStorage.getItem(COMEDY_PROJECT_KEY);
  } catch {
    return null;
  }
}

function rememberComedyProject(id: string) {
  try {
    sessionStorage.setItem(COMEDY_PROJECT_KEY, id);
  } catch {
    /* ignore */
  }
}

type ComedyJobView = {
  code?: string;
  projectId?: string;
  exportUrl?: string;
  playbackHref?: string;
  editorHref?: string;
  version?: number;
  customerSummary?: string;
};

/** Status only. Does not start a render or charge HC. */
async function readComedyJob(projectId: string): Promise<ComedyJobView | null> {
  const res = await fetch(
    `/api/studio/orchestrator/generative-production?projectId=${encodeURIComponent(projectId)}`
  );
  if (!res.ok) return null;
  return (await res.json()) as ComedyJobView;
}

type ComedySourcePanel = {
  stills: Array<{ id: string; title: string; kind: string; note: string }>;
  slots: { garden: boolean; basket: boolean; cheff: boolean };
  offer: {
    model: string;
    provider: string;
    route: string;
    hcEach: number;
    providerUsdEach: number;
    extraHc: number;
    unchangedHc: number;
    combinedHc: number;
    started: boolean;
    references: string[];
    continuityNote?: string;
    garden: { description: string; action: string };
    basket: { description: string; action: string };
    cheff?: { description: string; action: string };
  };
};

export function StudioAiHomeComposer({ headingLevel = "h1" }: { headingLevel?: "h1" | "h2" } = {}) {
  const Heading = headingLevel;
  const t = useActiveTranslator();
  const [locale] = useLocale();
  const auth = useAuthSession();
  const router = useRouter();
  const promptId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileRoleRef = useRef<"image" | "video" | "voice" | "music">("image");
  const filesRef = useRef(new Map<string, File>());

  const [prompt, setPrompt] = useState("");
  const [attachments, setAttachments] = useState<StudioIntentPlanAttachment[]>([]);
  const [inspirationId, setInspirationId] = useState<StudioAiHomeInspirationId | null>(null);
  const [characters, setCharacters] = useState<StudioCharacterListItem[]>([]);
  const [props, setProps] = useState<StudioPropListItem[]>([]);
  const [brands, setBrands] = useState<Array<{ id: string; name: string; url?: string | null }>>([]);
  const [picker, setPicker] = useState<PickerKind>(null);
  const [plan, setPlan] = useState<StudioIntentPlan | null>(null);
  const [missingHint, setMissingHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [estimatedCredits, setEstimatedCredits] = useState<number | null>(null);
  const [allowed, setAllowed] = useState(true);
  const [balanceAfter, setBalanceAfter] = useState<number | null>(null);
  const [showAllInspiration, setShowAllInspiration] = useState(false);
  const [liftSubmit, setLiftSubmit] = useState(false);
  const [reuseProjectId, setReuseProjectId] = useState<string | null>(null);
  const [generativeQuoteId, setGenerativeQuoteId] = useState<string | null>(null);
  const [generativeProjectId, setGenerativeProjectId] = useState<string | null>(null);
  const [generativeStatus, setGenerativeStatus] = useState<string | null>(null);
  const [comedySources, setComedySources] = useState<ComedySourcePanel | null>(null);
  const [gardenStillId, setGardenStillId] = useState("");
  const [basketStillId, setBasketStillId] = useState("");
  const [cheffStillId, setCheffStillId] = useState("");
  const [reuseResult, setReuseResult] = useState<{
    exportUrl: string;
    playbackHref: string;
    editorHref: string;
    version: number;
  } | null>(null);

  const selectedCharacterIds = new Set(
    attachments.filter((a) => a.kind === "character").map((a) => a.id)
  );
  const visibleInspiration = showAllInspiration
    ? STUDIO_AI_HOME_INSPIRATION
    : STUDIO_AI_HOME_INSPIRATION.slice(0, STUDIO_AI_HOME_INSPIRATION_PRIMARY_COUNT);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const sync = () => {
      const inset = Math.max(0, window.innerHeight - vv.offsetTop - vv.height);
      document.documentElement.style.setProperty("--hc-keyboard-inset", `${Math.round(inset)}px`);
      setLiftSubmit(vv.height < 640 || inset > 40);
    };
    sync();
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    return () => {
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      document.documentElement.style.removeProperty("--hc-keyboard-inset");
    };
  }, []);

  const showComedyJob = useCallback((data: ComedyJobView) => {
    if (data.projectId) {
      setGenerativeProjectId(data.projectId);
      rememberComedyProject(data.projectId);
    }
    if (data.customerSummary) setGenerativeStatus(data.customerSummary);
    const playable = Boolean(data.exportUrl && data.playbackHref && data.editorHref);
    if (data.code === "MONTAGE_HELD") {
      if (playable) {
        setReuseResult({
          exportUrl: data.exportUrl!,
          playbackHref: data.playbackHref!,
          editorHref: data.editorHref!,
          version: data.version ?? 1,
        });
      }
      setError("De montage is mislukt. De vorige versie blijft staan.");
      return "held" as const;
    }
    if (data.code === "RUNNING") {
      if (playable) {
        setReuseResult({
          exportUrl: data.exportUrl!,
          playbackHref: data.playbackHref!,
          editorHref: data.editorHref!,
          version: data.version ?? 1,
        });
      }
      setError(null);
      setGenerativeStatus(data.customerSummary ?? "De montage loopt nog");
      return "running" as const;
    }
    if (playable) {
      setReuseResult({
        exportUrl: data.exportUrl!,
        playbackHref: data.playbackHref!,
        editorHref: data.editorHref!,
        version: data.version ?? 1,
      });
      setError(null);
      return "ready" as const;
    }
    return "idle" as const;
  }, []);

  const watchComedyJob = useCallback(
    async (projectId: string, previousExportUrl: string | null) => {
      for (let attempt = 0; attempt < 90; attempt += 1) {
        const data = await readComedyJob(projectId).catch(() => null);
        if (!data) return "pending" as const;
        const state = showComedyJob(data);
        if (state === "held") return "held" as const;
        const nextUrl = data.exportUrl ?? null;
        if (state === "ready" && (!previousExportUrl || nextUrl !== previousExportUrl)) {
          return "ready" as const;
        }
        if (state === "running" || (previousExportUrl && nextUrl === previousExportUrl)) {
          await new Promise((resolve) => setTimeout(resolve, 4000));
          continue;
        }
        return "pending" as const;
      }
      return "pending" as const;
    },
    [showComedyJob]
  );

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("projectId")?.trim();
    if (!id) return;
    queueMicrotask(() => setGenerativeProjectId(id));
    rememberComedyProject(id);
  }, []);

  useEffect(() => {
    const id = rememberedComedyProject();
    if (!id) return;
    let stop = false;
    void (async () => {
      for (let attempt = 0; attempt < 90 && !stop; attempt += 1) {
        const data = await readComedyJob(id).catch(() => null);
        if (!data || stop) return;
        const state = showComedyJob(data);
        if (state !== "running") return;
        await new Promise((resolve) => setTimeout(resolve, 4000));
      }
    })();
    return () => {
      stop = true;
    };
  }, [showComedyJob]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const raw = sessionStorage.getItem("hc_studio_ai_home_draft");
        if (!raw) return;
        const draft = JSON.parse(raw) as {
          prompt?: string;
          attachments?: StudioIntentPlanAttachment[];
          inspirationId?: StudioAiHomeInspirationId | null;
        };
        sessionStorage.removeItem("hc_studio_ai_home_draft");
        if (typeof draft.prompt === "string" && draft.prompt.trim()) {
          setPrompt(draft.prompt);
        }
        if (Array.isArray(draft.attachments) && draft.attachments.length > 0) {
          setAttachments(draft.attachments);
        }
        if (draft.inspirationId) {
          setInspirationId(draft.inspirationId);
        }
      } catch {
        /* ignore */
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!auth.resolved || !auth.user) {
      queueMicrotask(() => {
        setCharacters([]);
        setProps([]);
        setBrands([]);
      });
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const [charsRes, propsRes, brandKits] = await Promise.all([
          fetchStudioCharacters(),
          fetchStudioProps(),
          fetchStudioBrandKitsForHome(),
        ]);
        if (cancelled) return;
        setCharacters(charsRes.ok ? (charsRes.data.characters ?? []) : []);
        setProps(propsRes.ok ? (propsRes.data.props ?? []) : []);
        setBrands(
          brandKits.map((b) => ({
            id: b.id,
            name: b.name,
            url: b.kit?.logoUrl ?? null,
          }))
        );
      } catch {
        if (!cancelled) {
          setCharacters([]);
          setProps([]);
          setBrands([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [auth.resolved, auth.user]);

  const upsertAttachment = useCallback((next: StudioIntentPlanAttachment) => {
    setAttachments((prev) => {
      if (next.kind === "character" || next.kind === "brand") {
        const without = prev.filter((a) => a.kind !== next.kind || a.id !== next.id);
        const exists = prev.some((a) => a.kind === next.kind && a.id === next.id);
        if (exists) return without;
        if (next.kind === "character") {
          return [...without.filter((a) => a.kind !== "character"), next];
        }
        return [...without.filter((a) => a.kind !== "brand"), next];
      }
      return [...prev.filter((a) => !(a.kind === next.kind && a.id === next.id)), next];
    });
    setPlan(null);
    setMissingHint(null);
  }, [setAttachments, setMissingHint, setPlan]);

  const removeAttachment = useCallback((kind: StudioIntentPlanAttachment["kind"], id: string) => {
    filesRef.current.delete(id);
    setAttachments((prev) => prev.filter((a) => !(a.kind === kind && a.id === id)));
    setPlan(null);
  }, [setAttachments, setPlan]);

  const onPickInspiration = (id: StudioAiHomeInspirationId) => {
    const row = STUDIO_AI_HOME_INSPIRATION.find((e) => e.id === id);
    if (!row) return;
    setInspirationId(id);
    setPrompt(t(row.prefillKey));
    setPlan(null);
    setMissingHint(null);
    trackAiHomeEvent("studio_ai_home_inspiration", { id });
  };

  const onClearInspiration = () => {
    if (inspirationId) {
      const row = STUDIO_AI_HOME_INSPIRATION.find((entry) => entry.id === inspirationId);
      if (row && prompt.trim() === t(row.prefillKey).trim()) setPrompt("");
    }
    setInspirationId(null);
    setShowAllInspiration(false);
    setPlan(null);
    setMissingHint(null);
  };

  const onMediaFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const file = files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const role = file.type.startsWith("audio/")
      ? fileRoleRef.current === "music"
        ? "music"
        : "voice"
      : file.type.startsWith("video/")
        ? "video"
        : "image";
    const id = `local-${role}-${file.name}-${file.size}-${file.lastModified}`;
    filesRef.current.set(id, file);
    upsertAttachment({
      kind: "media",
      id,
      name: file.name,
      url,
      mediaRole: role,
    });
    setPicker(null);
    trackAiHomeEvent("studio_ai_home_attach_media");
  };

  const runInterpretAndConfirm = async () => {
    setError(null);
    setMissingHint(null);
    const trimmed = prompt.trim();
    if (!trimmed && !inspirationId) {
      setMissingHint(t("studio.aiHome.missing.prompt"));
      return;
    }

    if (generativeProjectId && isReuseFollowUp(trimmed)) {
      setBusy(true);
      try {
        const res = await fetch("/api/studio/orchestrator/generative-production", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: trimmed, projectId: generativeProjectId }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          customerSummary?: string;
          exportUrl?: string;
          playbackHref?: string;
          editorHref?: string;
          version?: number;
          projectId?: string;
        };
        if (data.customerSummary) setGenerativeStatus(data.customerSummary);
        if (
          data.ok &&
          data.exportUrl &&
          data.playbackHref &&
          data.editorHref &&
          data.exportUrl !== reuseResult?.exportUrl
        ) {
          setReuseResult({
            exportUrl: data.exportUrl,
            playbackHref: data.playbackHref,
            editorHref: data.editorHref,
            version: data.version ?? 1,
          });
        } else {
          const found = await watchComedyJob(generativeProjectId, reuseResult?.exportUrl ?? null);
          if (found === "pending") setError(t("studio.aiHome.error.generic"));
        }
      } catch {
        const found = await watchComedyJob(generativeProjectId, reuseResult?.exportUrl ?? null);
        if (found === "pending") setError(t("studio.aiHome.error.generic"));
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      let interpretation = null;
      if (auth.user && trimmed) {
        const interpreted = await interpretStudioAiHomePrompt({
          message: trimmed,
          locale,
        });
        interpretation = interpreted.interpretation;
      }

      const nextPlan = buildStudioAiHomeIntentPlan({
        prompt: trimmed,
        attachments,
        inspirationId,
        interpretation,
        locale: locale === "en" ? "en" : "nl",
        activeReuseProject: Boolean(reuseProjectId),
      });
      const edit = interpretCustomerProductionRequest(trimmed);
      const knownProject =
        generativeProjectId ??
        rememberedComedyProject() ??
        new URLSearchParams(window.location.search).get("projectId");
      if (edit && knownProject) {
        nextPlan.summary = edit.summary;
        nextPlan.estimatedCredits = edit.estimatedHc;
        nextPlan.free = edit.execute;
        nextPlan.quoteOnly = !edit.execute;
        nextPlan.reuseExistingMedia = edit.execute;
        nextPlan.billingActionType = null;
        nextPlan.generativeProduction = false;
      }

      if (nextPlan.missingRequired.length > 0 && nextPlan.missingQuestionKey) {
        setMissingHint(t(nextPlan.missingQuestionKey as never));
        setPlan(null);
        setBusy(false);
        return;
      }

      let credits: number | null = nextPlan.free ? 0 : null;
      let canProceed = true;
      let after: number | null = null;

      if (!nextPlan.free && nextPlan.billingActionType && auth.user) {
        const preview = await previewStudioAiHomeCredits(nextPlan.billingActionType);
        if (preview.ok && preview.preview) {
          credits = preview.preview.requiredCredits;
          canProceed = preview.preview.allowed;
          after = preview.preview.balanceAfter;
        } else {
          credits = null;
          // Still allow confirm UI; gate on make if preview fails for auth users
          canProceed = preview.code !== "INSUFFICIENT_CREDITS";
        }
      } else if (!nextPlan.free && !auth.user) {
        canProceed = false;
      }
      if (edit && knownProject && !edit.execute) {
        credits = edit.estimatedHc;
        canProceed = true;
      }

      setEstimatedCredits(credits);
      setAllowed(nextPlan.free || canProceed);
      setBalanceAfter(after);
      setGenerativeStatus(null);
      setGenerativeQuoteId(null);
      if (nextPlan.generativeProduction && auth.user) {
        const preview = await fetch("/api/studio/orchestrator/generative-production", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: trimmed, language: locale === "en" ? "en" : "nl" }),
        });
        const data = (await preview.json()) as {
          ok?: boolean;
          code?: string;
          quoteId?: string;
          customerSummary?: string;
          quote?: { totalHc?: number | null; pricedHc?: number; maxHc?: number };
          walletCovers?: boolean;
          availableHc?: number | null;
        };
        if (data.quoteId) setGenerativeQuoteId(data.quoteId);
        if (data.customerSummary) setGenerativeStatus(data.customerSummary);
        if (data.quote && typeof data.quote.totalHc === "number") {
          credits = data.quote.totalHc;
          setEstimatedCredits(credits);
          setAllowed(data.walletCovers === true);
          if (typeof data.availableHc === "number") {
            setBalanceAfter(data.availableHc - data.quote.totalHc);
          }
        } else {
          setAllowed(false);
          setGenerativeStatus(data.code ?? "NEEDS_SCENE_PLAN");
        }
      }
      setPlan({ ...nextPlan, estimatedCredits: credits });
      trackAiHomeEvent("studio_ai_home_plan", {
        pipeline: nextPlan.recommendedPipeline,
        free: nextPlan.free,
      });
    } catch {
      setError(t("studio.aiHome.error.generic"));
    } finally {
      setBusy(false);
    }
  };

  const runReuseProduction = async (current: StudioIntentPlan) => {
    setBusy(true);
    setError(null);
    setReuseResult(null);
    try {
      const upload = async (file: File, kind: "photo" | "video" | "voice" | "music") => {
        const form = new FormData();
        form.set("file", file);
        form.set("kind", kind);
        const res = await fetch("/api/studio/orchestrator/upload-asset", { method: "POST", body: form });
        const data = (await res.json()) as { asset?: { storageKey?: string } };
        const storageKey = data.asset?.storageKey?.trim();
        if (!res.ok || !storageKey) {
          throw new Error("upload");
        }
        return storageKey;
      };
      const imageKeys: string[] = [];
      let voiceKey: string | null = null;
      let musicKey: string | null = null;
      if (!reuseProjectId) {
        for (const attachment of current.attachments) {
          if (attachment.kind !== "media") continue;
          const file = filesRef.current.get(attachment.id);
          if (!file) continue;
          const role = attachment.mediaRole ?? "image";
          if (role === "voice") voiceKey = await upload(file, "voice");
          else if (role === "music") musicKey = await upload(file, "music");
          else if (role === "video") imageKeys.push(await upload(file, "video"));
          else imageKeys.push(await upload(file, "photo"));
        }
      }
      const res = await fetch("/api/studio/orchestrator/reuse-media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: current.originalPrompt,
          projectId: reuseProjectId,
          imageKeys,
          voiceKey,
          musicKey,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        exportUrl?: string;
        playbackHref?: string;
        editorHref?: string;
        version?: number;
        projectId?: string;
      };
      if (!res.ok || !data.ok || !data.exportUrl || !data.playbackHref || !data.editorHref || !data.projectId) {
        setError(
          data.code === "SUBTITLES_NEED_TEXT"
            ? t("studio.aiHome.reuse.subtitlesNeedText")
            : data.code === "WORKER_TIMELINE_NOT_DEPLOYED"
              ? t("studio.aiHome.reuse.blocked")
              : t("studio.aiHome.error.generic")
        );
        return;
      }
      setReuseProjectId(data.projectId);
      setReuseResult({
        exportUrl: data.exportUrl,
        playbackHref: data.playbackHref,
        editorHref: data.editorHref,
        version: data.version ?? 1,
      });
    } catch {
      setError(t("studio.aiHome.error.generic"));
    } finally {
      setBusy(false);
    }
  };

  const runProjectContinuity = async (projectId: string, current: StudioIntentPlan) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/studio/orchestrator/generative-production", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: current.originalPrompt, projectId }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        code?: string;
        customerSummary?: string;
        exportUrl?: string;
        playbackHref?: string;
        editorHref?: string;
        version?: number;
        projectId?: string;
      };
      if (data.customerSummary) setGenerativeStatus(data.customerSummary);
      if (data.code === "QUOTE_ONLY") {
        setPlan(null);
        return;
      }
      if (data.ok && data.exportUrl && data.playbackHref && data.editorHref && data.projectId) {
        setReuseProjectId(data.projectId);
        setReuseResult({
          exportUrl: data.exportUrl,
          playbackHref: data.playbackHref,
          editorHref: data.editorHref,
          version: data.version ?? 1,
        });
        setPlan(null);
        return;
      }
      setError(data.code ?? t("studio.aiHome.error.generic"));
    } catch {
      setError(t("studio.aiHome.error.generic"));
    } finally {
      setBusy(false);
    }
  };

  const onConfirmMake = () => {
    if (!plan) return;
    const knownProject =
      generativeProjectId ??
      rememberedComedyProject() ??
      new URLSearchParams(window.location.search).get("projectId");
    if (knownProject && interpretCustomerProductionRequest(plan.originalPrompt)) {
      void runProjectContinuity(knownProject, plan);
      return;
    }
    if (plan.reuseExistingMedia) {
      void runReuseProduction(plan);
      return;
    }
    if (plan.generativeProduction) {
      if (reuseResult && !isReuseFollowUp(plan.originalPrompt)) return;
      void (async () => {
        setBusy(true);
        setError(null);
        let projectId = generativeProjectId ?? rememberedComedyProject();
        const previousExportUrl = reuseResult?.exportUrl ?? null;
        try {
          for (let attempt = 0; attempt < 240; attempt += 1) {
            const res = await fetch("/api/studio/orchestrator/generative-production", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                prompt: plan.originalPrompt,
                language: locale === "en" ? "en" : "nl",
                quoteId: generativeQuoteId,
                projectId,
              }),
            });
            const data = (await res.json()) as {
              code?: string;
              providerCalls?: number;
              creditsConsumed?: number;
              spentHc?: number;
              customerSummary?: string;
              projectId?: string;
              exportUrl?: string;
              playbackHref?: string;
              editorHref?: string;
              version?: number;
              sources?: ComedySourcePanel;
            };
            if (data.projectId) {
              projectId = data.projectId;
              setGenerativeProjectId(data.projectId);
              rememberComedyProject(data.projectId);
            }
            setComedySources(data.sources ?? null);
            setGenerativeStatus(
              data.customerSummary ??
                `${data.code ?? "HELD"} · providerCalls ${data.providerCalls ?? 0} · HC ${data.creditsConsumed ?? 0}`
            );
            if (data.code === "NEEDS_SOURCES") break;
            if (data.exportUrl && data.playbackHref && data.editorHref) {
              setReuseResult({
                exportUrl: data.exportUrl,
                playbackHref: data.playbackHref,
                editorHref: data.editorHref,
                version: data.version ?? 1,
              });
              break;
            }
            if (data.code === "RUNNING") {
              await new Promise((resolve) => setTimeout(resolve, 4000));
              continue;
            }
            if (data.code !== "STEP_SAVED") break;
          }
        } catch {
          const found = projectId ? await watchComedyJob(projectId, previousExportUrl) : "pending";
          if (found === "pending") setError(t("studio.aiHome.error.generic"));
        } finally {
          setBusy(false);
        }
      })();
      return;
    }
    if (!plan.free && !allowed) return;
    if (!auth.user && !plan.free) {
      try {
        sessionStorage.setItem(
          "hc_studio_ai_home_draft",
          JSON.stringify({ prompt, attachments, inspirationId })
        );
      } catch {
        /* ignore */
      }
      router.push(`/login?next=${encodeURIComponent("/studio")}`);
      return;
    }
    storeStudioAiHomeIntentPlan(plan);
    trackAiHomeEvent("studio_ai_home_make", {
      pipeline: plan.recommendedPipeline,
      href: plan.handoffHref,
    });
    router.push(plan.handoffHref);
  };

  const sendComedySource = async (body: Record<string, unknown>) => {
    if (!plan || !generativeQuoteId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/studio/orchestrator/generative-production", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: plan.originalPrompt,
          language: locale === "en" ? "en" : "nl",
          quoteId: generativeQuoteId,
          projectId: generativeProjectId ?? rememberedComedyProject(),
          ...body,
        }),
      });
      const data = (await res.json()) as {
        customerSummary?: string;
        projectId?: string;
        sources?: ComedySourcePanel;
        code?: string;
      };
      if (data.projectId) {
        setGenerativeProjectId(data.projectId);
        rememberComedyProject(data.projectId);
      }
      setComedySources(data.sources ?? null);
      setGenerativeStatus(data.customerSummary ?? data.code ?? "");
    } catch {
      setError(t("studio.aiHome.error.generic"));
    } finally {
      setBusy(false);
    }
  };

  const uploadComedyPlate = async (slot: "garden" | "basket" | "cheff", file: File | null) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("kind", "photo");
      const uploaded = await fetch("/api/studio/orchestrator/upload-asset", { method: "POST", body: form });
      const payload = (await uploaded.json()) as { asset?: { storageKey?: string; url?: string } };
      const storageKey = payload.asset?.storageKey;
      const url = payload.asset?.url;
      if (!uploaded.ok || !storageKey || !url) {
        setError(t("studio.aiHome.error.generic"));
        return;
      }
      await sendComedySource({
        assignPlates:
          slot === "garden"
            ? { gardenUpload: { storageKey, url } }
            : slot === "basket"
              ? { basketUpload: { storageKey, url } }
              : { cheffUpload: { storageKey, url } },
      });
    } catch {
      setError(t("studio.aiHome.error.generic"));
    } finally {
      setBusy(false);
    }
  };

  const productProps = props.filter((p) =>
    ["packaging", "food", "drink", "brand_asset", "tool", "other"].includes(p.category)
  );

  return (
    <section className="space-y-4 overflow-x-hidden [@media(max-height:500px)]:space-y-2" data-testid="studio-ai-home-composer">
      <div className="space-y-1">
        <Heading className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl [@media(max-height:500px)]:text-lg">
          {t("studio.aiHome.prompt.title")}
        </Heading>
        <p className="text-sm text-zinc-600 [@media(max-height:500px)]:hidden">{t("studio.aiHome.prompt.subtitle")}</p>
      </div>

      <div
        className={`space-y-3 p-3 sm:p-4 ${studioVisual.editorSurface} ${liftSubmit ? "pb-24" : ""}`}
        data-testid="studio-ai-home-prompt-card"
      >
        <label htmlFor={promptId} className="sr-only">
          {t("studio.aiHome.prompt.title")}
        </label>
        <textarea
          id={promptId}
          data-testid="studio-ai-home-prompt"
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            setPlan(null);
            setMissingHint(null);
          }}
          rows={3}
          placeholder={t("studio.aiHome.prompt.placeholder")}
          className={`w-full resize-y rounded-xl border border-zinc-200 bg-white px-3 py-3 text-base text-zinc-900 placeholder:text-zinc-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006D52] sm:text-sm ${
            liftSubmit ? "max-h-20" : "max-h-[30vh] sm:max-h-[40vh]"
          }`}
        />

        <section className="max-w-full space-y-2" data-testid="studio-ai-home-inspiration">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900">{t("studio.aiHome.inspiration.try")}</h2>
            <div className="flex max-w-full flex-wrap items-center gap-3">
              {inspirationId ?
                <button
                  type="button"
                  data-testid="studio-ai-home-inspiration-clear"
                  onClick={onClearInspiration}
                  className="inline-flex min-h-[40px] items-center text-xs font-semibold text-zinc-700 underline-offset-2 hover:underline"
                >
                  {t("studio.aiHome.inspiration.clear")}
                </button>
              : null}
              <Link
                href={STUDIO_HOME_ADVANCED_HREF}
                data-testid="studio-ai-home-advanced"
                className="inline-flex min-h-[40px] items-center text-xs font-semibold text-zinc-600 underline-offset-2 hover:underline"
              >
                {t("studio.slice1a.advanced.tools")}
              </Link>
            </div>
          </div>
          <ul className="flex max-w-full flex-wrap gap-2">
            {visibleInspiration.map((item) => {
              const active = inspirationId === item.id;
              return (
                <li key={item.id} className="max-w-full">
                  <button
                    type="button"
                    data-testid={`studio-ai-home-inspiration-${item.id}`}
                    aria-pressed={active}
                    onClick={() => onPickInspiration(item.id)}
                    className={`max-w-full whitespace-normal rounded-full border px-3 py-2 text-left text-xs font-semibold sm:text-sm ${
                      active
                        ? "border-[#006D52] bg-[#006D52]/10 text-[#006D52] ring-1 ring-[#006D52]/30"
                        : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300"
                    }`}
                  >
                    {t(item.titleKey)}
                    {item.free ?
                      <span className="ml-1 text-[10px] uppercase text-[#006D52]">
                        {t("studio.slice1a.free.badge")}
                      </span>
                    : null}
                  </button>
                </li>
              );
            })}
            {!showAllInspiration && STUDIO_AI_HOME_INSPIRATION.length > STUDIO_AI_HOME_INSPIRATION_PRIMARY_COUNT ?
              <li>
                <button
                  type="button"
                  data-testid="studio-ai-home-inspiration-more"
                  onClick={() => setShowAllInspiration(true)}
                  className="min-h-[40px] max-w-full rounded-full border border-dashed border-zinc-300 bg-transparent px-3 text-xs font-semibold text-zinc-600 hover:border-zinc-400"
                >
                  {t("studio.aiHome.inspiration.more")}
                </button>
              </li>
            : null}
          </ul>
        </section>

        {(() => {
          const bar = (
            <div
              className={
                liftSubmit
                  ? "fixed inset-x-0 z-[70] border-t border-zinc-100 bg-white/95 px-3 py-2 backdrop-blur-md"
                  : "sticky bottom-0 z-20 -mx-3 border-t border-zinc-100 bg-white/95 px-3 py-2 backdrop-blur-md sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none"
              }
              style={{
                bottom: liftSubmit ? "var(--hc-keyboard-inset, 0px)" : undefined,
                paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))",
              }}
            >
              <button
                type="button"
                data-testid="studio-ai-home-submit"
                disabled={busy}
                onClick={() => void runInterpretAndConfirm()}
                className={`min-h-[48px] w-full px-5 py-2.5 text-sm font-semibold disabled:opacity-60 ${studioVisual.btnGradientPrimary}`}
              >
                {busy ? t("studio.aiHome.confirm.loading") : t("studio.aiHome.prompt.submit")}
              </button>
            </div>
          );
          return liftSubmit ? createPortal(bar, document.body) : bar;
        })()}

        {attachments.length > 0 ?
          <ul className="flex max-w-full flex-wrap gap-2" data-testid="studio-ai-home-attachments">
            {attachments.map((a) => {
              const kindKey =
                a.kind === "media"
                  ? "studio.aiHome.attach.media"
                  : a.kind === "character"
                    ? "studio.aiHome.attach.character"
                    : a.kind === "product"
                      ? "studio.aiHome.attach.product"
                      : "studio.aiHome.attach.brand";
              return (
                <li key={`${a.kind}-${a.id}`} className="max-w-full">
                  <button
                    type="button"
                    onClick={() => removeAttachment(a.kind, a.id)}
                    className="inline-flex max-w-full min-h-[40px] items-center gap-1 truncate rounded-full border border-zinc-200 bg-zinc-50 px-3 text-xs font-medium text-zinc-800"
                    aria-label={t("studio.aiHome.attach.remove", { name: a.name })}
                  >
                    <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                      {t(kindKey)}
                    </span>
                    <span className="truncate">{a.name}</span>
                    <span aria-hidden className="shrink-0">
                      ×
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        : null}

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex max-w-full flex-wrap gap-2">
            {(
              [
                ["media", "studio.aiHome.attach.media"],
                ["character", "studio.aiHome.attach.character"],
                ["product", "studio.aiHome.attach.product"],
                ["brand", "studio.aiHome.attach.brand"],
              ] as const
            ).map(([kind, key]) => (
              <button
                key={kind}
                type="button"
                data-testid={`studio-ai-home-attach-${kind}`}
                onClick={() => {
                  if (kind === "media") {
                    fileRoleRef.current = "image";
                    fileInputRef.current?.click();
                    return;
                  }
                  if (!auth.user) {
                    try {
                      sessionStorage.setItem(
                        "hc_studio_ai_home_draft",
                        JSON.stringify({ prompt, attachments, inspirationId })
                      );
                    } catch {
                      /* ignore */
                    }
                    router.push(`/login?next=${encodeURIComponent("/studio")}`);
                    return;
                  }
                  setPicker((p) => (p === kind ? null : kind));
                }}
                className={`min-h-[44px] rounded-full border px-3 text-xs font-semibold ${
                  picker === kind
                    ? "border-[#006D52] bg-[#006D52]/10 text-[#006D52]"
                    : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300"
                }`}
              >
                + {t(key)}
              </button>
            ))}
            {(["voice", "music"] as const).map((role) => (
              <button
                key={role}
                type="button"
                data-testid={`studio-ai-home-attach-${role}`}
                onClick={() => {
                  fileRoleRef.current = role;
                  fileInputRef.current?.click();
                }}
                className="min-h-[44px] rounded-full border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:border-zinc-300"
              >
                + {t(role === "voice" ? "studio.aiHome.attach.voice" : "studio.aiHome.attach.music")}
              </button>
            ))}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*,audio/*"
            className="hidden"
            data-testid="studio-ai-home-media-input"
            onChange={(e) => onMediaFiles(e.target.files)}
          />
        </div>

        {picker === "character" ?
          <div className="rounded-xl border border-zinc-100 bg-zinc-50 p-3" data-testid="studio-ai-home-picker-character">
            {characters.length === 0 ?
              <p className="text-sm text-zinc-600">
                {t("studio.aiHome.characters.empty")}{" "}
                <Link href="/studio/characters/new" className="font-semibold text-[#006D52] underline">
                  {t("studio.aiHome.characters.new")}
                </Link>
              </p>
            : <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                {characters.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-white"
                      onClick={() =>
                        upsertAttachment({
                          kind: "character",
                          id: c.id,
                          name: c.name,
                          url: c.referenceImageUrl,
                        })
                      }
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={c.referenceImageUrl}
                        alt=""
                        className="h-8 w-8 rounded-full object-cover"
                      />
                      {c.name}
                    </button>
                  </li>
                ))}
              </ul>}
          </div>
        : null}

        {picker === "product" ?
          <div className="rounded-xl border border-zinc-100 bg-zinc-50 p-3" data-testid="studio-ai-home-picker-product">
            {productProps.length === 0 ?
              <p className="text-sm text-zinc-600">{t("studio.aiHome.products.empty")}</p>
            : <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                {productProps.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-white"
                      onClick={() =>
                        upsertAttachment({
                          kind: "product",
                          id: p.id,
                          name: p.name,
                          url: p.referenceImageUrl,
                        })
                      }
                    >
                      {p.name}
                    </button>
                  </li>
                ))}
              </ul>}
          </div>
        : null}

        {picker === "brand" ?
          <div className="rounded-xl border border-zinc-100 bg-zinc-50 p-3" data-testid="studio-ai-home-picker-brand">
            {brands.length === 0 ?
              <p className="text-sm text-zinc-600">{t("studio.aiHome.brands.empty")}</p>
            : <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                {brands.map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      className="flex min-h-[40px] w-full items-center rounded-lg px-2 text-left text-sm hover:bg-white"
                      onClick={() =>
                        upsertAttachment({
                          kind: "brand",
                          id: b.id,
                          name: b.name,
                          url: b.url,
                        })
                      }
                    >
                      {b.name}
                    </button>
                  </li>
                ))}
              </ul>}
          </div>
        : null}
      </div>

      {missingHint ?
        <p className="text-sm text-amber-800" data-testid="studio-ai-home-missing">
          {missingHint}
        </p>
      : null}
      {error ?
        <p className="text-sm text-red-700" data-testid="studio-ai-home-error">
          {error}
        </p>
      : null}
      {generativeStatus ?
        <p className="text-sm text-zinc-800" data-testid="studio-ai-home-generative-status">
          {generativeStatus}
        </p>
      : null}
      {comedySources ?
        <div className="space-y-3 rounded-xl border border-zinc-200 p-3" data-testid="studio-ai-home-comedy-sources">
          <p className="text-sm text-zinc-800">
            {comedySources.offer.garden.description}
          </p>
          <p className="text-sm text-zinc-800">{comedySources.offer.basket.description}</p>
          {comedySources.offer.cheff ?
            <p className="text-sm text-zinc-800">{comedySources.offer.cheff.description}</p>
          : null}
          {comedySources.offer.continuityNote ?
            <p className="text-sm text-zinc-700">{comedySources.offer.continuityNote}</p>
          : null}
          <p className="text-sm text-zinc-700">
            {comedySources.offer.provider} · {comedySources.offer.model} · {comedySources.offer.route} ·{" "}
            {comedySources.offer.hcEach} HC per beeld · ${comedySources.offer.providerUsdEach.toFixed(2)} per beeld · extra{" "}
            {comedySources.offer.extraHc} HC · comedy blijft {comedySources.offer.unchangedHc} HC · samen{" "}
            {comedySources.offer.combinedHc} HC. Elke generatieknop schrijft {comedySources.offer.hcEach} HC af.
          </p>
          {(["garden", "basket", "cheff"] as const).map((slot) => (
            <div key={slot} className="space-y-2">
              <p className="text-sm font-medium text-zinc-900">
                {slot === "garden" ? "Tuin / opening" : slot === "basket" ? "Mand met toegestane groenten" : "CHEFF in dezelfde tuin"}
                {comedySources.slots[slot] ? " · staat op deze scène" : ""}
              </p>
              <select
                className="w-full rounded-lg border border-zinc-300 px-2 py-1 text-sm"
                value={slot === "garden" ? gardenStillId : slot === "basket" ? basketStillId : cheffStillId}
                onChange={(event) =>
                  slot === "garden"
                    ? setGardenStillId(event.target.value)
                    : slot === "basket"
                      ? setBasketStillId(event.target.value)
                      : setCheffStillId(event.target.value)
                }
                data-testid={`studio-comedy-still-${slot}`}
              >
                <option value="">Bestaand beeld van dit account</option>
                {comedySources.stills.map((still) => (
                  <option key={still.id} value={still.id}>
                    {still.title} — {still.note}
                  </option>
                ))}
              </select>
              <label className="block text-sm text-zinc-700">
                Zelf uploaden
                <input
                  type="file"
                  accept="image/*"
                  className="mt-1 block text-sm"
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    event.target.value = "";
                    void uploadComedyPlate(slot, file);
                  }}
                />
              </label>
              <button
                type="button"
                className="rounded-lg border border-zinc-300 px-3 py-1 text-sm"
                disabled={busy || comedySources.slots[slot] || (slot !== "garden" && !comedySources.slots.garden)}
                onClick={() =>
                  void sendComedySource({
                    confirmStill: { slot, hc: comedySources.offer.hcEach },
                  })
                }
              >
                Genereer dit beeld · {comedySources.offer.hcEach} HC · nog niet gestart
              </button>
              {slot === "cheff" && comedySources.slots.cheff ? (
                <button
                  type="button"
                  className="rounded-lg border border-zinc-300 px-3 py-1 text-sm"
                  disabled={busy}
                  onClick={() =>
                    void sendComedySource({
                      confirmStill: { slot, hc: comedySources.offer.hcEach, replace: true },
                    })
                  }
                >
                  Zelfde tuin opnieuw · {comedySources.offer.hcEach} HC
                </button>
              ) : null}
            </div>
          ))}
          <button
            type="button"
            className="rounded-lg bg-zinc-900 px-3 py-1 text-sm text-white"
            disabled={busy || (!gardenStillId && !basketStillId && !cheffStillId)}
            onClick={() =>
              void sendComedySource({
                assignPlates: {
                  gardenStillId: gardenStillId || undefined,
                  basketStillId: basketStillId || undefined,
                  cheffStillId: cheffStillId || undefined,
                },
              })
            }
          >
            Zet de gekozen beelden op deze scène
          </button>
        </div>
      : null}
      {busy && plan?.reuseExistingMedia ?
        <p className="text-sm text-zinc-700" data-testid="studio-ai-home-reuse-progress">
          {t("studio.aiHome.reuse.working")}
        </p>
      : null}

      {plan ?
        <StudioAiHomeConfirmPanel
          plan={plan}
          estimatedCredits={estimatedCredits}
          balanceAfter={balanceAfter}
          allowed={allowed || plan.free}
          loading={busy}
          onConfirm={onConfirmMake}
          onAdjust={() => {
            setPlan(null);
            trackAiHomeEvent("studio_ai_home_adjust");
          }}
          onAdvanced={() => {
            storeStudioAiHomeIntentPlan(plan);
            router.push(plan.handoffHref);
          }}
        />
      : null}

      {reuseResult ?
        <section className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3" data-testid="studio-ai-home-reuse-result">
          <p className="text-sm font-semibold text-zinc-900">{t("studio.aiHome.reuse.ready")}</p>
          <video
            src={reuseResult.exportUrl}
            controls
            playsInline
            className="max-h-80 w-full rounded-lg bg-black"
            data-testid="studio-ai-home-reuse-player"
          />
          <div className="flex flex-wrap gap-3 text-sm">
            <Link href={reuseResult.playbackHref} className="font-semibold text-[#006D52] underline">
              {t("studio.aiHome.reuse.play")}
            </Link>
            <Link href={reuseResult.editorHref} className="font-semibold text-[#006D52] underline">
              {t("studio.aiHome.reuse.editor")}
            </Link>
          </div>
        </section>
      : null}

      {auth.user ?
        <section className="space-y-2" data-testid="studio-ai-home-characters">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-900">
              {t("studio.aiHome.characters.title")}
            </h2>
            <Link
              href="/studio/characters/new"
              className="text-xs font-semibold text-[#006D52] underline-offset-2 hover:underline"
              data-testid="studio-ai-home-character-new"
            >
              {t("studio.aiHome.characters.new")}
            </Link>
          </div>
          {characters.length > 0 ?
            <ul className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {characters.slice(0, 8).map((c) => {
                const selected = selectedCharacterIds.has(c.id);
                return (
                  <li key={c.id} className="shrink-0">
                    <button
                      type="button"
                      data-testid="studio-ai-home-character-chip"
                      aria-pressed={selected}
                      onClick={() =>
                        upsertAttachment({
                          kind: "character",
                          id: c.id,
                          name: c.name,
                          url: c.referenceImageUrl,
                        })
                      }
                      className={`flex min-h-[44px] items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
                        selected
                          ? "border-[#006D52] bg-[#006D52]/10 text-[#006D52] ring-1 ring-[#006D52]/30"
                          : "border-zinc-200 bg-white text-zinc-800"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={c.referenceImageUrl}
                        alt=""
                        className="h-7 w-7 rounded-full object-cover"
                      />
                      {c.name}
                    </button>
                  </li>
                );
              })}
            </ul>
          : <p className="text-sm text-zinc-500" data-testid="studio-ai-home-characters-empty">
              {t("studio.aiHome.characters.empty")}
            </p>}
        </section>
      : null}
    </section>
  );
}
