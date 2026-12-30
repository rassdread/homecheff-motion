"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { localMontageStatusText, type LocalMontageJobStatus } from "@/lib/studio-local-montage-status";
import { studioEditorUrl } from "@/lib/studio-production-editor";

export function LocalMontageProgress({ projectId, initial, en, showEditorLink }: {
  projectId: string;
  initial?: LocalMontageJobStatus | null;
  en: boolean;
  showEditorLink?: boolean;
}) {
  const [job, setJob] = useState(initial ?? null);
  const [disconnected, setDisconnected] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [followRetry, setFollowRetry] = useState<{ id: string } | null>(null);

  useEffect(() => {
    if (!followRetry && (initial?.status === "succeeded" || initial?.status === "failed")) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const query = new URLSearchParams({ montageStatus: "1", projectId });
    if (followRetry?.id || initial?.id) query.set("jobId", followRetry?.id ?? initial!.id);
    async function poll() {
      try {
        const reply = await fetch(`/api/studio/customer-production?${query}`, {
          cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
        });
        if (reply.status === 401 || reply.status === 403) {
          if (!controller.signal.aborted) {
            setJob(null);
            setDisconnected(true);
          }
          return;
        }
        if (!reply.ok) throw new Error("STATUS_UNAVAILABLE");
        const body = await reply.json() as { job: LocalMontageJobStatus | null };
        if (controller.signal.aborted) return;
        setDisconnected(false);
        setJob(body.job);
        if (body.job?.status === "queued" || body.job?.status === "processing") timer = setTimeout(poll, 4000);
      } catch {
        if (!controller.signal.aborted) {
          setDisconnected(true);
          timer = setTimeout(poll, 8000);
        }
      }
    }
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [projectId, initial, followRetry]);

  async function retry() {
    if (!job?.retryable || retrying) return;
    setRetrying(true);
    try {
      const response = await fetch("/api/studio/customer-production", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ retryMontageJobId: job.id }),
        signal: AbortSignal.timeout(20_000),
      });
      const body = await response.json() as { job?: LocalMontageJobStatus; code?: string };
      if (body.code === "STALE_REVIEW_VERSION") {
        setJob({ ...job, code: body.code, retryable: false });
        return;
      }
      if (!response.ok || !body.job) throw new Error("RETRY_STATUS_UNAVAILABLE");
      setJob(body.job);
      setDisconnected(false);
      setFollowRetry({ id: job.id });
    } catch {
      setDisconnected(true);
      setFollowRetry({ id: job.id });
    } finally {
      setRetrying(false);
    }
  }

  if (!job && !disconnected) return null;
  return (
    <div className="s2-chat-line s2-chat-studio">
      <p role="status">{disconnected
        ? en ? "Studio can’t check the status right now. This does not mean your edit failed." : "Studio kan de status nu niet ophalen. Dat betekent niet dat je bewerking is mislukt."
        : job ? localMontageStatusText(job, en) : ""}</p>
      {job?.retryable ? <button className="s2-quiet" type="button" disabled={retrying || disconnected} onClick={() => void retry()}>
        {en ? "Retry this edit (0 HC)" : "Probeer deze bewerking opnieuw (0 HC)"}
      </button> : null}
      {job?.previewUrl && job.downloadUrl ? (
        <>
          <video controls src={job.previewUrl} style={{ width: "100%", maxWidth: 360 }} />
          <p><a href={job.downloadUrl}>{en ? "Download this version" : "Download deze versie"}</a></p>
          {showEditorLink && job.version ? <Link className="s2-quiet" href={studioEditorUrl(projectId, job.version)}>Open versie {job.version} in de editor</Link> : null}
        </>
      ) : null}
    </div>
  );
}
