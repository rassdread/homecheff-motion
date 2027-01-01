/** Recognizable customer download names. Safe for the customer UI. */

function slug(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function studioProductionDownloadName(input: {
  title?: string | null;
  action?: string | null;
  version: number;
  variant?: string | null;
}): string {
  const parts = [
    slug(input.title || "HomeCheff-Studio"),
    input.action ? slug(input.action) : "",
    `v${Math.max(1, Math.round(input.version) || 1)}`,
    input.variant ? slug(input.variant) : "",
  ].filter(Boolean);
  return `${parts.join("-")}.mp4`;
}
