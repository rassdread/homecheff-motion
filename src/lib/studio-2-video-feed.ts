/**
 * Groups versions of one project. The newest group is first.
 * Restoring a version adds a new row. It does not replace the approved file.
 */

export type FeedVersion = {
  id: string;
  projectId: string;
  projectName: string;
  version: string;
  createdAt: string;
  status: string;
  mediaUrl: string | null;
  hcUsed: number | null;
};

export type FeedGroup = {
  projectId: string;
  projectName: string;
  latest: FeedVersion;
  earlier: FeedVersion[];
};

export function groupVideoFeed(versions: FeedVersion[]): FeedGroup[] {
  const byProject = new Map<string, FeedVersion[]>();
  for (const version of versions) {
    const list = byProject.get(version.projectId) ?? [];
    list.push(version);
    byProject.set(version.projectId, list);
  }
  const groups = [...byProject.values()].map((list) => {
    const ordered = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      projectId: ordered[0].projectId,
      projectName: ordered[0].projectName,
      latest: ordered[0],
      earlier: ordered.slice(1),
    };
  });
  return groups.sort((a, b) => b.latest.createdAt.localeCompare(a.latest.createdAt));
}

export function restoreAsNewVersion(source: FeedVersion, createdAt: string): FeedVersion {
  return {
    ...source,
    id: `${source.id}-herstel`,
    version: `${source.version}-herstel`,
    createdAt,
    status: "hersteld als nieuwe versie",
    mediaUrl: source.mediaUrl,
  };
}
