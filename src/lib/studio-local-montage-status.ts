export type LocalMontageStage = "sources" | "montage" | "verification" | "storage";

export type LocalMontageMeasurements = {
  montageMs: number;
  verificationMs: number;
  storageMs: number;
  sourcePreparationMs?: number;
  sourceDownloadMs?: number;
};

export type LocalMontageJobStatus = {
  id: string;
  projectId: string;
  status: "queued" | "processing" | "succeeded" | "failed";
  stage: LocalMontageStage | null;
  version: number | null;
  previewUrl: string | null;
  downloadUrl: string | null;
  code: string | null;
  retryable?: boolean;
  queuedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  measurements: LocalMontageMeasurements | null;
};

export function localMontageMedia(projectId: string, version: number) {
  const previewUrl = `/api/studio/owned-media?projectId=${encodeURIComponent(projectId)}&kind=live-previous&id=${version}`;
  return { previewUrl, downloadUrl: `${previewUrl}&download=1` };
}

export function localMontageStatusText(job: LocalMontageJobStatus, en: boolean): string {
  switch (job.status) {
    case "queued": return en ? "Your private edit is queued. You can reopen this chat later." : "Je privébewerking staat in de wachtrij. Je kunt deze chat later heropenen.";
    case "succeeded": return en ? `Private version ${job.version} is ready. Cost: 0 HC.` : `Privéversie ${job.version} is klaar. Kosten: 0 HC.`;
    case "failed":
      if (job.code === "STALE_REVIEW_VERSION") return en ? "The source version changed. Ask for a new proposal." : "De bronversie is gewijzigd. Vraag een nieuw voorstel aan.";
      if (job.code === "CAPTION_TEXT_NOT_UNIQUE") return en ? "The text must occur once in the existing subtitles." : "Die tekst moet één keer voorkomen in de bestaande ondertiteling.";
      return en ? "The edit did not finish. Previous versions are still available. No HC was charged." : "De bewerking is niet afgerond. Eerdere versies blijven beschikbaar. Er is niets afgeschreven.";
    case "processing":
      switch (job.stage) {
        case "sources": return en ? "Checking and loading source media…" : "Studio controleert en laadt de bronbestanden…";
        case "verification": return en ? "Checking the export…" : "Studio controleert de export…";
        case "storage": return en ? "Saving your private version…" : "Studio slaat je privéversie op…";
        default: return en ? "Rendering your private edit…" : "Studio rendert je privébewerking…";
      }
  }
}
