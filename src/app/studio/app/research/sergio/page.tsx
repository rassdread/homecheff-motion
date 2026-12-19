import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { notFound } from "next/navigation";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { sergioFaceReferenceRequest } from "@/lib/sergio-face-reference";
import { resolveAcceptanceMedia } from "@/lib/studio-acceptance-media";

export const dynamic = "force-dynamic";

type Card = {
  file: string;
  title: string;
  pixels: string;
  origin: string;
  face: string;
  body: string;
  identity: string;
  lipsync: string;
  journey: string;
  primary?: boolean;
};

const PERSONAL: Card[] = [
  {
    file: "sergio-face-close.jpg",
    title: "Frontale close-up, avond",
    pixels: "768×1024",
    origin: "Negende origineel, alleen anatomie",
    face: "Van voren, gesloten mond, ogen, neus, lippen en mondhoeken scherp.",
    body: "Alleen hoofd en schouders, in een hoodie.",
    identity: "Anatomische lock. De hoodie, het avondlicht en de informele haar- en baardstijl gaan niet mee.",
    lipsync: "Ja. Dit is de mond- en oogreferentie.",
    journey: "Alleen het gezicht. De uitstraling komt van de eerdere foto's.",
  },
  {
    file: "sergio-wall-full.jpg",
    title: "Witte muur, volledig lichaam",
    pixels: "576×1024",
    origin: "Eigen foto, verzorgde uitstraling",
    face: "Van voren, gesloten mond, geen zonnebril. Het gezicht is klein in beeld.",
    body: "Bijna volledig. De voeten raken de onderrand.",
    identity: "Verzorgd haar, bijgehouden baard en nette kleding. Niet de anatomische close-up.",
    lipsync: "Nee. Het gezicht is te klein.",
    journey: "Bruikbaar als persoon naast de mascottes, zolang het gezicht herkenbaar blijft.",
  },
  {
    file: "sergio-indoor-full.jpg",
    title: "Binnen, staand",
    pixels: "576×1024",
    origin: "Eigen foto",
    face: "Van voren, lichte glimlach, geen zonnebril. Het gezicht is klein.",
    body: "Tot de enkels. De voeten vallen buiten beeld.",
    identity: "Goede tweede, zonder bril.",
    lipsync: "Nee. Het gezicht is te klein.",
    journey: "Bruikbaar als extra houding.",
  },
  {
    file: "sergio-bridge-full.jpg",
    title: "Hangbrug",
    pixels: "768×1024",
    origin: "Eigen foto",
    face: "Van voren, klein. De zonnebril staat op het hoofd.",
    body: "Volledig, inclusief schoenen.",
    identity: "Lichaam wel, gezicht te klein. Er staan andere mensen achter.",
    lipsync: "Nee.",
    journey: "Alleen als de achtergrondmensen weg mogen.",
  },
  {
    file: "sergio-harbor-full.jpg",
    title: "Haven",
    pixels: "1024×768",
    origin: "Eigen foto",
    face: "Lach met tanden, zonnebril.",
    body: "Tot de knieën.",
    identity: "Beperkt. De ogen zijn bedekt.",
    lipsync: "Nee.",
    journey: "Locatie, geen identiteitslock.",
  },
  {
    file: "sergio-coast-white.jpg",
    title: "Kust, wit shirt",
    pixels: "1024×768",
    origin: "Eigen foto",
    face: "Close van voren, zonnebril.",
    body: "Alleen hoofd en schouders.",
    identity: "Haar en baard wel, ogen verborgen.",
    lipsync: "Nee.",
    journey: "Nee.",
  },
  {
    file: "sergio-coast-profile.jpg",
    title: "Kust, zijaanzicht",
    pixels: "788×1024",
    origin: "Eigen foto",
    face: "Driekwart, zonnebril.",
    body: "Alleen hoofd en schouders.",
    identity: "Beperkt zijaanzicht.",
    lipsync: "Nee.",
    journey: "Nee.",
  },
  {
    file: "sergio-mountain-green.jpg",
    title: "Berg",
    pixels: "768×1024",
    origin: "Eigen foto",
    face: "Gekanteld, zonnebril.",
    body: "Alleen hoofd en schouders.",
    identity: "Beperkt.",
    lipsync: "Nee.",
    journey: "Nee.",
  },
  {
    file: "sergio-indoor-close.jpg",
    title: "Binnen, close",
    pixels: "768×1024",
    origin: "Eigen foto",
    face: "Close selfie, zonnebril, brede lens.",
    body: "Niet.",
    identity: "Zwak. Een andere persoon staat deels in beeld.",
    lipsync: "Nee.",
    journey: "Nee.",
  },
];

const JOURNEY: Card[] = [
  {
    file: "journey-cheff-source.jpg",
    title: "Hogeschool Rotterdam",
    pixels: "576×1024",
    origin: "Eerdere Journey-bron, gegenereerde plaat",
    face: "Zonnebril, naast een mascotte.",
    body: "Bijna volledig.",
    identity: "Geen. Dit is geen originele foto.",
    lipsync: "Nee.",
    journey: "Alleen als historische scènebron.",
  },
  {
    file: "journey-erasmus.jpg",
    title: "Erasmus Universiteit",
    pixels: "576×1024",
    origin: "Eerdere Journey-bron, gegenereerde plaat",
    face: "Zonnebril, tussen twee mascottes.",
    body: "Bijna volledig.",
    identity: "Geen.",
    lipsync: "Nee.",
    journey: "Alleen als historische scènebron.",
  },
  {
    file: "journey-city.jpg",
    title: "Lijnbaan",
    pixels: "576×1024",
    origin: "Eerdere Journey-bron, gegenereerde plaat",
    face: "Zonnebril, opzij.",
    body: "Bijna volledig.",
    identity: "Geen.",
    lipsync: "Nee.",
    journey: "Alleen als historische scènebron.",
  },
  {
    file: "journey-group.jpg",
    title: "Groep aan tafel",
    pixels: "576×1024",
    origin: "Eerdere Journey-bron, gegenereerde plaat",
    face: "Zonnebril, zittend.",
    body: "Tot de borst.",
    identity: "Geen.",
    lipsync: "Nee.",
    journey: "Alleen als historische scènebron.",
  },
  {
    file: "journey-canary.png",
    title: "Locatieplaat",
    pixels: "1024×1024",
    origin: "Stond in dezelfde uploadindex",
    face: "Geen persoon.",
    body: "Geen persoon.",
    identity: "Nee.",
    lipsync: "Nee.",
    journey: "Lege locatie, geen personage.",
  },
];

function Grid(props: { cards: Card[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {props.cards.map((card) => (
        <article key={card.file} className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          <img
            src={`/api/studio/acceptance-media/${card.file}`}
            alt={card.title}
            className="h-80 w-full bg-zinc-100 object-contain"
          />
          <div className="space-y-1 p-3 text-sm">
            <h3 className="font-semibold">
              {card.title}
              {card.primary ? " · historische primaire referentie" : ""}
            </h3>
            <p>Resolutie: {card.pixels}</p>
            <p>Herkomst: {card.origin}</p>
            <p>Gezicht: {card.face}</p>
            <p>Lichaam: {card.body}</p>
            <p>Identiteit: {card.identity}</p>
            <p>Lipsync: {card.lipsync}</p>
            <p>Gezamenlijke Journey: {card.journey}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

export default function SergioReferencePage() {
  if (!localCreativeFixtureEnabled()) notFound();
  const request = sergioFaceReferenceRequest();
  const usd = request.estimatedUsd.toFixed(4);
  const master = resolveAcceptanceMedia(process.env.HC_ACCEPTANCE_MEDIA_DIR ?? "", "sergio-face-master.png");
  const ledgerFile = master ? path.join(path.dirname(master.file), "sergio-face-master.json") : "";
  const ledger = ledgerFile && existsSync(ledgerFile)
    ? JSON.parse(readFileSync(ledgerFile, "utf8")) as { status?: string; width?: number; height?: number; cost?: { textTokens: number; imageInputTokens: number; imageOutputTokens: number; usd: number } }
    : null;
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4">
      <h1 className="text-xl font-semibold">Sergio, bestaande referenties</h1>
      <p className="text-sm text-zinc-600">
        Negen eigen foto’s staan hier, plus de vijf eerdere Journey-bronnen. De close-up is toegevoegd. De acht eerdere originelen zijn niet overschreven.
        De master hieronder wacht op jouw visuele goedkeuring en is nog niet de definitieve identiteit.
      </p>
      <p className="text-sm text-zinc-600">
        De close-up levert het gezicht. De muurfoto levert het verzorgde haar, de bijgehouden baard en de nette kleding.
        Hoodie, stoel, kamer en avondlicht worden niet overgenomen.
      </p>
      <section className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
        <h2 className="font-semibold">{ledger?.status === "completed" ? "Uitgevoerde bronselectie" : "Voorbereide gezichtsreferentie, nog niet uitgevoerd"}</h2>
        <p>
          Eén aanvraag via {request.endpoint}, model {request.model}, {request.size}, kwaliteit {request.quality}.
          Verwachte providerkosten ongeveer ${usd}. Daarvan is de beelduitvoer $0,25524, gemeten op dezelfde maat bij CHEFF.
          Tekst en beeldinvoer zijn een schatting op diezelfde meting. Geen HC. Niet uitvoerbaar tot jij dit beeld goedkeurt.
        </p>
        <p>Voorgestelde bronnen, in deze volgorde. De eerste is alleen het gezicht. De tweede is de verzorgde uitstraling:</p>
        <ul className="list-disc pl-5">
          {request.sources.filter((source) => source.sends).map((source) => (
            <li key={source.file}>{source.file}: {source.reason}</li>
          ))}
        </ul>
        <p>Niet meegestuurd: {request.sources.find((source) => !source.sends)?.file}. {request.sources.find((source) => !source.sends)?.reason}</p>
        <p>Journey-platen gaan niet mee. Ze bepalen alleen dat het resultaat één persoon van voren is, met hoofd en schouders, zonder straat of mascotte.</p>
        <ul className="list-disc pl-5">
          {request.gaps.map((gap) => (
            <li key={gap}>{gap}</li>
          ))}
        </ul>
        <p className="text-zinc-700">{request.prompt}</p>
      </section>
      {ledger?.status === "completed" && ledger.cost ? (
        <section className="space-y-3 text-sm">
          <h2 className="font-semibold">Resultaat, wachtend op jouw oordeel</h2>
          <p>
            {ledger.width}×{ledger.height}. Tekst {ledger.cost.textTokens}, beeldinvoer {ledger.cost.imageInputTokens}, beelduitvoer {ledger.cost.imageOutputTokens}.
            Werkelijke providerkosten ${ledger.cost.usd.toFixed(6)}. Dit is nog niet de definitieve identiteit.
          </p>
          <img src="/api/studio/acceptance-media/sergio-face-master.png" alt="Nieuwe Sergio-master" className="max-h-[720px] w-full rounded-xl bg-zinc-100 object-contain" />
          <h3 className="font-semibold">Gezicht</h3>
          <div className="grid gap-3 md:grid-cols-2">
            <figure>
              <img src="/api/studio/acceptance-media/sergio-face-close.jpg" alt="Oorspronkelijke close-up" className="h-80 w-full rounded-xl bg-zinc-100 object-contain" />
              <figcaption>Oorspronkelijke close-up</figcaption>
            </figure>
            <figure>
              <img src="/api/studio/acceptance-media/sergio-face-master.png" alt="Nieuwe master, gezicht" className="h-80 w-full rounded-xl bg-zinc-100 object-contain" />
              <figcaption>Nieuwe master</figcaption>
            </figure>
          </div>
          <h3 className="font-semibold">Ogen</h3>
          <div className="grid gap-3 md:grid-cols-2">
            <figure>
              <img src="/api/studio/acceptance-media/sergio-source-eyes.jpg" alt="Ogen op de close-up" className="w-full rounded-xl bg-zinc-100 object-contain" />
              <figcaption>Close-up</figcaption>
            </figure>
            <figure>
              <img src="/api/studio/acceptance-media/sergio-master-eyes.png" alt="Ogen op de master" className="w-full rounded-xl bg-zinc-100 object-contain" />
              <figcaption>Master</figcaption>
            </figure>
          </div>
          <h3 className="font-semibold">Mond</h3>
          <div className="grid gap-3 md:grid-cols-2">
            <figure>
              <img src="/api/studio/acceptance-media/sergio-source-mouth.jpg" alt="Mond op de close-up" className="w-full rounded-xl bg-zinc-100 object-contain" />
              <figcaption>Close-up</figcaption>
            </figure>
            <figure>
              <img src="/api/studio/acceptance-media/sergio-master-mouth.png" alt="Mond op de master" className="w-full rounded-xl bg-zinc-100 object-contain" />
              <figcaption>Master</figcaption>
            </figure>
          </div>
          <h3 className="font-semibold">Haar en baard</h3>
          <div className="grid gap-3 md:grid-cols-2">
            <figure>
              <img src="/api/studio/acceptance-media/sergio-source-hair.jpg" alt="Informeel haar op de close-up" className="w-full rounded-xl bg-zinc-100 object-contain" />
              <figcaption>Informele avondlook</figcaption>
            </figure>
            <figure>
              <img src="/api/studio/acceptance-media/sergio-master-hair.png" alt="Verzorgd haar op de master" className="w-full rounded-xl bg-zinc-100 object-contain" />
              <figcaption>Master, korter krullend haar</figcaption>
            </figure>
          </div>
        </section>
      ) : null}
      <section className="space-y-3">
        <h2 className="font-semibold">Eigen foto’s</h2>
        <Grid cards={PERSONAL} />
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">Journey-bronnen</h2>
        <p className="text-sm text-zinc-600">
          De Hogeschool-, Erasmus-, Lijnbaan- en groepsplaten zijn gegenereerd. Ze horen bij de oude Journey en zijn geen identiteitsfoto’s.
        </p>
        <Grid cards={JOURNEY} />
      </section>
      <p className="text-sm">
        <a href="/studio/app/research/voice">Stem opnemen</a>
        {" · "}
        <a href="/studio/app/research/face">Gezichtsvergelijking</a>
      </p>
    </main>
  );
}
