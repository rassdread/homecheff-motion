import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import Image from "next/image";
import { notFound } from "next/navigation";
import { FacialAcceptanceCompare } from "@/components/studio-2/facial-acceptance-compare";
import { brandMasterRequests } from "@/lib/brand-character-masters";
import { cheffNeutralMasterRequest, imageEditCommercialDecision, sheetCellPixels } from "@/lib/forward-production-plan";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { resolveAcceptanceMedia } from "@/lib/studio-acceptance-media";
import type { InternalEditRecord } from "@/lib/internal-reference-edit";

function masterRecord(ledgerName: string): InternalEditRecord | null {
  const source = resolveAcceptanceMedia(process.env.HC_ACCEPTANCE_MEDIA_DIR ?? "", "f4n-cheff-original.png");
  if (!source) return null;
  const file = path.join(path.dirname(source.file), ledgerName);
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, "utf8")) as InternalEditRecord;
}

export const dynamic = "force-dynamic";

export default function FacialResearchPage() {
  if (!localCreativeFixtureEnabled()) notFound();
  const masters = brandMasterRequests();
  const cheffMaster = masterRecord("cheff-neutral-master.json");
  const rastaMaster = masterRecord("rasta-neutral-master.json");
  const proposal = cheffNeutralMasterRequest();
  const decision = imageEditCommercialDecision();
  const cells = sheetCellPixels({ sheetWidth: 1024, sheetHeight: 1536, cols: 5, rows: 9, targetWidth: 362, targetHeight: 520 });
  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">Gezichtsvergelijking</h1>
      <p className="text-sm text-zinc-600">Bovenaan staan de genormaliseerde tuinvideo en de Sync-uitvoer naast elkaar. Daaronder staan de bestaande portretten, het mutsje en de gevonden mondstanden. Deze pagina is niet openbaar.</p>
      <section className="space-y-3 text-sm">
        <h2 className="font-semibold">Bestaande beelden, zonder nieuwe generatie</h2>
        <p>De portretdialogen zijn close-ups van 1080×1920 op 30 beelden per seconde. De mond verandert tussen de twee CHEFF-beelden en tussen de twee Rasta-beelden. De bestanden zelf noemen geen provider. De bestaande praatfoto-route is Sonic, model zf-kbot/sonic, op een stilstaand portret plus de bestaande stem.</p>
        <p>Een natuurlijk gesloten mond is in deze beelden niet gevonden. De open glimlach staat ook op de portretten die wél bewegen, dus die glimlach is nog geen bewezen oorzaak van de stille Sync-uitvoer.</p>
        <p>Het kleine koksmutsje zit al in het eerste tuinbeeld, in Rasta’s dreadlocks. Het zit niet in het haar van het Rasta-portret. Een lokale correctie is niet als schoon herstel gepubliceerd.</p>
        <div className="grid gap-4 md:grid-cols-2">
          {([
            ["f4l-cheff-a.png", "CHEFF-portret, eerdere mond", 1080, 1920],
            ["f4l-cheff-b.png", "CHEFF-portret, latere mond", 1080, 1920],
            ["f4l-rasta-a.png", "Rasta-portret, eerdere mond", 1080, 1920],
            ["f4l-rasta-b.png", "Rasta-portret, latere mond", 1080, 1920],
            ["f4l-garden.png", "Eerste tuinbeeld met het mutsje", 782, 1174],
            ["f4l-hat.png", "Uitsnede van het mutsje", 220, 180],
            ["f4l-rasta-solo.png", "Later Rasta-beeld zonder dat haaraccessoire", 1080, 1920],
          ] as const).map(([name, title, width, height]) => (
            <figure key={name}>
              <Image src={`/api/studio/acceptance-media/${name}`} alt={title} width={width} height={height} unoptimized className="h-auto w-full rounded-xl bg-black" />
              <figcaption className="mt-1">{title}</figcaption>
            </figure>
          ))}
        </div>
        <p>
          <a href="/api/studio/acceptance-media/f4g-cheff-reference.mp4">CHEFF-portretdialoog</a>
          {" · "}
          <a href="/api/studio/acceptance-media/f4g-rasta-reference.mp4">Rasta-portretdialoog</a>
          {" · "}
          <a href="/api/studio/acceptance-media/f4k-sync.mp4">Sync-uitvoer</a>
          {" · "}
          <a href="/api/studio/acceptance-media/montage-v3.mp4">Montage v3</a>
        </p>
      </section>
      <section className="space-y-3 text-sm">
        <h2 className="font-semibold">Bibliotheekbeelden die als bron zijn meegestuurd</h2>
        <p>De bronnen zijn de bestaande bibliotheekstills. De Sonic-beelden blijven alleen vergelijkingsmateriaal. Het koksmuts-icoon, de tekst op het schort en de opgestoken duim zijn in de opdracht verwijderd.</p>
        <div className="grid gap-4 md:grid-cols-2">
          {([
            ["f4n-cheff-original.png", "CHEFF-bibliotheekbeeld, bron voor de neutrale master", 1024, 1024],
            ["f4n-rasta-original.png", "Rasta-bibliotheekbeeld, bron voor de neutrale master", 1024, 1024],
            ["f4m-cheff-face.png", "Sonic-portret van CHEFF, alleen ter vergelijking", 1080, 1180],
            ["f4m-rasta-face.png", "Sonic-portret van Rasta, alleen ter vergelijking", 1080, 1100],
            ["f4m-rasta-outfit.png", "Rasta in Montage v2, kledingvergelijking", 1080, 1920],
            ["f4l-garden.png", "Tuinplaat, locatievergelijking, niet als bron meegestuurd", 782, 1174],
          ] as const).map(([name, title, width, height]) => (
            <figure key={name}>
              <Image src={`/api/studio/acceptance-media/${name}`} alt={title} width={width} height={height} unoptimized className="h-auto w-full rounded-xl bg-black" />
              <figcaption className="mt-1">{title}</figcaption>
            </figure>
          ))}
        </div>
        <p>Model: {masters.cheff.model}. Route: {masters.cheff.endpoint}. Formaat: {masters.cheff.size}. Kwaliteit: {masters.cheff.quality}. Klantprijs: geen. Boeken als beeldgeneratie: nee.</p>
        <p>{masters.cheff.prompt}</p>
        <p>{masters.rasta.prompt}</p>
        <p>Gezamenlijk uitgavenplafond voor deze twee aanvragen: ${masters.spendCapUsd}. Dat is een toestemmingsgrens, geen gemeten prijs. De beeldgids toont $0,02472 alleen voor een vierkant voorbeeld van 1024. Dat is niet de prijs van deze portretten.</p>
      </section>
      <section className="space-y-3 text-sm">
        <h2 className="font-semibold">Nieuwe neutrale masters, wachtend op jouw oordeel</h2>
        <p>Status: PENDING_OWNER_VISUAL_APPROVAL. Deze beelden vervangen de oorspronkelijke identiteit niet.</p>
        <MasterPair title="CHEFF" original="f4n-cheff-original.png" master="f4n-cheff-master.png" face="f4n-cheff-face.png" mouth="f4n-cheff-mouth.png" record={cheffMaster} originalSize={1024} faceWidth={900} faceHeight={700} mouthWidth={520} mouthHeight={280} />
        <MasterPair title="RASTA" original="f4n-rasta-original.png" master="f4n-rasta-master.png" face="f4n-rasta-face.png" mouth="f4n-rasta-mouth.png" record={rastaMaster} originalSize={1024} faceWidth={700} faceHeight={520} mouthWidth={480} mouthHeight={280} />
        {cheffMaster?.status === "completed" && rastaMaster?.status === "completed" ? (
          <div className="grid gap-4 md:grid-cols-2">
            <FullImage name="f4n-cheff-master.png" title="Nieuwe CHEFF-master naast Rasta" width={1536} height={2304} />
            <FullImage name="f4n-rasta-master.png" title="Nieuwe Rasta-master naast CHEFF" width={1536} height={2304} />
          </div>
        ) : null}
      </section>
      <section className="space-y-2 text-sm">
        <h2 className="font-semibold">Vervolg, nog zonder nieuwe provider</h2>
        <p>De Rasta-monduitsnede toont nu de bovenlip. Het portret is een uitsnede van de bestaande master, zonder nieuwe generatie.</p>
        <p>De lipsync-proef is voorbereid als een stilstaand beeld van 2,4 seconden, 25 beelden per seconde, met de bestaande Victor-opname. Sync is niet aangeroepen. Er resteert 1 gratis generatie.</p>
        <p>Sergio staat als personage-id in de stemkaart, zonder stem en zonder lokale foto. Voor het eindshot zijn nog een frontale foto met gesloten mond, een natuurlijke glimlach en een volledige lichaamsfoto nodig.</p>
        <p>Montage v3 duurt 40,57 seconden. Van 0 tot ongeveer 6,7 seconden blijft het geluid onder −32 dB. Dat stuk kan de stille binnenkomst blijven, met voetstappen en geritsel, vóór de eerste zin.</p>
        <p>Eindscène, nog niet gegenereerd: CHEFF zegt de bestaande punchline, Rasta vraagt “Broer… kan jij niks doen?” met de stem Donovan Wilson, Sergio zegt “Ik maak die regels niet, man.” Daarna een overzicht met Rasta links, Sergio in het midden en CHEFF rechts, en de bestaande eindkaart.</p>
        <p>
          <a href="/studio/app/research/sergio">Sergio-foto’s</a>
          {" · "}
          <a href="/studio/app/research/voice">Stem opnemen</a>
          {" · "}
          <a href="/api/studio/acceptance-media/f4n-rasta-mouth.png">Gecorrigeerde Rasta-mond</a>
          {" · "}
          <a href="/api/studio/acceptance-media/f4n-rasta-face.png">Rasta-portret uit de master</a>
          {" · "}
          <a href="/api/studio/acceptance-media/f4n-cheff-lipsync-source.mp4">Voorbereide CHEFF-lipsyncbron</a>
        </p>
      </section>
      <details className="rounded-xl border border-zinc-200 p-4 text-sm">
        <summary className="cursor-pointer font-medium">Eerder voorstel voor een CHEFF-basis</summary>
        <div className="mt-3 space-y-2">
        <h2 className="font-semibold">Voorgestelde CHEFF-animatiebasis, nog niet uitgevoerd</h2>
        <p>Bron: {proposal.source}</p>
        <p>{proposal.prompt}</p>
        <p>Bewerking: {proposal.operation}. Uitvoerbaar: nee. Vervangt de identiteit: nee.</p>
        <p>{decision.minimumDecision}</p>
        <p>Een blad van 5 bij 9 op 1024×1536 geeft ongeveer {cells.cellWidth}×{cells.cellHeight} pixels per vak. Dat is te klein voor deze close-up.</p>
        </div>
      </details>
      <FacialAcceptanceCompare />
    </main>
  );
}

function FullImage(props: { name: string; title: string; width: number; height: number }) {
  const src = `/api/studio/acceptance-media/${props.name}`;
  return (
    <figure>
      <a href={src} download={props.name}>
        <Image src={src} alt={props.title} width={props.width} height={props.height} unoptimized className="h-auto w-full rounded-xl bg-black" />
      </a>
      <figcaption className="mt-1">{props.title}. <a href={src} download={props.name}>Volledige resolutie downloaden</a></figcaption>
    </figure>
  );
}

function MasterPair(props: {
  title: string;
  original: string;
  master: string;
  face: string;
  mouth: string;
  record: InternalEditRecord | null;
  originalSize: number;
  faceWidth: number;
  faceHeight: number;
  mouthWidth: number;
  mouthHeight: number;
}) {
  const cost = props.record?.cost;
  return (
    <div className="space-y-2">
      <h3 className="font-medium">{props.title}</h3>
      {props.record ? (
        <p>
          Status {props.record.status}. {props.record.width ?? "?"}×{props.record.height ?? "?"}.
          {cost ? ` Kosten $${cost.usd.toFixed(5)}. Tekst ${cost.textTokens}, beeldinvoer ${cost.imageInputTokens}, beelduitvoer ${cost.imageOutputTokens}.` : " Geen volledige usage."}
          {props.record.error ? ` ${props.record.error}` : ""}
        </p>
      ) : <p>Nog geen resultaat.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        <FullImage name={props.original} title={`${props.title}, oorspronkelijk`} width={props.originalSize} height={props.originalSize} />
        {props.record?.status === "completed" ? <FullImage name={props.master} title={`${props.title}, nieuwe neutrale master`} width={1536} height={2304} /> : null}
      </div>
      {props.record?.status === "completed" ? (
        <div className="grid gap-4 md:grid-cols-2">
          <FullImage name={props.face} title={`${props.title}, vergroot gezicht`} width={props.faceWidth} height={props.faceHeight} />
          <FullImage name={props.mouth} title={`${props.title}, vergrote mond en kaak`} width={props.mouthWidth} height={props.mouthHeight} />
        </div>
      ) : null}
    </div>
  );
}
