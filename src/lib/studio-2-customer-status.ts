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
