export type StudioCustomerLocale = "nl" | "en";

const LABELS: Record<StudioCustomerLocale, Record<string, string>> = {
  nl: {
    generating: "We maken de beelden.",
    processing: "We brengen je verhaal tot leven.",
    rendering: "We leggen de laatste hand aan je video.",
    needs_action: "Actie nodig",
    pending: "In wachtrij",
    queued: "In wachtrij",
    needs_review: "We kijken je video nog even intern na.",
    awaiting_first_approval: "Je beelden en geluid staan klaar.",
    awaiting_final_approval: "Je video is klaar.",
    animating: "We brengen je verhaal tot leven.",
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
    generating: "We are making the pictures.",
    processing: "We are bringing your story to life.",
    rendering: "We are putting the last touches on your video.",
    needs_action: "Action needed",
    pending: "Queued",
    queued: "Queued",
    needs_review: "We are reviewing your video internally.",
    awaiting_first_approval: "Your pictures and sound are ready.",
    awaiting_final_approval: "Your video is ready.",
    animating: "We are bringing your story to life.",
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
