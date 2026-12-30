"use client";

import { useEffect, useState } from "react";
import { localMontageStatusText, type LocalMontageJobStatus } from "@/lib/studio-local-montage-status";

export function LocalMontageProgress({ projectId, initial, en }: {
  projectId: string;
  initial?: LocalMontageJobStatus | null;
  en: boolean;
}) {
  const [job, setJob] = useState(initial ?? null);
  const [disconnected, setDisconnected] = useState(false);

  useEffect(() => {
    if (initial?.status === "succeeded" || initial?.status === "failed") return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const query = new URLSearchParams({ montageStatus: "1", projectId });
    if (initial?.id) query.set("jobId", initial.id);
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
  }, [projectId, initial]);

  if (!job && !disconnected) return null;
  return (
    <div className="s2-chat-line s2-chat-studio">
      <p role="status">{disconnected
        ? en ? "Studio can’t check the status right now. This does not mean your edit failed." : "Studio kan de status nu niet ophalen. Dat betekent niet dat je bewerking is mislukt."
        : job ? localMontageStatusText(job, en) : ""}</p>
      {job?.previewUrl && job.downloadUrl ? (
        <>
          <video controls src={job.previewUrl} style={{ width: "100%", maxWidth: 360 }} />
          <p><a href={job.downloadUrl}>{en ? "Download this version" : "Download deze versie"}</a></p>
        </>
      ) : null}
    </div>
  );
}
