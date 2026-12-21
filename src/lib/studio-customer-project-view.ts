/**
 * Customer-facing project list fields.
 * Imported official episodes keep a sourceProjectId that belongs to another owner.
 * Those copies stay visible. Later versions of the same owner's project stay grouped.
 */

import { customerMediaUrl } from "@/lib/studio-private-media";

export type CustomerProjectListItem = {
  id: string;
  title?: string | null;
  sourceProjectId?: string | null;
  bundleKey?: string | null;
  series?: unknown;
};

export function officialEpisodeNumber(input: {
  title?: string | null;
  bundleKey?: string | null;
  series?: unknown;
}): number | null {
  if (input.series && typeof input.series === "object" && "episode" in input.series) {
    const episode = (input.series as { episode?: unknown }).episode;
    if (typeof episode === "number" && Number.isInteger(episode) && episode > 0) return episode;
  }
  const bundle = input.bundleKey ?? "";
  const fromBundle = /episode-(\d+)/i.exec(bundle);
  if (fromBundle) return Number(fromBundle[1]);
  const title = input.title ?? "";
  if (/alles uit eigen tuin/i.test(title)) return 1;
  if (/onder de lampen/i.test(title)) return 2;
  if (/o dennenboom|dennenboom/i.test(title)) return 3;
  const fromTitle = /aflevering\s+(\d+)/i.exec(title);
  return fromTitle ? Number(fromTitle[1]) : null;
}

export function visibleCustomerProjects<T extends CustomerProjectListItem>(projects: T[]): T[] {
  const ownedIds = new Set(projects.map((project) => project.id));
  return projects.filter((project) => !project.sourceProjectId || !ownedIds.has(project.sourceProjectId));
}

export function authenticatedProjectMediaUrl(projectId: string, version: number | null | undefined): string | null {
  if (!projectId || !version) return null;
  return customerMediaUrl(projectId, version);
}

export function authenticatedDownloadUrl(projectId: string, version: number | null | undefined): string | null {
  const media = authenticatedProjectMediaUrl(projectId, version);
  return media ? `${media}&download=1` : null;
}

export function customerAssetUrl(projectId: string, version: number, asset: string): string {
  return `${customerMediaUrl(projectId, version)}&asset=${encodeURIComponent(asset)}`;
}
