import {
  editorLandingHasDeepLink,
  publishLandingHasDeepLink,
  studioRouteNeedsRootPage,
} from "@/lib/studio-product-landing-routes";

const WORKSPACE_PREFIXES = [
  "/studio/app",
  "/studio/creative",
  "/studio/characters",
  "/studio/assets",
  "/studio/locations",
  "/studio/worlds",
  "/studio/props",
  "/studio/storyboards",
  "/studio/photo-video",
  "/studio/my-studio",
  "/studio/account",
  "/studio/workspace",
  "/studio/experience",
  "/studio/production",
  "/studio/quick-ad",
  "/studio/simple",
  "/studio/from",
  "/videos",
  "/animate",
  "/editor/start",
  "/editor/fuse",
  "/editor/transform",
  "/motion",
  "/publish/start",
  "/projects",
  "/mijn-verbruik",
  "/account",
  "/login",
  "/signup",
  "/auth/sso/error",
];

/** Public examples stay on the marketing site. */
const PUBLIC_SURFACE_PREFIXES = ["/motion/examples", "/editor/examples", "/publish/examples", "/studio/examples"];

/** Customer routes that use the Studio 2.0 shell instead of the public website. */
export function isStudioWorkspacePath(pathname: string, search = ""): boolean {
  const path = pathname.split("?")[0] || "/";
  if (PUBLIC_SURFACE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
    return false;
  }
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (path === "/studio") return studioRouteNeedsRootPage(params);
  if (path === "/editor") return editorLandingHasDeepLink(params);
  if (path === "/publish") return publishLandingHasDeepLink(params);
  return WORKSPACE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}
