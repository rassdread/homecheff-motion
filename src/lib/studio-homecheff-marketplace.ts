/**
 * HomeCheff marketplace material for Studio.
 * Public visibility is not reuse permission. External AI use needs an allowed rights class.
 */

export const HOMECHEFF_CATALOG_SOURCE_ID = "00000000-0000-4000-8000-000000000055";

export type MarketplaceRightsClass =
  | "own_material"
  | "recorded_promo_permission"
  | "public_visible"
  | "no_confirmed_reuse"
  | "blocked_from_external_ai";

export type MarketplaceItem = {
  id: string;
  kind: "product" | "service" | "dish" | "profile" | "shop";
  title: string;
  description: string;
  media: { url: string }[];
  rights: MarketplaceRightsClass;
  maySendToExternalAi: boolean;
  sellerDisplayName: string | null;
};

export function classifyMarketplaceRights(input: {
  owner: boolean;
  publicVisible: boolean;
  recordedPromoPermission: boolean;
  blockedFromExternalAi?: boolean;
}): MarketplaceRightsClass {
  if (input.blockedFromExternalAi) return "blocked_from_external_ai";
  if (input.owner) return "own_material";
  if (input.recordedPromoPermission) return "recorded_promo_permission";
  if (input.publicVisible) return "public_visible";
  return "no_confirmed_reuse";
}

export function mayUseMarketplaceItem(rights: MarketplaceRightsClass): boolean {
  return rights === "own_material" || rights === "recorded_promo_permission";
}

export function marketplacePromptHint(items: MarketplaceItem[], request: string): string | null {
  const usable = items.filter((item) => mayUseMarketplaceItem(item.rights));
  if (usable.length === 0) return null;
  const needle = request.toLocaleLowerCase("nl");
  const match = usable.find((item) => needle.includes(item.title.toLocaleLowerCase("nl")) || item.title.toLocaleLowerCase("nl").split(/\s+/).some((word) => word.length > 3 && needle.includes(word)));
  const chosen = match ?? usable[0];
  return `Ik vond ${chosen.title} in je HomeCheff-aanbod. Zal ik die foto's en beschrijving gebruiken?`;
}
