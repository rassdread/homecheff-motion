/**
 * One HomeCheff app shell for Marketplace, Studio and Growth.
 * Last platform is remembered. Tokens are never copied across domains.
 */

export type HomecheffPlatform = "marketplace" | "studio" | "growth";

export const PLATFORM_CHOICES: Array<{ id: HomecheffPlatform; label: string; origin: string }> = [
  { id: "marketplace", label: "HomeCheff Marktplaats", origin: "https://homecheff.eu" },
  { id: "studio", label: "HomeCheff Studio", origin: "https://studio.homecheff.eu" },
  { id: "growth", label: "HomeCheff Growth", origin: "https://growth.homecheff.eu" },
];

export const LAST_PLATFORM_KEY = "hc-last-platform";
export const ALWAYS_START_LAST_KEY = "hc-always-start-last-platform";

export function parsePlatform(value: string | null | undefined): HomecheffPlatform | null {
  return value === "marketplace" || value === "studio" || value === "growth" ? value : null;
}

export function nextLaunchPlatform(input: {
  lastPlatform: HomecheffPlatform | null;
  alwaysStartLast: boolean;
  firstOpen: boolean;
}): HomecheffPlatform | "chooser" {
  if (input.firstOpen || !input.alwaysStartLast || !input.lastPlatform) return "chooser";
  return input.lastPlatform;
}

export function platformSwitchHref(platform: HomecheffPlatform, options?: { local?: boolean }): string {
  if (options?.local) {
    if (platform === "studio") return "/studio/app";
    if (platform === "marketplace") return "/studio/platforms?stay=marketplace";
    return "/studio/platforms?stay=growth";
  }
  return PLATFORM_CHOICES.find((item) => item.id === platform)?.origin ?? "https://homecheff.eu";
}

export function isLocalUnifiedHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

export function unsafeCrossDomainTokenTransfer(): false {
  return false;
}

export function notificationOpensPlatform(kind: "marketplace" | "studio" | "growth"): HomecheffPlatform {
  return kind;
}

export function deepLinkFor(platform: HomecheffPlatform, path: string): string {
  const origin = PLATFORM_CHOICES.find((item) => item.id === platform)?.origin ?? "https://homecheff.eu";
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${origin}${clean}`;
}

export function oauthReturnKeepsPlatform(platform: HomecheffPlatform): HomecheffPlatform {
  return platform;
}

export function loggedOutNotificationFallsBackToLogin(loggedIn: boolean): "login" | "object" {
  return loggedIn ? "object" : "login";
}
