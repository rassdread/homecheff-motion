import { PRIORITY_COMPARISON_SLUGS } from "@/lib/seo/marketing-locales";
import type { SeoContentPage } from "@/lib/seo/seo-content-types";

type Slug = (typeof PRIORITY_COMPARISON_SLUGS)[number];
type Locale = SeoContentPage["locale"];
type Copy = { fit: string; workflow: string; pricing: string; revision: string };

export const COMPARISONS_CHECKED_ON = "2026-12-30";

const COMPARISONS: Record<Slug, {
  name: string;
  sources: { label: string; href: string }[];
  nl: Copy;
  en: Copy;
}> = {
  runway: {
    name: "Runway",
    sources: [
      { label: "Runway pricing", href: "https://runway.com/pricing" },
      { label: "Runway model and credit guide", href: "https://academy.runwayml.com/models-pricing" },
      { label: "Runway credit rules", href: "https://help.runwayml.com/hc/en-us/articles/15124877443219-How-do-credits-work" },
    ],
    nl: {
      fit: "Kies Runway wanneer je vooral shots wilt genereren of het beeld binnen een bestaande clip met AI wilt veranderen. Kies HomeCheff als je van een korte briefing naar een productvideo met montage en latere tekstcorrecties wilt.",
      workflow: "Runway laat je per shot een model kiezen. Gen-4.5 maakt clips vanuit tekst en beeld; Aleph 2.0 kan bestaand videobeeld generatief aanpassen. Runway biedt meer modelkeuze voor dat soort shotwerk.",
      pricing: "Runway Free geeft eenmalig proefcredits maar laat je niet bijkopen. Standard, Pro, Max en Team kunnen minimaal 1.000 credits bijkopen. De generatieprijs verschilt per model, duur en uitvoerinstelling.",
      revision: "Maak vanuit één productfoto drie verschillende shots. Beoordeel eerst welke shots nieuw beeld nodig hebben. Een visuele AI-wijziging met Aleph gebruikt credits; dat is iets anders dan alleen een ondertitel corrigeren op een ondersteunde Studio-versie.",
    },
    en: {
      fit: "Choose Runway when your main job is generating shots or changing the imagery inside an existing clip with AI. Choose HomeCheff if you want to take a brief through to an edited product video and later make small text corrections.",
      workflow: "Runway lets you select a model for each shot. Gen-4.5 generates clips from text and image, while Aleph 2.0 can generatively alter existing footage. Runway offers more model choice for that sort of shot work.",
      pricing: "Runway Free gives a one-time trial allowance but does not support top-ups. Standard, Pro, Max and Team can buy at least 1,000 extra credits. The generation rate depends on the model, duration and output settings.",
      revision: "Make three different shots from one product photo and first decide which shots actually need new imagery. An AI visual edit with Aleph uses credits; that is a different task from fixing a subtitle on a supported Studio version.",
    },
  },
  deevid: {
    name: "DeeVid AI",
    sources: [
      { label: "DeeVid AI pricing", href: "https://deevid.ai/pricing" },
      { label: "DeeVid AI video editor", href: "https://deevid.ai/ai-video-editor" },
    ],
    nl: {
      fit: "DeeVid past bij makers die losse foto's snel willen animeren of een korte clip met een prompt willen veranderen. HomeCheff legt de nadruk op het samenstellen en later reviseren van de volledige productie.",
      workflow: "DeeVid biedt foto-naar-video, templates en een generatieve editor voor bijvoorbeeld een andere achtergrond. Die specifieke editor accepteert volgens de toolpagina bronclips van één tot vijftien seconden. Dit zegt niets over de duur van een volledige montage.",
      pricing: "DeeVid vermeldt eenmalige proefcredits en automatisch verlengde abonnementen. Extra creditpakketten vereisen een actief Lite-abonnement of hoger. De betaalde kaarten vermelden maximaal 720p op Lite en 1080p op Pro.",
      revision: "Animeer dezelfde productfoto en maak er een montage van drie shots van. Vergelijk het hergebruiken van twee ongewijzigde shots en het corrigeren van een ondertitel. Een nieuwe achtergrond genereren is een andere, betaalde handeling in Studio.",
    },
    en: {
      fit: "DeeVid suits creators who want to animate individual photos or alter short clips with prompts. HomeCheff focuses on assembling a whole production and revising it later.",
      workflow: "DeeVid offers image-to-video, templates and a generative editor for changes such as replacing a background. That specific editor lists a one-to-fifteen-second source clip limit. That is not a limit on the length of a complete edit.",
      pricing: "DeeVid lists one-time trial credits and auto-renewing subscriptions. Extra credit packs require an active Lite subscription or higher. Its paid cards list up to 720p on Lite and 1080p on Pro.",
      revision: "Animate the same product photo, then cut a three-shot video. Compare how you would keep two shots unchanged and correct one subtitle. Generating a new background is a different, paid action in Studio.",
    },
  },
  invideo: {
    name: "invideo",
    sources: [
      { label: "invideo pricing", href: "https://invideo.io/pricing/" },
      { label: "invideo: credits and what they cost", href: "https://help.invideo.io/account/credits" },
      { label: "invideo: extra credit eligibility", href: "https://invideo.io/help/billing/extra-credits/" },
      { label: "invideo: replacing media", href: "https://help.invideo.io/invideo-ai/how-can-i-replace-the-media-in-my-video-with-another-media-or-my-own" },
    ],
    nl: {
      fit: "Beide passen bij makers die van een briefing naar een gemonteerde video willen. invideo past goed als je veel uit stockmateriaal haalt of een traditionele meersporentijdlijn nodig hebt. HomeCheff past als je met eigen materiaal werkt en eenvoudige, versiegebonden revisies wilt.",
      workflow: "invideo ondersteunt montage op basis van een script, eigen uploads, gegenereerd materiaal en stock. Je kunt scènemedia handmatig of via de Magic Box vervangen. De afzonderlijke editor biedt ook meerdere sporen voor beeld en audio.",
      pricing: "invideo verkoopt abonnementen met maandelijkse credits. Betaalde werkruimtes kunnen credits bijkopen zonder van abonnement te wisselen. Volgens de documentatie kosten montage op de tijdlijn en exports geen credits; nieuwe generatie, transcriptie, betaalde stock en werk van Agent Two kunnen wel credits kosten.",
      revision: "Gebruik één eigen productfoto in een korte video met drie scènes en corrigeer daarna de ondertiteling. Kijk bij invideo of je de tijdlijn of Agent Two gebruikt; bekijk bij Studio de 0-HC-offerte op de specifieke bewerkbare versie.",
    },
    en: {
      fit: "Both suit creators who want to turn a brief into an edited video. invideo fits stock-led work or projects that need a traditional multitrack timeline. HomeCheff fits work with your own materials and simple version-specific revisions.",
      workflow: "invideo supports script-led production, uploads, generated media and stock. You can replace scene media manually or with Magic Box. Its separate editor offers multiple tracks for visuals and audio.",
      pricing: "invideo sells plans with monthly credits. Paid workspaces can buy top-ups without changing plans. Its docs say timeline edits and exports use no credits; generation, transcription, paid stock and Agent Two work may use credits.",
      revision: "Use one product photo in a short three-scene video, then correct a subtitle. In invideo, check whether you are using the timeline or Agent Two. In Studio, check the 0 HC quote on the specific editable version.",
    },
  },
  "ltx-studio": {
    name: "LTX Studio",
    sources: [
      { label: "LTX Studio pricing", href: "https://ltx.io/studio/pricing" },
      { label: "LTX Studio credit top-ups", href: "https://help.ltx.io/hc/en-us/articles/33398780691858-How-can-I-get-more-credits" },
      { label: "LTX projects and timeline", href: "https://ltx.io/blog/introducing-projects" },
      { label: "LTX Elements", href: "https://help.ltx.io/hc/en-us/articles/33578393195922-Introduction-to-Elements" },
    ],
    nl: {
      fit: "LTX Studio past bij filmmakers die shots uitgebreid plannen, camera-instellingen willen sturen en terugkerende visuele elementen gebruiken. HomeCheff past bij makers die eenvoudige revisies vanuit de projectenfeed of chat willen uitvoeren.",
      workflow: "LTX verbindt generatie, storyboard en montage. In de tijdlijn kun je bronclips opnieuw rangschikken. Met Elements kun je onder meer personages, rekwisieten en locaties hergebruiken; dat is geen exclusief voordeel van HomeCheff.",
      pricing: "Het gratis LTX-plan geeft eenmalige credits voor persoonlijk gebruik. Commercieel gebruik begint bij Standard. De prijspagina noemt extra credits bij Standard en Pro, maar de facturatiehulp beperkt eenmalige pakketten tot Pro++-accounts waarvan het tegoed op is. Ga er dus niet van uit dat je op een lager plan kunt bijkopen.",
      revision: "Plan drie shots rond één productfoto en hetzelfde personage. Beoordeel of je uitgebreide shot- en cameraplanning nodig hebt. Test daarna los daarvan hoeveel werk het kost om een ondertitel te corrigeren zonder nieuwe beelden te maken.",
    },
    en: {
      fit: "LTX Studio suits filmmakers who plan shots in detail and want camera controls and recurring visual elements. HomeCheff suits creators who want simple revisions from a project feed or chat.",
      workflow: "LTX connects generation, storyboard and editing. Its timeline can rearrange existing clips. Elements lets you reuse assets such as characters, props and locations; reuse is not exclusive to HomeCheff.",
      pricing: "LTX Free gives a one-time credit allowance for personal use. Commercial use starts at Standard. The pricing page mentions extra credits on Standard and Pro, but billing help limits one-time packs to Pro++ accounts that have used up their credits. Do not assume top-ups are available on a lower tier.",
      revision: "Plan three shots around the same product photo and recurring character. Decide whether you need detailed shot and camera planning, then separately test how much work a subtitle correction takes without regenerating footage.",
    },
  },
};

export function getPriorityComparison(slug: string, locale: Locale): SeoContentPage | null {
  if (!PRIORITY_COMPARISON_SLUGS.includes(slug as Slug)) return null;
  const tool = COMPARISONS[slug as Slug];
  const nl = locale === "nl";
  const path = `/alternatives/${slug}`;
  const h1 = `HomeCheff Studio vs. ${tool.name}`;
  const intro = tool[locale].fit;
  const homecheff = nl
    ? "Bij HomeCheff kun je losse HC kopen zonder abonnement of kiezen voor een maandplan. Je ziet de HC-offerte vóór je nieuwe AI-generatie bevestigt. Bij ondersteunde versies render je een tekst-, ondertitel- of volumewijziging voor 0 HC. De revisie krijgt een eigen versie. Oudere platte exports hebben niet altijd bewerkbare lagen; de handmatige editor start geen betaalde generatie."
    : "HomeCheff offers one-off HC packs without a subscription or optional monthly plans. You see the HC quote before approving new generation. Supported text, subtitle and volume changes render for 0 HC and are saved as a new version. Older flat exports may not have editable layers, and the manual editor does not start paid generation.";
  return {
    slug, locale, path, title: h1, h1, intro,
    eyebrow: nl ? "AI-videotools vergelijken" : "Compare AI video tools",
    metaDescription: nl
      ? `Vergelijk ${tool.name} met HomeCheff Studio voor videogeneratie, credits, abonnementen, bronmateriaal en revisies.`
      : `Compare ${tool.name} and HomeCheff Studio for video generation, credits, subscriptions, asset reuse and revisions.`,
    sections: [
      { heading: nl ? "Zo maak en bewerk je video" : "How you make and edit video", paragraphs: [tool[locale].workflow] },
      { heading: nl ? "Abonnementen, credits en kosten" : "Subscriptions, credits and costs", paragraphs: [tool[locale].pricing, homecheff] },
      {
        heading: nl ? "Vergelijk dezelfde opdracht" : "Compare the same brief",
        paragraphs: [
          tool[locale].revision,
          nl
            ? "Vergelijk een gelijke uitvoerduur, resolutie, hergebruik, stem en muziekrechten. Tel pas daarna de benodigde generatiepogingen, eventuele verplichtingen en de kosten van de revisie. Credits van verschillende platforms zijn niet gelijkwaardig. Dit is een praktijkvoorbeeld, geen uitgevoerde benchmark."
            : "Match output duration, resolution, source reuse, voice and music rights before counting generations, commitments and revision costs. Credits are not equivalent across platforms. This is a suggested test, not a measured benchmark.",
        ],
      },
    ],
    faqs: [],
    sources: { checkedOn: COMPARISONS_CHECKED_ON, links: tool.sources },
    disclaimers: [nl ? "HomeCheff Studio is niet verbonden aan deze aanbieder." : "HomeCheff Studio is not affiliated with this provider."],
    internalLinks: [
      { href: `/alternatives?lang=${locale}`, label: nl ? "Meer AI-videotools vergelijken" : "Compare more AI video tools" },
      { href: `/pricing?lang=${locale}`, label: nl ? "Bekijk HC-prijzen" : "See HC pricing" },
      { href: nl ? "/ai-video-maken" : "/make-ai-video", label: nl ? "AI-video maken" : "Make an AI video" },
      { href: `/abonnementen?lang=${locale}`, label: nl ? "Wat een abonnement bevat" : "What a subscription includes" },
      { href: `/faq?lang=${locale}#ai-every-op`, label: nl ? "Wanneer gebruikt Studio AI?" : "When does Studio use AI?" },
    ],
    studioCta: { href: `/studio?lang=${locale}`, label: nl ? "Begin met je idee" : "Start with your idea" },
    breadcrumbs: [
      { href: `/?lang=${locale}`, label: "HomeCheff Studio" },
      { href: `/alternatives?lang=${locale}`, label: nl ? "Vergelijkingen" : "Comparisons" },
      { href: `${path}?lang=${locale}`, label: tool.name },
    ],
  };
}
