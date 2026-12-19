/**
 * Product placement from a customer sentence.
 * The catalog comes from the project. Nothing here is tied to one episode's file names.
 */

export type CatalogProduct = {
  id: string;
  kind: "boompje" | "ster" | "anders";
  role: string;
  colors: string[];
  features: string[];
  usable: boolean;
  src: string;
};

export type ProductLayer = {
  id: string;
  visible: boolean;
  x: number;
  scale: number;
  opacity: number;
  onEnding: boolean;
};

export type ProductLayout = {
  focusId: string | null;
  layers: ProductLayer[];
  reusable: boolean;
  note: string;
  hiddenIds: string[];
  camera: "wide" | "close" | "bow";
};

const COLOR_WORDS: Array<[RegExp, string]> = [
  [/paars/, "paars"],
  [/goud/, "goud"],
  [/zwart/, "zwart"],
  [/rood/, "rood"],
  [/groen/, "groen"],
  [/blauw/, "blauw"],
  [/wit/, "wit"],
];

export function emptyLayout(items: CatalogProduct[]): ProductLayout {
  return {
    focusId: null,
    reusable: true,
    note: "",
    hiddenIds: [],
    camera: "wide",
    layers: items.map((item) => ({
      id: item.id,
      visible: false,
      x: 0.5,
      scale: 1,
      opacity: item.kind === "ster" ? 0.7 : 1,
      onEnding: false,
    })),
  };
}

export function layoutAfterBrief(items: CatalogProduct[]): ProductLayout {
  const layout = emptyLayout(items);
  const hero = items.find((item) => item.colors.includes("paars") && item.kind === "boompje");
  layout.focusId = hero?.id ?? null;
  layout.note = "De paarse staat vooraan. Sterren zijn decoratie.";
  for (const layer of layout.layers) {
    const item = items.find((candidate) => candidate.id === layer.id);
    if (!item || !item.usable) continue;
    if (item.kind === "boompje" || item.kind === "ster") layer.visible = true;
    if (item.id === hero?.id) {
      layer.x = 0.29;
      layer.scale = 1.15;
    }
    if (item.colors[0] === "rood" && item.kind === "boompje") layer.x = 0.51;
    if (item.kind === "ster") layer.opacity = 0.55;
    layer.onEnding = item.kind === "boompje";
  }
  const held = items.filter((item) => !item.usable).length;
  if (held > 0) layout.note += ` ${held} uitsnede${held === 1 ? "" : "s"} zijn niet schoon genoeg en blijven uit beeld.`;
  return layout;
}

function mentioned(items: CatalogProduct[], text: string, focusId: string | null): CatalogProduct[] {
  const colors = COLOR_WORDS.filter(([pattern]) => pattern.test(text)).map(([, color]) => color);
  const byColor = colors.length ? items.filter((item) => item.colors.some((color) => colors.includes(color))) : [];
  const primary = colors.length === 1 ? byColor.filter((item) => item.colors[0] === colors[0]) : [];
  const narrowed = primary.length > 0 ? primary : byColor;
  if (/strikje/.test(text)) {
    const featured = items.filter((item) => item.features.some((feature) => /strik/.test(feature)));
    if (featured.length === 1) return featured;
    if (narrowed.length === 1) return narrowed;
  }
  if (/ster/.test(text)) return items.filter((item) => item.kind === "ster");
  if (/boompje|product/.test(text) && colors.length === 0) return items.filter((item) => item.kind === "boompje");
  if (narrowed.length > 0) return narrowed;
  if (/hem|haar|die\b/.test(text) && focusId) {
    const focused = items.find((item) => item.id === focusId);
    return focused ? [focused] : [];
  }
  return [];
}

export function applyProductSentence(
  items: CatalogProduct[],
  current: ProductLayout,
  message: string,
): { layout: ProductLayout; changed: boolean; summary: string; handled: boolean } {
  const text = message.toLocaleLowerCase("nl");
  const placement = /(vooraan|naar links|naar rechts|subtiel|weg|terug|groter|op het einde|opnieuw gebruiken|echte producten|strikje|sterren|verander verder niks)/.test(text);
  if (!placement) return { layout: current, changed: false, summary: "", handled: false };
  if (/verander verder niks/.test(text)) {
    return { layout: current, changed: false, summary: "Er is niets veranderd.", handled: true };
  }
  if (/opnieuw gebruiken/.test(text)) {
    return {
      layout: { ...current, reusable: true },
      changed: true,
      summary: "Ja. Deze producten blijven in je bibliotheek en kun je later opnieuw kiezen.",
      handled: true,
    };
  }
  if (/echte producten|toestemming/.test(text)) {
    const next = layoutAfterBrief(items);
    return { layout: next, changed: true, summary: next.note, handled: true };
  }
  if (/maar terug/.test(text)) {
    const restore = new Set(current.hiddenIds);
    const layers = current.layers.map((layer) => restore.has(layer.id) ? { ...layer, visible: true } : layer);
    return {
      layout: { ...current, layers, hiddenIds: [], note: "Het weggehaalde product staat weer aan." },
      changed: restore.size > 0,
      summary: restore.size ? "Het product staat weer in beeld." : "Er was niets om terug te zetten.",
      handled: true,
    };
  }
  const selected = mentioned(items, text, current.focusId);
  if (selected.length === 0) {
    return { layout: current, changed: false, summary: "Welk product bedoel je?", handled: true };
  }
  const ids = new Set(selected.map((item) => item.id));
  const layers = current.layers.map((layer) => {
    if (!ids.has(layer.id)) return layer;
    const next = { ...layer };
    if (/weg/.test(text)) next.visible = false;
    if (/vooraan/.test(text)) {
      next.visible = true;
      next.scale = Math.min(1.6, next.scale + 0.2);
      next.x = Math.max(0.04, next.x - 0.08);
    }
    if (/naar links/.test(text)) next.x = Math.max(0, next.x - 0.08);
    if (/naar rechts/.test(text)) next.x = Math.min(0.8, next.x + 0.08);
    if (/subtiel/.test(text)) next.opacity = Math.max(0.25, next.opacity - 0.2);
    if (/groter/.test(text)) next.scale = Math.min(1.8, next.scale + 0.15);
    if (/op het einde/.test(text)) next.onEnding = true;
    if (/strikje/.test(text)) next.scale = Math.min(1.8, next.scale + 0.1);
    return next;
  });
  const unusable = selected.filter((item) => !item.usable).map((item) => item.colors[0] ?? item.kind);
  const summary = unusable.length
    ? `De plaatsing is aangepast. De uitsnede van ${unusable.join(" en ")} is niet schoon genoeg en blijft uit beeld.`
    : "De plaatsing is aangepast. De rest blijft staan.";
  const hiddenIds = /weg/.test(text) ? selected.map((item) => item.id) : current.hiddenIds;
  const camera = /strikje/.test(text) ? "bow" as const : current.camera;
  return {
    layout: { ...current, focusId: selected[0]?.id ?? current.focusId, layers, hiddenIds, camera, note: summary },
    changed: true,
    summary,
    handled: true,
  };
}

const CUT = "/api/studio/customer-image-order?result=cut-";

export const LAMP_PRODUCTS: CatalogProduct[] = [
  { id: "ef4832aa17b670a7", kind: "boompje", role: "hoofdproduct", colors: ["paars", "groen"], features: ["strikje", "lieveheersbeestje"], usable: true, src: `${CUT}ef4832aa17b670a7` },
  { id: "8e54ba04e524133a", kind: "boompje", role: "aanvullend", colors: ["rood", "groen"], features: [], usable: true, src: `${CUT}8e54ba04e524133a` },
  { id: "2f0c9409d38efa49", kind: "boompje", role: "aanvullend", colors: ["zwart"], features: [], usable: false, src: `${CUT}2f0c9409d38efa49` },
  { id: "7e0d8d43454a1753", kind: "boompje", role: "aanvullend", colors: ["goud", "zwart"], features: ["hanger"], usable: false, src: `${CUT}7e0d8d43454a1753` },
  { id: "10bb6d978b833a34", kind: "ster", role: "decoratie", colors: ["blauw", "wit"], features: [], usable: true, src: `${CUT}10bb6d978b833a34` },
  { id: "ba0d17927979abc3", kind: "ster", role: "decoratie", colors: ["rood", "groen"], features: ["lint"], usable: true, src: `${CUT}ba0d17927979abc3` },
  { id: "8b6eba487c0f9ce8", kind: "ster", role: "decoratie", colors: ["rood", "blauw", "groen", "paars"], features: ["lint"], usable: true, src: `${CUT}8b6eba487c0f9ce8` },
];
