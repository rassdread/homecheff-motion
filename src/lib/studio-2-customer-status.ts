export type StudioCustomerLocale = "nl" | "en";

const LABELS: Record<StudioCustomerLocale, Record<string, string>> = {
  nl: {
    generating: "Wordt gemaakt",
    processing: "Wordt verwerkt",
    rendering: "Wordt verwerkt",
    needs_action: "Actie nodig",
    pending: "In wachtrij",
    queued: "In wachtrij",
    completed: "Klaar",
    ready: "Klaar",
    succeeded: "Klaar",
    failed: "Mislukt",
    error: "Mislukt",
    draft: "Concept",
    archived: "Gearchiveerd",
    scene_pending: "Controleer je scène",
    fallback: "Bezig",
  },
  en: {
    generating: "Being made",
    processing: "Processing",
    rendering: "Processing",
    needs_action: "Action needed",
    pending: "Queued",
    queued: "Queued",
    completed: "Ready",
    ready: "Ready",
    succeeded: "Ready",
    failed: "Failed",
    error: "Failed",
    draft: "Draft",
    archived: "Archived",
    scene_pending: "Check your scene",
    fallback: "In progress",
  },
};

export type ProjectCardSource = {
  id: string;
  status: string;
  sourceProjectId?: string | null;
  sceneDecision?: string | null;
  previewUrl?: string | null;
  previewKind?: "image" | "video" | null;
};

export function customerProjectCard<T extends ProjectCardSource>(project: T, all: T[]) {
  const children = all.filter((row) => row.sourceProjectId === project.id);
  const completed = [...children].reverse().find((row) => row.status === "completed" || row.status === "ready");
  const chosen = completed ?? project;
  return {
    hrefId: chosen.id,
    status: completed ? "completed" : project.status,
    sceneDecision: completed ? null : project.sceneDecision ?? null,
    previewUrl: chosen.previewUrl ?? project.previewUrl ?? null,
    previewKind: chosen.previewKind ?? project.previewKind ?? null,
    laterCount: children.length,
  };
}

export function customerPlanLabel(plan: string, status: string, locale: string) {
  const en = locale === "en";
  const names: Record<string, string> = {
    free: en ? "Free" : "Gratis",
    creator: "Creator",
    pro: "Pro",
    studio: "Studio",
  };
  const planName = names[plan] ?? (plan && plan !== "none" ? plan : en ? "Unknown" : "Onbekend");
  const statusName = status === "active" ? (en ? "Active" : "Actief") : "";
  return statusName ? `${planName} · ${statusName}` : planName;
}

export function customerProjectStatus(input: {
  status?: string | null;
  sceneDecision?: string | null;
  locale?: StudioCustomerLocale;
}): string {
  const locale = input.locale === "en" ? "en" : "nl";
  const labels = LABELS[locale];
  if (input.sceneDecision === "pending") return labels.scene_pending;
  const key = (input.status ?? "").trim().toLowerCase();
  return labels[key] ?? labels.fallback;
}
