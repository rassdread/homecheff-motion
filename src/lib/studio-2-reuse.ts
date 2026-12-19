/**
 * Reuse of an existing production: edit, sequel, or a new project from selected parts.
 * Daily orders use the shape of the sentence, not a fixed list of example businesses.
 * Prices and dates already stored are not treated as still current.
 */

export type ReuseIntent = "edit" | "sequel" | "template" | "campaign" | "independent" | "brainstorm" | "cost";

export type WorkClass = "setting" | "local-edit" | "text" | "speech" | "lipsync" | "plate" | "motion" | "scene" | "full";

export type BusinessProfile = {
  name: string;
  description: string;
  trade: string;
  offers: string[];
  audience: string;
  place: string;
  area: string;
  website: string;
  contact: string;
  confirmed: string[];
  brand: {
    colors: string[];
    fonts: string[];
    slogan: string;
    intro: string;
    outro: string;
    cta: string;
    logoPosition: string;
  };
  presentation: {
    presenter: string;
    characters: string[];
    voices: string[];
    language: string;
    tone: string;
    humor: string;
    look: string;
    music: string;
    seconds: number | null;
    aspect: string;
  };
  campaigns: Array<{
    name: string;
    goal: string;
    audience: string;
    videos: string[];
    offers: string[];
    products: string[];
    preferences: string[];
  }>;
};

export function emptyBusinessProfile(): BusinessProfile {
  return {
    name: "",
    description: "",
    trade: "",
    offers: [],
    audience: "",
    place: "",
    area: "",
    website: "",
    contact: "",
    confirmed: [],
    brand: { colors: [], fonts: [], slogan: "", intro: "", outro: "", cta: "", logoPosition: "linksboven" },
    presentation: {
      presenter: "",
      characters: [],
      voices: [],
      language: "",
      tone: "",
      humor: "",
      look: "",
      music: "",
      seconds: null,
      aspect: "",
    },
    campaigns: [],
  };
}

export function classifyReuseIntent(message: string): ReuseIntent {
  const text = message.toLocaleLowerCase("nl");
  if (/(wat kost|hoeveel kost|kostenvergelijk|vergelijk de kost)/.test(text)) return "cost";
  if (/(vervolg|volgende aflevering|nieuwe aflevering|aflevering \d|maak aflevering)/.test(text)) return "sequel";
  if (/(nieuwe campagne|campagne starten|campagne voor)/.test(text)) return "campaign";
  if (/(iets heel anders|volledig nieuw|zelfstandige productie|ander onderwerp)/.test(text)) return "independent";
  if (/(bedenk|brainstorm|iets nieuws voor)/.test(text) && !/\bmaak\b/.test(text)) return "brainstorm";
  if (/(afsluiting|eindtekst)/.test(text) && /(zelfde|vorige keer|hergebruik)/.test(text)) return "edit";
  if (/(kleding|outfit|kleren)/.test(text) && /(dezelfde|vorige)/.test(text)) return "edit";
  if (/(als basis|dezelfde soort|vergelijkbare video|zelfde stijl|dezelfde stijl|vorige week|afgelopen|zo'n filmpje|zo’n filmpje|net heb gestuurd|net gestuurd|andere vestiging|dezelfde reclame|gebruik dezelfde)/.test(text)) return "template";
  if (/(in plaats van|vandaag hebben we|plekken vrij|plekjes vrij|beschikbaar)/.test(text) && /(filmpje|video|story|reclame|maak)/.test(text)) return "template";
  return "edit";
}

export type NamedProject = { id: string; title: string };

export function chooseReuseProject(message: string, projects: NamedProject[], selectedTitle: string | null): { title: string | null; question: string | null } {
  const text = message.toLocaleLowerCase("nl");
  const named = projects.find((project) => project.title && text.includes(project.title.toLocaleLowerCase("nl")));
  if (named) return { title: named.title, question: null };
  if (selectedTitle) return { title: selectedTitle, question: null };
  const vague = /(vorige week|afgelopen|vrijdag|zo'n filmpje|zo’n filmpje|die video|dezelfde reclame)/.test(text);
  if (vague && projects.length > 1) return { title: null, question: "Welke eerdere video moet de basis zijn?" };
  if (projects.length === 1) return { title: projects[0]?.title ?? null, question: null };
  return { title: null, question: null };
}

const PRICE = /(?:€|eur(?:o)?)\s?\d+(?:[.,]\d{1,2})?|\b\d+[.,]\d{2}\b/;

export type RecurringPlan = {
  summary: string;
  reused: string[];
  fresh: string[];
  temporary: string[];
  questions: string[];
  unknown: string[];
  aspect: string | null;
  work: WorkClass;
};

export function planRecurringBrief(message: string, profile: BusinessProfile | null): RecurringPlan | null {
  const text = message.toLocaleLowerCase("nl");
  const price = message.match(PRICE)?.[0] ?? null;
  const numberWord: Record<string, string> = { een: "1", twee: "2", drie: "3", vier: "4", vijf: "5", zes: "6", zeven: "7", acht: "8", negen: "9", tien: "10" };
  const near = text.match(/\b(\d+|een|twee|drie|vier|vijf|zes|zeven|acht|negen|tien)\s+(?:plek|plaats|vrij)/);
  const count = near ? (numberWord[near[1]] ?? near[1]) : null;
  const availability = /(vrij|plek|beschikbaar)/.test(text);
  const asksVideo = /(filmpje|video|story|reclame|maak)/.test(text);
  const sameWork = /(zelfde stijl|dezelfde stijl|deze producten|nieuwe aanbieding|foto's|fotos)/.test(text);
  if (!asksVideo && !price && !availability && !sameWork) return null;
  if (/(vervolg|nieuwe aflevering|volgende aflevering)/.test(text)) return null;
  const brand = profile?.name ? [`huisstijl van ${profile.name}`] : [];
  if (profile?.brand.cta) brand.push("call-to-action");
  if (profile?.presentation.presenter) brand.push(`presentatie: ${profile.presentation.presenter}`);
  if (profile?.presentation.music) brand.push(`muziekvoorkeur: ${profile.presentation.music}`);
  const fresh: string[] = [];
  const temporary: string[] = [];
  if (price) fresh.push(`prijs uit deze opdracht: ${price}`);
  if (/(in plaats van)/.test(text)) fresh.push("het aanbod uit deze zin vervangt het vorige aanbod");
  if (availability && count) temporary.push(`${count} plekken, alleen voor deze video`);
  const questions: string[] = [];
  if (asksVideo && !price && !availability && !/(zelfde stijl|dezelfde stijl|foto|deze producten)/.test(text) && !profile?.name) {
    questions.push("Voor welk aanbod is deze video?");
  }
  if (availability) questions.push(...(temporary.length ? [] : ["Hoeveel plekken zijn er, en voor wanneer?"]));
  const aspect = availability || /(story|social)/.test(text) ? "9:16" : profile?.presentation.aspect || null;
  const summary = [
    "Dit wordt een nieuwe video. Eerdere prijzen, aanbiedingen en data blijven niet automatisch actueel.",
    brand.length ? `Hergebruik: ${brand.join(", ")}.` : "Er is nog geen bedrijfsprofiel om te hergebruiken.",
    fresh.length ? `Nieuw uit deze zin: ${fresh.join("; ")}.` : "",
    temporary.length ? `Tijdelijk: ${temporary.join("; ")}. Er worden geen afspraakmomenten bij verzonnen.` : "",
    /(andere grap)/.test(text) ? "De vorige grap wordt niet herhaald." : "",
  ].filter(Boolean).join(" ");
  return {
    summary,
    reused: brand,
    fresh,
    temporary,
    questions,
    unknown: ["muziekrechten", "opslag"],
    aspect,
    work: price || /(zelfde stijl|ondertitel|logo|website)/.test(text) ? "local-edit" : "full",
  };
}

export function classifyChangeWork(message: string): { work: WorkClass; local: boolean; external: string | null; unknown: string[]; confirm: boolean; summary: string } {
  const text = message.toLocaleLowerCase("nl");
  const spokenPrice = /(zeg|uitspreek|inspreken|gesproken)/.test(text) && (PRICE.test(message) || /(prijs)/.test(text));
  if (spokenPrice) {
    return { work: "speech", local: false, external: "spraak en, als het gezicht meespreekt, lipsync", unknown: ["lipsyncduur"], confirm: true, summary: "Een uitgesproken prijs vraagt nieuwe spraak. Lipsync alleen als een mond meedoet." };
  }
  if (/(andere kleding|andere outfit|rood shirt|rode jurk)/.test(text) && /(scène|scene|deze keer)/.test(text)) {
    return { work: "scene", local: false, external: "alleen de scènes die de kleding tonen", unknown: ["of het bestaande beeld de nieuwe kleding al toont"], confirm: true, summary: "Alleen de scènes die de kleding tonen worden bekeken. Identiteit en stem blijven." };
  }
  if (/(nieuw product|deze producten|ander product)/.test(text)) {
    return { work: "plate", local: false, external: "een productbeeld wanneer er geen bruikbare foto is", unknown: ["of de aangeleverde foto volstaat"], confirm: true, summary: "De presentator, de stem en de huisstijl blijven. Het product wordt vervangen." };
  }
  if (/(andere muziek|muziekbestand|eigen bibliotheek)/.test(text)) {
    return { work: "local-edit", local: true, external: null, unknown: ["muziekrechten"], confirm: false, summary: "Andere muziek uit de eigen bibliotheek is een lokale mix, als het muziekspoor los staat." };
  }
  if (PRICE.test(message) || /(prijs|ondertitel|logo|eindkaart|website)/.test(text) || (/(muziek)/.test(text) && /(zachter|harder|procent)/.test(text))) {
    return { work: "local-edit", local: true, external: null, unknown: [], confirm: false, summary: "Dit blijft een lokale bewerking en een nieuwe export. Er gaat niets naar een provider." };
  }
  if (/(nieuwe scène|nieuwe scene|vervang de scène)/.test(text)) {
    return { work: "scene", local: false, external: "de gekozen scène", unknown: ["beweging", "lipsync"], confirm: true, summary: "Eén scène wordt vervangen. De rest van de tijdlijn blijft." };
  }
  if (/(nieuwe video|nieuwe productie|helemaal opnieuw)/.test(text)) {
    return { work: "full", local: false, external: "de onderdelen die nog niet bestaan", unknown: ["provider", "opslag"], confirm: true, summary: "Dit is een nieuwe productie. Bestaande projecten worden niet overschreven." };
  }
  return { work: "setting", local: true, external: null, unknown: [], confirm: false, summary: "Dit wijzigt een instelling. Er is nog geen export." };
}

export function musicVolumeFor(message: string, current: number): number | null {
  const text = message.toLocaleLowerCase("nl");
  if (!/(muziek|music)/.test(text) || !/(zachter|softer|quieter)/.test(text)) return null;
  if (/(20|twintig)\s*procent/.test(text)) return Math.round(current * 0.8 * 1000) / 1000;
  return null;
}

export function separateMusicAllowed(separateAudio: boolean | null | undefined): boolean {
  return separateAudio === true;
}

export type VoiceChoice = { voice: string; defaultVoice: string; scope: "episode" | "default" };

export function voiceForEpisode(defaultVoice: string, episodeVoice: string | null): VoiceChoice {
  if (!episodeVoice || episodeVoice === defaultVoice) return { voice: defaultVoice, defaultVoice, scope: "default" };
  return { voice: episodeVoice, defaultVoice, scope: "episode" };
}

export type StoredFact = { key: string; value: string; scope: string; character?: string; confirmed: boolean };

export function recallConfirmed(facts: StoredFact[], key: string, character?: string): StoredFact | null {
  return facts.find((fact) => fact.confirmed && fact.key === key && (character == null || fact.character === character)) ?? null;
}

export function addProductToCampaign(profile: BusinessProfile, campaignName: string, product: string): BusinessProfile {
  const campaigns = profile.campaigns.map((campaign) => campaign.name === campaignName ? { ...campaign, products: [...campaign.products, product] } : campaign);
  const found = campaigns.some((campaign) => campaign.name === campaignName);
  return {
    ...profile,
    campaigns: found ? campaigns : [...campaigns, { name: campaignName, goal: "", audience: profile.audience, videos: [], offers: [], products: [product], preferences: [] }],
    presentation: profile.presentation,
    brand: profile.brand,
  };
}

export const EDITABLE_PARTS = [
  "invoer",
  "referenties",
  "scènebeelden",
  "beweging",
  "lipsync",
  "schone-video",
  "spraak",
  "muziek",
  "effecten",
  "ondertitel",
  "beeldtekst",
  "logo",
  "eindkaart",
  "studio-vermelding",
  "tijdlijn",
  "volume",
  "instellingen",
] as const;

export function sourceGaps(present: string[]): { editable: string[]; missing: string[] } {
  const have = new Set(present);
  const editable = EDITABLE_PARTS.filter((part) => have.has(part));
  const missing = EDITABLE_PARTS.filter((part) => !have.has(part));
  return { editable: [...editable], missing: [...missing] };
}

export function editBlocked(message: string, separateAudio: boolean): string | null {
  const text = message.toLocaleLowerCase("nl");
  if (!separateAudio && /(muziek|music)/.test(text) && /(zachter|harder|andere muziek)/.test(text)) {
    return "De muziek zit in dezelfde track als de stem. Zachter zetten zou de stem meenemen. Dat wordt niet uitgevoerd.";
  }
  if (!separateAudio && /(zeg|uitspreek|andere zin)/.test(text) && /(stem|gesproken)/.test(text)) {
    return "Er is geen losse stem. Een nieuwe zin kan niet in de bestaande mix worden gezet.";
  }
  return null;
}

export function studioPromoTerms(): { active: false; discountPercent: 0; placement: "linksboven"; margin: "5%"; hidesWhenEndCard: false; priceMustMatchBranding: true } {
  return { active: false, discountPercent: 0, placement: "linksboven", margin: "5%", hidesWhenEndCard: false, priceMustMatchBranding: true };
}

export type CommercialLane = {
  id: string;
  ready: boolean;
  proven: boolean;
  sources: string;
  providers: string;
  knownCost: string;
  unknown: string;
  rights: string;
  blocker: string;
  neededFor: string;
};

export function commercialLanes(): CommercialLane[] {
  return [
    { id: "A", ready: true, proven: true, sources: "lokaal, als beeld, stem en muziek los staan", providers: "geen voor tekst, logo, muziekvolume en eindkaart", knownCost: "lokale montage, geen provider", unknown: "opslag, worker", rights: "alleen bronnen van de klant", blocker: "een gemengde film kan muziek en stem niet apart", neededFor: "eerste introductie" },
    { id: "B", ready: false, proven: false, sources: "foto's via de bibliotheek", providers: "beeld en beweging, niet geprijsd voor de klant", knownCost: "onbekend als klantprijs", unknown: "beweging, opslag", rights: "de foto moet van de klant zijn", blocker: "geen klantprijs voor beweging", neededFor: "eerste introductie" },
    { id: "C", ready: false, proven: false, sources: "bestaande personages en stemmen", providers: "beweging, lipsync, spraak", knownCost: "lijstraming, geen klantprijs", unknown: "muziekrechten, opslag", rights: "stemcatalogus niet commercieel bevestigd", blocker: "beweging en lipsync zonder klantprijs", neededFor: "comedy en latere klant" },
    { id: "D", ready: false, proven: false, sources: "tekstconcept, nog geen beeld", providers: "personagebeeld, daarna beweging en spraak", knownCost: "personagevoorbereiding als raming", unknown: "of het beeld de eerste keer slaagt", rights: "geen foto van een derde zonder toestemming", blocker: "nieuw personage is niet besteld en niet geprijsd", neededFor: "comedy" },
    { id: "E", ready: true, proven: false, sources: "serie op het project, personages in de bibliotheek", providers: "zelfde als een video met personages", knownCost: "hergebruik van bestaande masters is geen provider", unknown: "elke nieuwe scène", rights: "zelfde als de personages", blocker: "de vervolgfilm is niet besteld", neededFor: "comedy" },
    { id: "F", ready: true, proven: false, sources: "bedrijfsprofiel en eerdere video als basis", providers: "geen zolang alleen tekst, prijs en logo wijzigen", knownCost: "lokale montage", unknown: "nieuwe beelden", rights: "logo en muziek van de klant", blocker: "geen geactiveerde klantprijs", neededFor: "eerste introductie, na een lokale proef" },
  ];
}
