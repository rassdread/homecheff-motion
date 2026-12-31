/**
 * Gate for Studio 2 pages. The media API stays a protected JSON/file route.
 * A browser that opens a file link is sent to the Studio player instead.
 */

import { isPublicStudioSurface, studioLoginDestination } from "@/lib/identity/return-path";
import { isStudioWorkspacePath } from "@/lib/studio-2-paths";
import {
  editorLandingHasDeepLink,
  publishLandingHasDeepLink,
  studioRouteNeedsRootPage,
} from "@/lib/studio-product-landing-routes";

export type StudioAccessProblem = "auth" | "forbidden" | "missing" | "failed";

export function studioLibraryMediaEditorHref(assetId: string, focus?: string): string {
  const path = `/studio/app/library/media/${encodeURIComponent(assetId)}/edit`;
  return focus ? `${path}?${new URLSearchParams({ focus })}` : path;
}

export function studioPageNeedsSession(pathname: string, search = ""): boolean {
  const path = pathname.split("?")[0] || "/";
  if (!isStudioWorkspacePath(path, search)) return false;
  if (path === "/login" || path.startsWith("/login/")) return false;
  if (path === "/signup" || path.startsWith("/signup/")) return false;
  if (path.startsWith("/auth/sso/")) return false;
  if (isPublicStudioSurface(path)) return false;
  return true;
}

/** Admin HTML must not render for anonymous visitors, including RSC payloads. */
export function adminPageNeedsSession(pathname: string): boolean {
  const path = pathname.split("?")[0] || "/";
  return path === "/admin" || path.startsWith("/admin/");
}

function hostName(value: string | null | undefined): string {
  return (value ?? "").split(",")[0]?.trim().split(":")[0]?.toLowerCase() ?? "";
}

/** Local signed review pages may open without a Studio session. Production hosts stay closed. */
export function localOwnerReviewPageAllowed(input: {
  pathname: string;
  search?: string;
  host: string | null;
  forwardedHost?: string | null;
  vercel?: string | null;
  render?: string | null;
}): boolean {
  if (input.vercel === "1" || input.render === "true") return false;
  const host = hostName(input.host);
  if (host !== "localhost" && host !== "127.0.0.1") return false;
  const forwarded = hostName(input.forwardedHost);
  if (forwarded && forwarded !== "localhost" && forwarded !== "127.0.0.1") return false;
  if (!/^\/studio\/app\/projects\/[^/]+\/review$/.test(input.pathname.split("?")[0] || "")) return false;
  const search = input.search?.startsWith("?") ? input.search.slice(1) : (input.search ?? "");
  return Boolean(new URLSearchParams(search).get("token"));
}

/**
 * Signed-in customers open Studio 2.0.
 * Public pages and existing Studio deep links stay where they are.
 */
export function authenticatedStudioEntry(pathname: string, search: URLSearchParams): string | null {
  const path = pathname.split("?")[0] || "/";
  if (path === "/studio" && studioRouteNeedsRootPage(search)) return null;
  if (path === "/" || path === "/studio") return "/studio/app";
  return null;
}

/** Where a signed-in customer should land instead of a public page. */
export function signedInStudioDestination(pathname: string, search: URLSearchParams): string | null {
  return authenticatedStudioEntry(pathname, search) ?? signedInLegacyCustomerEntry(pathname, search);
}

/** Rewrite a validated return path so a finished sign-in opens Studio 2.0. */
export function signedInReturnPath(returnTo: string): string {
  const queryAt = returnTo.indexOf("?");
  const path = queryAt >= 0 ? returnTo.slice(0, queryAt) : returnTo;
  const search = new URLSearchParams(queryAt >= 0 ? returnTo.slice(queryAt + 1) : "");
  return signedInStudioDestination(path, search) ?? returnTo;
}

function withSearch(path: string, search: URLSearchParams): string {
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

/** Signed-in customers leave the public product page and open the existing tool. */
export function signedInLegacyCustomerEntry(pathname: string, search: URLSearchParams): string | null {
  const path = pathname.split("?")[0] || "/";
  if (path === "/editor") {
    if (editorLandingHasDeepLink(search)) return null;
    return withSearch("/editor/start", search);
  }
  if (path === "/publish") {
    if (publishLandingHasDeepLink(search)) return null;
    return withSearch("/publish/start", search);
  }
  if (path === "/library") return withSearch("/studio/app/library", search);
  if (path === "/usage") return withSearch("/mijn-verbruik", search);
  if (path === "/affiliate") return "/studio/app/account/affiliate";
  return null;
}

export function studioLoginHref(destination: string): string {
  return `/login?returnTo=${encodeURIComponent(studioLoginDestination(destination))}`;
}

export function studioAccessProblem(status: number): StudioAccessProblem {
  if (status === 401) return "auth";
  if (status === 403) return "forbidden";
  if (status === 404) return "missing";
  return "failed";
}

export function studioAccessCopy(problem: StudioAccessProblem, english: boolean): { title: string; body: string } {
  if (problem === "auth") {
    return english
      ? { title: "Sign in to continue", body: "This file stays in your account. After signing in you return here." }
      : { title: "Log in om verder te gaan", body: "Dit bestand blijft in je account. Na het inloggen kom je hier terug." };
  }
  if (problem === "forbidden") {
    return english
      ? { title: "This account cannot open it", body: "The file belongs to another account." }
      : { title: "Dit account kan het niet openen", body: "Het bestand hoort bij een ander account." };
  }
  if (problem === "missing") {
    return english
      ? { title: "This file is not in this account", body: "Check the link or go back to your media." }
      : { title: "Dit bestand staat niet in dit account", body: "Controleer de link of ga terug naar je media." };
  }
  return english
    ? { title: "The file could not be opened", body: "Try again. Your original file stays where it is." }
    : { title: "Het bestand kon niet worden geopend", body: "Probeer het opnieuw. Je originele bestand blijft staan." };
}

/** Browser address-bar visits go to the player. Video playback and downloads stay on the API. */
export function mediaDocumentWatchPath(input: {
  assetId: string;
  accept: string;
  edit: string | null;
  download: string | null;
  range: string | null;
}): string | null {
  if (!/^[a-z0-9]{10,40}$/i.test(input.assetId)) return null;
  if (!input.accept.toLowerCase().includes("text/html")) return null;
  if (input.edit === "1" || input.download === "1" || input.range) return null;
  return `/studio/app/library/media/${input.assetId}`;
}
