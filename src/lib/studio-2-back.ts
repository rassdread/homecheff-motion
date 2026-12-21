import { getMotionActionPreset, isMotionActionPresetId } from "@/lib/motion-action-presets";

export type StudioBackLink = {
  href: string;
  nl: string;
  en: string;
};

function presetCategoryGroup(id: string): string | null {
  if (!isMotionActionPresetId(id)) return null;
  const preset = getMotionActionPreset(id);
  if (!preset) return null;
  if (id === "red_carpet_moment" || id === "fashion_runway" || id === "fans_recognize_me") return "glamour";
  if (preset.category === "sports") return "sport";
  if (preset.category === "comedy") return "humor";
  if (preset.category === "dance") return "dance";
  if (preset.category === "adventure") return "adventure";
  return null;
}

/** Logical previous screen. Direct links fall back here instead of browser history. */
export function studioBackTarget(pathname: string, search = ""): StudioBackLink | null {
  const path = pathname.split("?")[0] || "/";
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (path === "/studio/app" || path === "/login" || path === "/signup") return null;
  if (path.startsWith("/studio/app/proposal")) return { href: "/studio/app", nl: "Studio", en: "Studio" };
  if (path === "/studio/app/projects" || path === "/studio/app/library" || path === "/studio/app/account") return null;
  if (path === "/studio/app/series" || path === "/studio/app/episodes" || path === "/studio/app/downloads" || path === "/studio/app/versions") {
    return { href: "/studio/app/projects", nl: "Producties", en: "Productions" };
  }
  if (path.startsWith("/studio/app/projects/")) return { href: "/studio/app/projects", nl: "Projecten", en: "Projects" };
  if (path.includes("/library/media/")) return { href: "/studio/app/library/media", nl: "Mijn media", en: "My media" };
  if (path.startsWith("/studio/app/library/personages/")) return { href: "/studio/app/library/personages", nl: "Personages", en: "Characters" };
  if (path.startsWith("/studio/app/library/")) return { href: "/studio/app/library", nl: "Bibliotheek", en: "Library" };
  if (path.startsWith("/studio/app/account/")) return { href: "/studio/app/account", nl: "Account", en: "Account" };
  if (path.startsWith("/studio/app/presets")) {
    const group = params.get("group");
    if (group) return { href: "/studio/app/presets", nl: "Presets", en: "Presets" };
    return { href: "/studio/app", nl: "Studio", en: "Studio" };
  }
  if (path.startsWith("/studio/creative")) {
    const group = params.get("group") || presetCategoryGroup(params.get("preset") ?? "");
    return { href: group ? `/studio/app/presets?group=${encodeURIComponent(group)}` : "/studio/app/presets", nl: "Presets", en: "Presets" };
  }
  if (path.startsWith("/studio/characters/") || path.startsWith("/studio/app/library/personages")) {
    return { href: "/studio/app/library/personages", nl: "Personages", en: "Characters" };
  }
  if (path.startsWith("/studio/photo-video") || path.startsWith("/studio/assets") || path.startsWith("/studio/locations") || path.startsWith("/studio/worlds") || path.startsWith("/studio/props")) {
    return { href: "/studio/app/library", nl: "Bibliotheek", en: "Library" };
  }
  const historicalProject = path.match(/^\/videos\/([^/]+)\/(?:versions|edit-version)$/);
  if (historicalProject) return { href: `/videos/${historicalProject[1]}`, nl: "Project", en: "Project" };
  if (path.startsWith("/videos/")) return { href: "/studio/app/projects", nl: "Projecten", en: "Projects" };
  if (path.startsWith("/animate/instant")) return { href: "/studio/app", nl: "Studio", en: "Studio" };
  if (path.startsWith("/animate/")) return { href: "/studio/app/projects", nl: "Projecten", en: "Projects" };
  if (path.startsWith("/projects")) return { href: "/studio/app/projects", nl: "Projecten", en: "Projects" };
  if (path.startsWith("/mijn-verbruik")) return { href: "/studio/app/account", nl: "Account", en: "Account" };
  if (
    path.startsWith("/motion") ||
    path === "/editor" ||
    path.startsWith("/editor/") ||
    path === "/publish" ||
    path.startsWith("/publish/") ||
    path.startsWith("/studio/experience") ||
    path.startsWith("/studio/production") ||
    path.startsWith("/studio/quick-ad") ||
    path.startsWith("/studio/simple") ||
    path.startsWith("/studio/from") ||
    path === "/studio"
  ) {
    return { href: "/studio/app", nl: "Studio", en: "Studio" };
  }
  return { href: "/studio/app", nl: "Studio", en: "Studio" };
}
