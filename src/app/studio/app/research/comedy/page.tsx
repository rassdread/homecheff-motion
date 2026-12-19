import Image from "next/image";
import { notFound } from "next/navigation";
import {
  CHEFF_LIPSYNC_SOURCE,
  CUSTOMER_VOICE_CLONE_HC,
  DOCUMENTED_TTS_USD_PER_1K_CHARS,
  MEASURED_CHARACTER_USD,
  RASTA_CLOSEUP,
  SERGIO_COMEDY_LINE,
  PHASE_4F5F_LEDGER,
  RASTA_REPLY_LINE,
  cheffLipsyncPaidUsd,
  comedyLineTtsUsd,
  comedyShotList,
  estimatedRemainingProductionUsd,
  measuredCharacterCostUsd,
  phaseTtsListUsd,
  recommendedCheffLipsyncMethod,
} from "@/lib/comedy-production-board";
import { COMEDY_V6, comedyV6Remaining } from "@/lib/comedy-v6-plan";
import { finalBudget, finalComedyScript, finalComedyShots, finalImageOrders, finalStoryboard } from "@/lib/comedy-final-cut";
import {
  CHEFF_MOTION_SOURCE,
  CHEFF_VIDU_TEST_REQUEST,
  cinematicBudgetLines,
  firstViduTestQuote,
  knownRemainingProductionEur,
  knownRemainingProductionUsd,
  newLipsyncSeconds,
  newMotionSeconds,
  spentViduTestUsd,
} from "@/lib/comedy-cinematic-budget";
import { preparedImageEdits } from "@/lib/comedy-image-edit-plan";
import { localCreativeFixtureEnabled } from "@/lib/local-creative-fixture";
import { freeGenerationsRemaining, listSyncModels, readSyncAccount } from "@/server/lipsync/providers/sync-labs";
import { readElevenLabsAccount } from "@/server/studio/read-elevenlabs-account";

export const dynamic = "force-dynamic";

export default async function ComedyResearchPage() {
  if (!localCreativeFixtureEnabled()) notFound();
  const [eleven, sync, models] = await Promise.all([
    readElevenLabsAccount(),
    readSyncAccount(),
    listSyncModels(),
  ]);
  const freeLeft = sync.ok ? freeGenerationsRemaining(sync.data.freeAllowance) : null;
  const shots = comedyShotList();
  return (
    <main className="mx-auto max-w-4xl space-y-8 p-4 text-sm">
      <header className="space-y-2">
        <h1 className="text-xl font-semibold">Alles uit eigen tuin</h1>
        <p><a href="/studio/app/research/comedy/beoordeling">Beoordeling van de laatste correctie</a></p>
        <p>Werkversie na de stem- en lipsyncproef. Eén privé-kloon, drie gesproken varianten, en één gratis Sync-3. Die lipsync is bekeken en niet geaccepteerd: de mond bleef dicht.</p>
      </header>

      <section id="characters" className="space-y-2">
        <h2 className="font-semibold">Personages</h2>
        <p>De nieuwe masters blijven de bron. De oude foto’s en eerdere masters blijven staan. Visuele goedkeuring is nog apart.</p>
        <p>
          <a href="/studio/app/research/face">CHEFF en Rasta</a>
          {" · "}
          <a href="/studio/app/research/sergio">Sergio</a>
          {" · "}
          <a href="/api/studio/acceptance-media/journey-erasmus.jpg">Erasmus-referentie</a>
        </p>
      </section>

      <section id="historical" className="space-y-2">
        <h2 className="font-semibold">Historische stem</h2>
        <p>Zes aparte Sergio-stemsamples staan niet in de lokale comedy-map. Wat wél afspeelbaar is: de uitspraakproef, de Victor-opname en de Donovan-opname.</p>
        <p>
          <a href="/api/studio/acceptance-media/pronunciation.mp3">Uitspraakproef</a>
          {" · "}
          <a href="/api/studio/acceptance-media/f4j-cheff-audio.mp3">Victor, 2,4 seconden</a>
          {" · "}
          <a href="/api/studio/acceptance-media/f4j-rasta-audio.mp3">Donovan Wilson</a>
        </p>
        <p>Het oude informele oefenscript bevatte de comedyzin. Die zin is daaruit gehaald. De Nederlandse trainingspagina gebruikt een nieuw script zonder die zin.</p>
        <p><a href="/studio/app/research/voice">Nederlandse opname</a></p>
      </section>

      <section id="cheff-lipsync" className="space-y-2">
        <h2 className="font-semibold">CHEFF-lipsync, voorbereid</h2>
        <p>
          Bron {CHEFF_LIPSYNC_SOURCE.width}×{CHEFF_LIPSYNC_SOURCE.height}, {CHEFF_LIPSYNC_SOURCE.frames} beelden, {CHEFF_LIPSYNC_SOURCE.framesPerSecond} per seconde, video en audio allebei {CHEFF_LIPSYNC_SOURCE.durationSeconds} seconden.
          Het beeld verschilt tussen begin en eind nauwelijks. Het is een stilstaand portret, geen natuurlijke beweging.
        </p>
        <p>De eerdere afgekeurde proef was de brede tuinopname. Deze invoer is het nieuwe portret: één gezicht, gesloten mond. Daarop is precies één gratis Sync-3 uitgevoerd. De mond ging niet open. De vergelijking staat hieronder.</p>
        <p>{recommendedCheffLipsyncMethod()} Een stilstaand gestileerd gezicht blijft een zwakke invoer. Er is geen tweede generatie gestart.</p>
        <p>Gratis generaties volgens het account: {freeLeft == null ? "niet af te lezen" : String(freeLeft)}. Betaalde prijs van deze 2,4 seconden op de gepubliceerde 25-fps-tariefkaart: ${cheffLipsyncPaidUsd().toFixed(4)}.</p>
        <p>Sync-modellen uit het account: {models.ok ? models.data.filter((name) => !/^[0-9a-f-]{36}$/i.test(name)).join(", ") || "geen naam" : models.code}.</p>
        <p>
          <a href="/api/studio/acceptance-media/f4n-cheff-lipsync-source.mp4">Voorbereide invoer</a>
          {" · "}
          <a href="/api/studio/acceptance-media/f4n-cheff-face.png">Gezicht</a>
          {" · "}
          <a href="/api/studio/acceptance-media/f4k-sync.mp4">Eerder afgekeurde Sync-uitvoer</a>
        </p>
      </section>

      <section id="rasta" className="space-y-2">
        <h2 className="font-semibold">Rasta-close-up</h2>
        <p>
          Uit de bestaande master, zonder nieuwe generatie: {RASTA_CLOSEUP.width}×{RASTA_CLOSEUP.height}.
          Lippen, kin en mondhoeken zijn zichtbaar. De baard bedekt de mond niet.
          Een extra portret is niet nodig. Dezelfde gestileerde beperking als bij CHEFF blijft.
        </p>
        <p>
          <a href="/api/studio/acceptance-media/f4n-rasta-face.png">Close-up</a>
          {" · "}
          <a href="/api/studio/acceptance-media/f4n-rasta-mouth.png">Mond</a>
          {" · "}
          <a href="/api/studio/acceptance-media/f4n-rasta-master.png">Volledige master</a>
        </p>
      </section>

      <section id="intro" className="space-y-2">
        <h2 className="font-semibold">Introductie</h2>
        <p>Montage v3 duurt 40,57 seconden. Het begin is stil. Variant A is 3–4 seconden bestaand tuinbeeld met de bestaande tuingeluiden. Variant B is 5–7 seconden van datzelfde beeld. Voor sociale media is B beter als de grap daarna snel komt, omdat A te kort is om Rasta in zijn tuin te zien. Geen van beide is een dans. Die beweging ontbreekt en is niet vervangen door een zoom.</p>
        <p>
          <a href="/api/studio/acceptance-media/montage-v3.mp4">Montage v3</a>
          {" · "}
          <a href="/api/studio/acceptance-media/sfx-garden.mp3">Tuingeluid</a>
          {" · "}
          <a href="/api/studio/acceptance-media/sfx-rustle.mp3">Geritsel</a>
          {" · "}
          <a href="/api/studio/acceptance-media/f4l-garden.png">Tuinbeeld</a>
        </p>
      </section>

      <section id="composition" className="space-y-2">
        <h2 className="font-semibold">Eindcompositie, schets</h2>
        <p>Rasta links, Sergio fotorealistisch in het midden, CHEFF rechts. De Erasmus-foto is de compositiereferentie. Dit is geen gegenereerd beeld. Gezichten worden niet gemengd. Kleding en accessoires blijven per personage.</p>
        <div className="grid grid-cols-3 gap-2">
          <figure>
            <Image src="/api/studio/acceptance-media/f4n-rasta-master.png" alt="Rasta-master" width={1536} height={2304} unoptimized className="h-auto w-full rounded-xl bg-black" />
            <figcaption>Links, gestileerd</figcaption>
          </figure>
          <figure>
            <Image src="/api/studio/acceptance-media/sergio-face-master.png" alt="Sergio-master" width={1536} height={2304} unoptimized className="h-auto w-full rounded-xl bg-black" />
            <figcaption>Midden, fotorealistisch</figcaption>
          </figure>
          <figure>
            <Image src="/api/studio/acceptance-media/f4n-cheff-master.png" alt="CHEFF-master" width={1536} height={2304} unoptimized className="h-auto w-full rounded-xl bg-black" />
            <figcaption>Rechts, gestileerd</figcaption>
          </figure>
        </div>
        <p><a href="/api/studio/acceptance-media/journey-erasmus.jpg">Erasmus-referentie, geen nieuw shot</a></p>
      </section>

      <section id="shotlist" className="space-y-2">
        <h2 className="font-semibold">Shotlijst</h2>
        <p>De bestaande dialoog blijft. CHEFF: “GROWN, mon ami. Niet blowen!” Rasta, nog niet ingesproken: “{RASTA_REPLY_LINE}” Sergio, drie echte varianten, de eigenaar kiest: “{SERGIO_COMEDY_LINE}”</p>
        <div className="space-y-3">
          {shots.map((shot) => (
            <article key={shot.id} className="rounded-xl border border-zinc-200 p-3">
              <h3 className="font-medium">{shot.id} · {shot.start}–{shot.end}</h3>
              <p>Beeld: {shot.picture}</p>
              <p>Geluid: {shot.sound}</p>
              <p>Beweging: {shot.movement}</p>
              <p>Lipsync: {shot.lipsync}</p>
              <p>Kosten: {shot.cost}</p>
              {shot.missing ? <p>Ontbreekt: {shot.missing}</p> : null}
            </article>
          ))}
        </div>
      </section>

      <section id="voices" className="space-y-2">
        <h2 className="font-semibold">Meerdere sprekers</h2>
        <p>Bewezen in deze productie: één gezicht per close-up. De brede tuinopname gaf COMPLETED zonder mondbeweging bij CHEFF. Gezichtsselectie in één shot is gedocumenteerd bij Sync-3, en bij een stilstaand beeld met meerdere gezichten moet het sprekende gezicht worden aangewezen. Dat is hier niet opnieuw bewezen.</p>
        <p>Voor deze comedy zijn afzonderlijke close-ups de veilige afronding. Een later gezamenlijk shot blijft een stille compositie, of losse animaties die daarna worden samengevoegd. Twee of drie monden in één bewegend gestileerd shot zijn nog geen bewezen resultaat.</p>
      </section>

      <section id="elevenlabs" className="space-y-2">
        <h2 className="font-semibold">ElevenLabs</h2>
        <p>Bron van de cijfers hieronder: {eleven.source === "account" ? "het account, alleen gelezen" : eleven.source === "voices" ? "de stemlijst, alleen gelezen" : "niet uit het account"}{eleven.error ? ` (${eleven.error}${eleven.httpStatus ? `, HTTP ${eleven.httpStatus}` : ""})` : ""}.</p>
        {eleven.error === "ELEVENLABS_USER_READ_MISSING" ?
          <p>De bestaande sleutel wordt geaccepteerd. Stemmen lezen, een stem aanmaken en spraak genereren lukken. Het abonnement en de credits vragen het recht user_read, en dat recht zit niet op deze sleutel. Abonnement, stemlimiet en resterende credits blijven daardoor onbekend. De kloon is wel aangemaakt: Sergio – Nederlands, privé, niet in de openbare bibliotheek.</p>
        : null}
        <ul className="list-disc pl-5">
          <li>Abonnement: {eleven.tier ?? "niet in het antwoord"} / {eleven.status ?? "geen status"}.</li>
          <li>Credits, in het account nog characters genoemd: {eleven.characterCount ?? "onbekend"} gebruikt, limiet {eleven.characterLimit ?? "onbekend"}.</li>
          <li>Stemslots volgens voice_limit: {eleven.voiceLimit ?? "niet in het antwoord"}.</li>
          <li>Gekloonde of professionele stemmen: {eleven.clonedVoiceCount ?? "niet gelezen"}{eleven.clonedVoiceNames.length ? ` (${eleven.clonedVoiceNames.join(", ")})` : ""}.</li>
          <li>Instant Voice Cloning volgens het account: {eleven.canUseInstantVoiceCloning == null ? "veld ontbreekt" : eleven.canUseInstantVoiceCloning ? "aan" : "uit"}.</li>
          <li>Professional Voice Cloning volgens het account: {eleven.canUseProfessionalVoiceCloning == null ? "veld ontbreekt" : eleven.canUseProfessionalVoiceCloning ? "aan" : "uit"}.</li>
        </ul>
        <p>Documentatie, niet het account: Instant Voice Cloning heeft geen apart gepubliceerd aanmaaktarief en gebruikt een stemslot. Professional Voice Cloning vraagt een eigen verificatie en 30 tot 180 minuten audio. Nederlands zit in de meertalige modellen. Een accent komt uit de opname. Twee accenten betekent later twee klonen. Eén kloon kopieert de toon van de training, niet een tweede accent via een schuifje.</p>
        <p>Voor de comedy is Instant Voice Cloning genoeg: dezelfde eigenaar, één Nederlandse opname, daarna de zin genereren. Professioneel klonen is zwaarder dan deze eerste aflevering nodig heeft.</p>
        <p>Expressieve spraak: de gepubliceerde v4- en v3-modellen zijn de expressieve keus. De rekening daarvoor is ${DOCUMENTED_TTS_USD_PER_1K_CHARS} per 1.000 tekens op de API-prijslijst. Deze zin kost op die lijst ${comedyLineTtsUsd().toFixed(6)}. Op de site gaat het van de credits, één credit per teken.</p>
        <p>Commercieel gebruik staat op Starter en hoger in de prijslijst. Of dit account dat heeft, volgt uit het abonnement hierboven.</p>
        <p>Klantprijs stemklonen: {CUSTOMER_VOICE_CLONE_HC} HC. Dat is de vastgezette NL-catalogusprijs. De oudere actieregistratie noemt nog 400. Geen van beide is gewijzigd. De 250 HC is een productprijs. Het aanmaken van een instant-kloon heeft geen aparte providerfactuur. Wat het ons kost is het stemslot plus de tekens van de gesproken zin.</p>
      </section>

      <section id="cheff-lipsync" className="space-y-3">
        <h2 className="font-semibold">CHEFF-lipsync, bekeken</h2>
        <p>{recommendedCheffLipsyncMethod()} Alle 60 frames zijn vergeleken met de stille master. De gesloten glimlach blijft gelijk. Op de laatste frames ligt het sync.so-logo over neus en mond. Geen M, geen B, geen kaak, geen kin, geen wang. Identiteit en belichting blijven omdat het beeld niet veranderde.</p>
        <video preload="none" controls src="/api/studio/acceptance-media/f4n-cheff-lipsync-source.mp4" className="w-full" />
        <p><a href="/api/studio/acceptance-media/f4n-cheff-lipsync-source.mp4" download>Download de neutrale master</a></p>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5-cheff-lipsync.mp4" className="w-full" />
        <p><a href="/api/studio/acceptance-media/f4f5-cheff-lipsync.mp4" download>Download de Sync-3-video, met geluid</a></p>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5-cheff-side.mp4" className="w-full" />
        <p>Links de master, rechts het resultaat.</p>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5-cheff-mouth.mp4" className="w-full" />
        <p>Vergroting van mond en kaak.</p>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5-cheff-slow.mp4" className="w-full" />
        <p>Vertraagde vergelijking, met geluid.</p>
        <Image src="/api/studio/acceptance-media/f4f5-mouth-strip.png" alt="Mond op vier momenten, de laatste met het logo" width={1120} height={190} unoptimized className="h-auto w-full" />
      </section>

      <section id="montage" className="space-y-2">
        <h2 className="font-semibold">Montage v4</h2>
        <p>Montage v3 van 40,57 seconden blijft staan. V4 plakt daar drie luisterproeven achter: dezelfde fotorealistische Sergio-master, telkens één stemvariant. Geen dans, geen knipoog, en de afgekeurde CHEFF-lipsync zit er niet in.</p>
        <video preload="none" controls src="/api/studio/acceptance-media/montage-v4.mp4" className="w-full" />
        <p>
          <a href="/api/studio/acceptance-media/montage-v4.mp4" download>Download montage v4</a>
          {" · "}
          <a href="/api/studio/acceptance-media/sergio-proof-a.mp4" download>Alleen droog</a>
          {" · "}
          <a href="/api/studio/acceptance-media/sergio-proof-b.mp4" download>Alleen geamuseerd</a>
          {" · "}
          <a href="/api/studio/acceptance-media/sergio-proof-c.mp4" download>Alleen licht sarcastisch</a>
        </p>
      </section>

      <section id="storyboard" className="space-y-2">
        <h2 className="font-semibold">Montage v5, cinematografische werkversie</h2>
        <p>Aparte versie. Montage v2, v3 en v4 blijven staan. Ontbrekende beweging staat als tekst in beeld. De oude dialoogproef draagt het label oude kleding en telt alleen als locatie. De mislukte Sync-video zit er niet in. Variant A begint op een lege rug en loopt door op de stilstaande master.</p>
        <video preload="none" controls src="/api/studio/acceptance-media/montage-v5.mp4" className="w-full" />
        <p><a href="/api/studio/acceptance-media/montage-v5.mp4" download>Download montage v5</a></p>
        <p>Volgorde: tuin zonder dans, binnenkomst ontbreekt, gelabelde oude dialoog, Victor-audio zonder lipsync, Rasta kijkt op ontbreekt, de zin met Broer is niet ingesproken, J-cut van variant A, knipoog ontbreekt, Erasmus-foto als plaatsing, bestaande slogan.</p>
      </section>

      <section id="montage-v6" className="space-y-2">
        <h2 className="font-semibold">Montage v6, concept met de CHEFF-proef</h2>
        <p>v5 blijft staan. Op de plek van de CHEFF-zin staat de bestaande Vidu-lipsync: “{COMEDY_V6.cheffLine}” {COMEDY_V6.background} {COMEDY_V6.gaze} {COMEDY_V6.transition} {COMEDY_V6.mouth} {COMEDY_V6.timing}</p>
        <video preload="none" controls src="/api/studio/acceptance-media/montage-v6.mp4" className="w-full" />
        <p><a href="/api/studio/acceptance-media/montage-v6.mp4" download>Download montage v6</a></p>
        <h3 className="font-semibold">Nog niet besteld</h3>
        <ul className="list-disc pl-5">
          {comedyV6Remaining().map((item) => (
            <li key={item.id}>{item.shot} Bron: {item.source} Regie: {item.direction} Provider: {item.provider} Kosten: {item.cost}</li>
          ))}
        </ul>
      </section>

      <section id="multi-character" className="space-y-3">
        <h2 className="font-semibold">Twee personages uit elkaar halen</h2>
        <p>Lokale proef op de bestaande tuinvideo. Geen nieuwe bestelling. Het masker volgt de lichamen, maar de randen van haar, handen en muts zijn nog grof.</p>
        <h3 className="font-semibold">Origineel</h3>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f8-original.mp4" className="w-full" />
        <h3 className="font-semibold">CHEFF</h3>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f8-cheff.mp4" className="w-full" />
        <h3 className="font-semibold">Rasta</h3>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f8-rasta.mp4" className="w-full" />
        <h3 className="font-semibold">Masker</h3>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f8-mask.mp4" className="w-full" />
        <h3 className="font-semibold">Achtergrond, alleen wat zichtbaar was</h3>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f8-background.mp4" className="w-full" />
        <h3 className="font-semibold">Alleen CHEFF van kleur</h3>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f8-tint.mp4" className="w-full" />
        <h3 className="font-semibold">CHEFF een stukje verschoven</h3>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f8-shift.mp4" className="w-full" />
        <h3 className="font-semibold">Origineel naast de kleurproef</h3>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f8-compare.mp4" className="w-full" />
        <h3 className="font-semibold">Vertraagd</h3>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f8-slow.mp4" className="w-full" />
        <h3 className="font-semibold">Goedgekeurde lipsync op de tuin</h3>
        <p>Dit is een andere proef: het portret is op de tuin gelegd. De oorspronkelijke CHEFF blijft erachter zichtbaar, het portret zweeft, en er zit nog grijs aan de hals. De mond en de stem zijn de goedgekeurde opname. Dit is geen geslaagde terugplaatsing.</p>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f8-garden-speak.mp4" className="w-full" />
      </section>

      <section id="vidu-lipsync" className="space-y-3">
        <h2 className="font-semibold">Vidu-lipsyncvergelijking</h2>
        <p>Bron: {CHEFF_MOTION_SOURCE.file}, {CHEFF_MOTION_SOURCE.pixels}, {CHEFF_MOTION_SOURCE.background}, mond {CHEFF_MOTION_SOURCE.mouth}. Eén Q3 Turbo-beweging, {CHEFF_VIDU_TEST_REQUEST.duration} seconden, {CHEFF_VIDU_TEST_REQUEST.resolution}, audio uit, daarna één lipsync op de bestaande Victor-opname. Afgeschreven: {firstViduTestQuote().credits} credits, ${spentViduTestUsd().toFixed(3)}. Saldo vóór 4012, saldo na 3927. Een eerdere aanroep kreeg geen audio binnen en schreef 0 credits af.</p>
        <p>De mond gaat open, dicht en weer open, met een knipper en een lichte hoofddraai. De identiteit, de muts en het groene schort blijven. Er is geen tweede mond en geen nieuw accessoire. De lippen sluiten in de pauze en opnieuw vóór de tweede opening. De M en de B zitten in die sluitingen; een losse letter is niet frame voor frame aan de golfvorm geplakt. Aan het eind blijft de mond licht open.</p>
        <h3 className="font-semibold">A. Nieuwe CHEFF-master</h3>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5g-a-master.mp4" className="w-full" />
        <p>Vertraagd, stilstaand beeld.</p>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5g-a-slow.mp4" className="w-full" />
        <p>Gezicht.</p>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5g-a-face.mp4" className="w-full" />
        <h3 className="font-semibold">B. Vidu-beweging zonder lipsync</h3>
        <p>Vijf seconden, geen geluid. Normaal, vertraagd, gezicht.</p>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5g-b-motion.mp4" className="w-full" />
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5g-b-slow.mp4" className="w-full" />
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5g-b-face.mp4" className="w-full" />
        <h3 className="font-semibold">C. Vidu-beweging met lipsync</h3>
        <p>2,4 seconden, met Victors geluid. Normaal, vertraagd, gezicht, en het gezicht nog eens vertraagd.</p>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5g-c-lipsync.mp4" className="w-full" />
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5g-c-slow.mp4" className="w-full" />
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5g-c-face.mp4" className="w-full" />
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5g-c-face-slow.mp4" className="w-full" />
        <h3 className="font-semibold">D. Eerdere afgekeurde Sync-3</h3>
        <p>De mond bleef dicht. Het watermerk dekt het gezicht aan het eind. Met geluid, vertraagd en vergroot.</p>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5-cheff-lipsync.mp4" className="w-full" />
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5-cheff-slow.mp4" className="w-full" />
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5-cheff-mouth.mp4" className="w-full" />
        <h3 className="font-semibold">E. Eerdere geslaagde portretanimatie</h3>
        <p>Bewaarde CHEFF-portretdialoog, 1080×1920, 30 beelden per seconde, met geluid. De praatfoto-route van die fase is Sonic. Het bestand noemt de provider niet zelf. Dit is het oudere portret met duim en ondertitel, niet de nieuwe neutrale master. De mond staat op twee momenten duidelijk anders. Normaal, vertraagd en vergroot, alle drie met geluid.</p>
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5g-e-sonic.mp4" className="w-full" />
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5g-e-slow.mp4" className="w-full" />
        <video preload="none" controls src="/api/studio/acceptance-media/f4f5g-e-face.mp4" className="w-full" />
      </section>

      <section id="budget" className="space-y-2">
        <h2 className="font-semibold">Begroting voor de rest</h2>
        <p>De Vidu-proef is afgeschreven: ${spentViduTestUsd().toFixed(3)}. Die staat niet nog eens in de rest. Bekende rest ${knownRemainingProductionUsd().toFixed(4)}, €{knownRemainingProductionEur().toFixed(4)}. Dat is {newMotionSeconds()} seconden nog te maken beweging en {newLipsyncSeconds()} nog te factureren lipsyncseconden. De twee platen zijn een verwachting uit de drie gemeten masters, nog niet uitgevoerd.</p>
        <ul className="list-disc pl-5">
          {cinematicBudgetLines().map((line) => (
            <li key={line.id}>
              {line.title}: {line.status}, {line.provider} {line.model}, {line.resolution}, gegenereerd {line.generatedSeconds ?? "onbekend"} s, gebruikt {line.usedSeconds ?? "onbekend"} s, {line.credits ?? "UNKNOWN"} credits, {line.usd == null ? "UNKNOWN" : `$${line.usd.toFixed(4)}`}, {line.eur == null ? "UNKNOWN" : `€${line.eur.toFixed(4)}`}. {line.fallback}
            </li>
          ))}
        </ul>
        <p>Eenmalige karaktervoorbereiding blijft ${measuredCharacterCostUsd().toFixed(6)}. De drie Sergio-zinnen zijn opnieuw afgelezen: de accounthistorie daalde 12, 12 en 16 tekens, samen 40. Prijslijst ${phaseTtsListUsd().toFixed(4)}. Geen nieuwe stem. Muziek is CC0, commercieel toegestaan in de catalogus. Content-ID-risico is UNKNOWN. Er is geen reggae.</p>
        <h3 className="font-semibold">Voorbereide beeldbewerkingen, niet uitgevoerd</h3>
        {preparedImageEdits().map((edit) => (
          <div key={edit.id} className="space-y-1">
            <p>{edit.id}: {edit.endpoint}, {edit.model}, {edit.size}, kwaliteit {edit.quality}. Verwacht ${edit.estimatedUsd.toFixed(6)}. Daarvan is ${edit.outputUsd.toFixed(6)} de gemeten uitvoer van de drie masters. Invoerbeeld ${edit.imageInputUsd.toFixed(6)}, tekst ${edit.textUsd.toFixed(6)}.</p>
            <ul className="list-disc pl-5">
              {edit.images.map((image) => (
                <li key={image.file}>{image.sends ? "Meegestuurd" : "Niet meegestuurd"}: {image.file}, {image.width}×{image.height}. {image.role}</li>
              ))}
            </ul>
            <p>{edit.note}</p>
          </div>
        ))}
        <p><a href="/api/studio/acceptance-media/journey-erasmus.jpg">Erasmus-compositie, alleen als plaatsing</a></p>
      </section>

      <section id="final" className="space-y-2">
        <h2 className="font-semibold">Definitieve film, nog niet besteld</h2>
        <p>De goedgekeurde CHEFF-lipsync blijft de kwaliteitsmaat. Zijn grijze achtergrond komt niet in de film. De tuinplaat is twee keer geweigerd omdat het OpenAI-beeldtegoed leeg is. Beide pogingen kosten $0. Vidu is niet aangeroepen. Beweging start pas nadat de tuinplaten naast elkaar kloppen.</p>
        <video src="/api/studio/acceptance-media/montage-v7.mp4" controls playsInline preload="none" style={{ width: "min(100%, 360px)" }} />
        <p>Werkmontage: alleen het bestaande bewegende tuinbeeld. Geen grijze studio en geen stilstaand portret dat voor animatie doorgaat.</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {finalStoryboard().map((frame) => (
            <figure key={frame.scene} className="space-y-1">
              {frame.media && frame.kind === "video" ? (
                <video src={`/api/studio/acceptance-media/${frame.media}`} controls playsInline preload="none" className="w-full rounded-xl bg-black" />
              ) : null}
              {frame.media && frame.kind === "image" ? (
                <Image src={`/api/studio/acceptance-media/${frame.media}`} alt={frame.title} width={768} height={1152} unoptimized className="h-auto w-full rounded-xl bg-black" />
              ) : null}
              {frame.media ? null : <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-zinc-400 px-3 text-center">Nog geen beeld</div>}
              <figcaption>Scène {frame.scene}. {frame.title}. {frame.note}</figcaption>
            </figure>
          ))}
        </div>
        <ol className="list-decimal pl-5">
          {finalComedyScript().map((line) => (
            <li key={`${line.speaker}-${line.subtitle}`}>{line.speaker}: “{line.subtitle}” {line.spoken === line.subtitle ? "" : `(gesproken: ${line.spoken})`} — {line.voice}, audio {line.audio}.</li>
          ))}
        </ol>
        <ul className="list-disc pl-5">
          {finalComedyShots().map((shot) => (
            <li key={shot.id}>Scène {shot.scene}. {shot.description} {shot.seconds}s. {shot.characters}. {shot.camera}, {shot.gaze} {shot.spoken ? `“${shot.subtitle}”` : "Geen tekst."} Beweging {shot.motionCredits} credits. Lipsync {shot.lipsyncCredits} credits.</li>
          ))}
        </ul>
        <ul className="list-disc pl-5">
          {finalImageOrders().map((image) => (
            <li key={image.id}>{image.id}: verwacht ${image.usd.toFixed(4)}. {image.note}</li>
          ))}
        </ul>
        <p>Al gemaakt: personagemasters ${finalBudget().spentMasters.toFixed(4)} en de Vidu-proef ${finalBudget().spentVidu.toFixed(3)}. Nog nodig: beelden ${finalBudget().imageUsd.toFixed(4)}, beweging {finalBudget().motionCredits} credits (${finalBudget().motionUsd.toFixed(3)}), lipsync {finalBudget().lipsyncCredits} credits (${finalBudget().lipsyncUsd.toFixed(3)}), ontbrekende stemmen op de prijslijst ${finalBudget().speechUsd.toFixed(4)}. Samen ${finalBudget().remaining.toFixed(3)}. Correctieruimte twintig procent, ${finalBudget().correction.toFixed(3)}. Aanbevolen maximum ${finalBudget().recommendedMaxUsd.toFixed(3)}.</p>
        <p>De oudere rest van ${knownRemainingProductionUsd().toFixed(4)} en de Sync-raming van ${estimatedRemainingProductionUsd().toFixed(4)} zijn niet deze bestelling.</p>
      </section>

      <section id="costs" className="space-y-2">
        <h2 className="font-semibold">Kostenadministratie</h2>
        <ul className="list-disc pl-5">
          <li>Gemeten karaktervoorbereiding: CHEFF ${MEASURED_CHARACTER_USD.cheff.toFixed(6)}, Rasta ${MEASURED_CHARACTER_USD.rasta.toFixed(6)}, Sergio ${MEASURED_CHARACTER_USD.sergio.toFixed(6)}. Samen ${measuredCharacterCostUsd().toFixed(6)}.</li>
          <li>Stemkloning: aangemaakt. Geen aparte aanmaakfactuur. {PHASE_4F5F_LEDGER.voiceSlotsUsed} instant-stemslot verbruikt. Abonnementslimiet onbekend zolang user_read ontbreekt.</li>
          <li>Spraak: {PHASE_4F5F_LEDGER.ttsRequests} verzoeken. De provider telde {PHASE_4F5F_LEDGER.ttsCharacterCostHeader} tekens in de character-cost-header. Prijslijst daarvan ${phaseTtsListUsd().toFixed(6)}. Geen afzonderlijke factuur gezien. Eén zin op de prijslijst zou ${comedyLineTtsUsd().toFixed(6)} zijn.</li>
          <li>Lipsync: {PHASE_4F5F_LEDGER.lipsyncGenerations} generatie, kassa ${PHASE_4F5F_LEDGER.lipsyncCashUsd.toFixed(2)}. Gepubliceerd equivalent ${cheffLipsyncPaidUsd().toFixed(4)}. Gratis tegoed.</li>
          <li>Vidu deze fase: één beweging, 65 credits, en één lipsync, 20 credits. Samen 85 credits, ${spentViduTestUsd().toFixed(3)}. Saldo 4012 naar 3927. Geen klant-HC.</li>
          <li>Historische providerkosten buiten de gemeten karaktervoorbereiding: onbekend. Niet als $0 geboekt.</li>
          <li>Eerdere afgekeurde Sync-proef: al van hetzelfde gratis tegoed af, niet opnieuw als kassa geteld.</li>
          <li>Montage, rendering en opslag: lokaal, geen nieuwe provider.</li>
          <li>Gratis generaties over, nu afgelezen: {freeLeft == null ? "niet afgelezen" : String(freeLeft)}.</li>
          <li>Klant-HC gereserveerd {PHASE_4F5F_LEDGER.customerHcReserved}, afgeschreven {PHASE_4F5F_LEDGER.customerHcConsumed}. 1038 HC en €20,72 blijven een aparte commerciële controle. Klantprijs stemklonen blijft {CUSTOMER_VOICE_CLONE_HC} HC.</li>
        </ul>
      </section>
    </main>
  );
}
